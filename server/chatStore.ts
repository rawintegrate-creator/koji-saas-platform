import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic, type ServerOrderRecord } from './opsStore';
import { getActiveRequestTenantId } from './platform/tenantAsyncContext';
import type { NotificationStoreHandle } from './notificationsStore';
import type { ResolvedStaffCaller } from './staffAuth';

/**
 * Strictly validates chat attachment URLs:
 * - Allows relative `/uploads/<safe-path>` (no `..` traversal)
 * - Allows `https://` ONLY on public non-private hosts (and optional ALLOWED_UPLOAD_DOMAINS)
 * - Blocks `http://`, `javascript:`, `data:`, `file:`, localhost, private RFC1918/link-local/ULA IPs (SSRF)
 */
export function validateSafeAttachmentUrl(rawUrl: string): { ok: true; url?: string } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, url: undefined };
  if (trimmed.length > 400) return { ok: false, error: 'Attachment URL too long.' };

  // Local safe upload path
  if (trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..') || /[\s<>'"\\]/.test(trimmed)) {
      return { ok: false, error: 'Invalid upload attachment path.' };
    }
    return { ok: true, url: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Attachment URL must be a valid https:// URL or /uploads/ path.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only https:// attachment URLs or /uploads/ paths are permitted.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, error: 'Internal or loopback attachment hosts are blocked.' };
  }

  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const p = host.split('.').map(Number);
    if (
      p[0] === 10 ||
      p[0] === 127 ||
      p[0] === 0 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168)
    ) {
      return { ok: false, error: 'Private IP attachment URLs are blocked.' };
    }
  } else if (ipVer === 6) {
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return { ok: false, error: 'Private IPv6 attachment URLs are blocked.' };
    }
  }

  const allowedDomains = (process.env.ALLOWED_UPLOAD_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  if (allowedDomains.length > 0 && !allowedDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
    return { ok: false, error: 'Attachment host is not in ALLOWED_UPLOAD_DOMAINS.' };
  }

  return { ok: true, url: parsed.toString() };
}

export interface ServerChatMessage {
  id: string;
  clientMsgId: string;
  orderId: string;
  tableSessionId?: string;
  memberUid?: string;
  senderUid: string;
  senderName: string;
  senderRole: 'customer' | 'staff';
  text: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'file';
  status: 'sent' | 'delivered' | 'read';
  readBy: string[];
  createdAt: number;
}

type ChatStoreMap = Record<string, ServerChatMessage[]>;

const ACTIVE_CHAT_STATUSES = new Set(['pending', 'preparing', 'ready']);
const MAX_MESSAGES_PER_ORDER = 300;

function sanitizeOrderId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);
}

export function registerChatStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean,
  notificationStore: NotificationStoreHandle,
  isLiveChatEnabledForTenant?: (tenantId: string) => Promise<boolean>
): void {
  const CHAT_FILE = path.resolve(rootDir, 'data', 'chat-messages.json');
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');

  async function readChatStore(): Promise<ChatStoreMap> {
    const raw = await readJsonSafe<ChatStoreMap>(CHAT_FILE, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  async function writeChatStore(store: ChatStoreMap): Promise<void> {
    await writeJsonAtomic(CHAT_FILE, store);
  }

  async function findOrderById(orderId: string): Promise<ServerOrderRecord | null> {
    const orders = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    if (!Array.isArray(orders)) return null;
    return orders.find((o) => o.id === orderId || o.orderNumber === orderId) || null;
  }

  function authorizeCustomerAccess(
    order: ServerOrderRecord | null,
    req: Request,
    senderUidHint: string
  ): boolean {
    if (!order) {
      // Fail closed: unauthenticated customer cannot open synthetic chat rooms for nonexistent orders
      return false;
    }
    const orderNum = String(
      req.headers['x-order-number'] || req.query.orderNumber || req.body?.orderNumber || ''
    ).trim();
    if (orderNum && (orderNum === order.orderNumber || orderNum === order.id)) {
      return true;
    }
    if (
      senderUidHint &&
      (senderUidHint === order.userId || (order.memberId && senderUidHint === order.memberId))
    ) {
      return true;
    }
    return false;
  }

  // Staff-only unread summary across all orders
  app.get('/api/chat/unread-summary', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk ringkasan pesan.' });
      return;
    }
    const store = await readChatStore();
    const byOrder: Record<string, number> = {};
    let totalUnread = 0;

    for (const [orderId, msgs] of Object.entries(store)) {
      if (!Array.isArray(msgs)) continue;
      const unread = msgs.filter(
        (m) => m.senderRole === 'customer' && m.status !== 'read'
      ).length;
      if (unread > 0) {
        byOrder[orderId] = unread;
        totalUnread += unread;
      }
    }
    res.json({ byOrder, totalUnread });
  });

  // Staff-only Agent Inbox (lists all tenant chat threads sorted by latest activity)
  app.get('/api/chat/inbox', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff login required to access chat inbox.' });
      return;
    }
    const [store, orders] = await Promise.all([
      readChatStore(),
      readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []),
    ]);
    const orderMap = new Map((Array.isArray(orders) ? orders : []).map((o) => [o.id, o]));
    const threads = Object.entries(store)
      .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
      .map(([orderId, msgs]) => {
        const last = msgs[msgs.length - 1];
        const ord = orderMap.get(orderId);
        const unreadCount = msgs.filter((m) => m.senderRole === 'customer' && m.status !== 'read').length;
        return {
          orderId,
          orderNumber: ord?.orderNumber || orderId,
          customerName: ord?.customerName || last.senderName,
          orderStatus: ord?.status || 'open',
          lastMessage: last.text,
          lastSenderRole: last.senderRole,
          lastTimestamp: last.createdAt,
          unreadCount,
          messageCount: msgs.length,
        };
      })
      .sort((a, b) => b.lastTimestamp - a.lastTimestamp);

    res.json({
      tenantId: getActiveRequestTenantId() || null,
      threads,
      totalUnread: threads.reduce((s, t) => s + t.unreadCount, 0),
    });
  });

  // Read messages for an order
  app.get('/api/chat/:orderId/messages', async (req: Request, res: Response) => {
    const orderId = sanitizeOrderId(req.params.orderId);
    if (!orderId) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }
    const staffCaller = await resolveStaffCaller(req);
    const senderUidHint = String(req.query.senderUid || req.headers['x-sender-uid'] || '').trim();
    const order = await findOrderById(orderId);

    if (!order) {
      res.status(404).json({ error: 'Order conversation not found in this tenant.' });
      return;
    }

    if (!staffCaller && !authorizeCustomerAccess(order, req, senderUidHint)) {
      res.status(403).json({ error: 'Akses ditolak untuk membaca chat pesanan ini.' });
      return;
    }

    const store = await readChatStore();
    const messages = Array.isArray(store[orderId]) ? store[orderId] : [];
    res.json({
      orderId,
      orderStatus: order?.status || null,
      messages,
    });
  });

  // Send a message (idempotent by clientMsgId)
  app.post('/api/chat/:orderId/messages', async (req: Request, res: Response) => {
    const orderId = sanitizeOrderId(req.params.orderId);
    if (!orderId) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }
    const staffCaller = await resolveStaffCaller(req);
    if (staffCaller && !verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const requestedRole = req.body?.senderRole === 'staff' ? 'staff' : 'customer';
    if (requestedRole === 'staff' && !staffCaller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengirim pesan sebagai tim.' });
      return;
    }

    const senderUid = staffCaller
      ? staffCaller.email || staffCaller.account?.id || 'staff'
      : String(req.body?.senderUid || '').trim().slice(0, 128);
    const activeTenantId = getActiveRequestTenantId();
    if (activeTenantId && isLiveChatEnabledForTenant) {
      const chatAllowed = await isLiveChatEnabledForTenant(activeTenantId);
      if (!chatAllowed) {
        res.status(403).json({ error: 'Live chat entitlement is disabled for this tenant.' });
        return;
      }
    }

    const order = await findOrderById(orderId);
    if (!order) {
      // Fail closed for both staff AND customers: never allow posting into nonexistent or cross-tenant orders!
      res.status(404).json({ error: 'Order conversation not found in this tenant.' });
      return;
    }

    if (requestedRole === 'customer' && !authorizeCustomerAccess(order, req, senderUid)) {
      res.status(403).json({ error: 'Tidak memiliki izin mengirim pesan pada pesanan ini.' });
      return;
    }
    if (!ACTIVE_CHAT_STATUSES.has(order.status)) {
      res.status(409).json({ error: `Chat sudah ditutup karena pesanan berstatus ${order.status}.` });
      return;
    }

    const cleanText = String(req.body?.text || '').trim().slice(0, 500);
    if (!cleanText) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const clientMsgId = String(req.body?.clientMsgId || '')
      .trim()
      .slice(0, 80) || `cmsg-${crypto.randomBytes(6).toString('hex')}`;
    const senderName = staffCaller
      ? String(req.body?.senderName || staffCaller.account?.name || 'Tim Koji').trim().slice(0, 80)
      : String(req.body?.senderName || order?.customerName || 'Pelanggan').trim().slice(0, 80);

    const store = await readChatStore();
    const list = Array.isArray(store[orderId]) ? [...store[orderId]] : [];

    // Idempotency guard: if clientMsgId already exists, return it directly
    const existing = list.find((m) => m.clientMsgId === clientMsgId);
    if (existing) {
      res.status(200).json({ message: existing, duplicate: true });
      return;
    }

    const rawAttachment = typeof req.body?.attachmentUrl === 'string' ? req.body.attachmentUrl.trim() : '';
    const attachCheck = validateSafeAttachmentUrl(rawAttachment);
    if (!attachCheck.ok) {
      res.status(400).json({ error: attachCheck.error });
      return;
    }
    const safeAttachmentUrl = attachCheck.url;

    const now = Date.now();
    const message: ServerChatMessage = {
      id: `msg-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      clientMsgId,
      orderId,
      tableSessionId: req.body?.tableSessionId ? String(req.body.tableSessionId).slice(0, 64) : undefined,
      memberUid: req.body?.memberUid ? String(req.body.memberUid).slice(0, 80) : order?.memberId || undefined,
      senderUid: senderUid || 'guest',
      senderName,
      senderRole: requestedRole,
      text: cleanText,
      attachmentUrl: safeAttachmentUrl,
      attachmentType: safeAttachmentUrl
        ? (req.body?.attachmentType === 'image' ? 'image' : 'file')
        : undefined,
      status: 'delivered',
      readBy: [senderUid || requestedRole],
      createdAt: now,
    };

    list.push(message);
    store[orderId] = list.slice(-MAX_MESSAGES_PER_ORDER);
    await writeChatStore(store);

    broadcastLiveEvent(
      'chat:message',
      {
        orderId,
        orderNumber: order?.orderNumber || orderId,
        message,
      },
      { tenantId: getActiveRequestTenantId() }
    );

    // Fire customizable notification to the opposite party
    void notificationStore.emitEvent(
      'chat:message',
      {
        orderCode: order?.orderNumber || orderId,
        table: order?.tableOrAddress || 'Kasir',
        customerName: senderName,
        message: cleanText.slice(0, 120),
      },
      {
        orderId,
        overrideRoles:
          requestedRole === 'customer'
            ? ['owner', 'manager', 'kasir', 'barista']
            : ['customer'],
      }
    );

    res.status(201).json({ message });
  });

  // Mark messages from opposite role as read
  app.post('/api/chat/:orderId/read', async (req: Request, res: Response) => {
    const orderId = sanitizeOrderId(req.params.orderId);
    if (!orderId) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }
    const staffCaller = await resolveStaffCaller(req);
    const readerRole: 'customer' | 'staff' =
      staffCaller && req.body?.readerRole !== 'customer' ? 'staff' : 'customer';
    const readerUid = staffCaller
      ? staffCaller.email || staffCaller.account?.id || 'staff'
      : String(req.body?.readerUid || '').trim().slice(0, 128);
    const order = await findOrderById(orderId);

    if (readerRole === 'customer' && !authorizeCustomerAccess(order, req, readerUid)) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    const store = await readChatStore();
    const list = Array.isArray(store[orderId]) ? store[orderId] : [];
    let changed = 0;

    const updated = list.map((m) => {
      if (m.senderRole !== readerRole && m.status !== 'read') {
        changed += 1;
        const readBy = m.readBy.includes(readerUid || readerRole)
          ? m.readBy
          : [...m.readBy, readerUid || readerRole];
        return { ...m, status: 'read' as const, readBy };
      }
      return m;
    });

    if (changed > 0) {
      store[orderId] = updated;
      await writeChatStore(store);
      broadcastLiveEvent('chat:read', { orderId, readerRole, changed }, { tenantId: getActiveRequestTenantId() });
    }

    res.json({ ok: true, changed });
  });
}
