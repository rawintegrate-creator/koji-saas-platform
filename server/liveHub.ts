import type { Express, Request, Response } from 'express';
import type { ResolvedStaffCaller } from './staffAuth';

export type LiveEventName =
  | 'connected'
  | 'orders:updated'
  | 'site-config:updated'
  | 'group-orders:updated'
  | 'staff:updated'
  | 'members:updated'
  | 'backoffice:updated'
  | 'shifts:updated'
  | 'chat:message'
  | 'chat:read'
  | 'notifications:updated'
  | 'notifications:event'
  | 'knowledge:updated'
  | 'knowledge:log_created'
  | 'knowledge:log_updated'
  | 'customer_display_updated';

/**
 * Only strictly sanitized, non-PII public display/catalog ticks may be delivered to
 * unauthenticated SSE listeners (such as paired counter displays or public storefronts).
 * Operational, chat, staff, member, and backoffice events REQUIRE a verified authenticated session.
 */
const PUBLIC_SAFE_EVENTS = new Set<LiveEventName>([
  'customer_display_updated',
  'site-config:updated',
]);

interface LiveClient {
  id: number;
  res: Response;
  tenantId: string;
  branchId: string | null;
  authenticated: boolean;
  actorEmail: string | null;
  isPlatformOperator: boolean;
  allowedTenantIds: Set<string>;
  channel: 'staff' | 'display' | 'public';
  connectedAt: number;
}

const clients = new Map<number, LiveClient>();
let nextClientId = 1;
let heartbeatTimer: NodeJS.Timeout | null = null;

function ensureHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    const ping = `: ping ${Date.now()}\n\n`;
    for (const [id, client] of clients.entries()) {
      try {
        client.res.write(ping);
      } catch {
        clients.delete(id);
      }
    }
    if (clients.size === 0 && heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }, 25000);
  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref();
  }
}

export function getLiveClientCount(): number {
  return clients.size;
}

export function closeAllLiveClients(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  for (const [id, client] of clients.entries()) {
    try {
      client.res.end();
    } catch {
      // ignore closed sockets
    }
    clients.delete(id);
  }
}

/**
 * Immediately terminates active SSE connections for a logged-out, revoked, or deactivated actor.
 */
export function disconnectLiveClientsForActor(email: string): number {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 0;
  let closed = 0;
  for (const [id, client] of clients.entries()) {
    if (client.actorEmail && client.actorEmail.toLowerCase() === normalized) {
      try {
        client.res.end();
      } catch {
        // ignore closed sockets
      }
      clients.delete(id);
      closed += 1;
    }
  }
  return closed;
}

export function broadcastLiveEvent(
  event: LiveEventName,
  payload: Record<string, unknown> = {},
  scope?: { tenantId?: string; branchId?: string | null }
): void {
  if (clients.size === 0) return;
  const isPublicSafe = PUBLIC_SAFE_EVENTS.has(event);
  const serialized = JSON.stringify({ ...payload, ts: Date.now() });
  const frame = `event: ${event}\ndata: ${serialized}\n\n`;

  for (const [id, client] of clients.entries()) {
    // Hard security boundary: never send private operational/chat/staff events to unauthenticated clients
    if (!isPublicSafe && !client.authenticated) continue;

    // Tenant isolation boundary
    if (scope?.tenantId) {
      if (client.authenticated) {
        if (
          !client.isPlatformOperator &&
          !client.allowedTenantIds.has(scope.tenantId)
        ) {
          continue;
        }
        if (client.tenantId !== scope.tenantId) continue;
      } else {
        if (client.tenantId !== scope.tenantId) continue;
      }
    }

    if (scope?.branchId && client.branchId && client.branchId !== scope.branchId) {
      continue;
    }

    try {
      client.res.write(frame);
    } catch {
      clients.delete(id);
    }
  }
}

export function registerLiveStreamRoute(
  app: Express,
  resolveAuthenticatedCaller?: (req: Request) => Promise<ResolvedStaffCaller | null>
): void {
  app.get('/api/live/events', async (req: Request, res: Response) => {
    const requestedTenantId = String(
      req.query.tenantId || process.env.KOJI_DEFAULT_TENANT_ID || 'tenant-koji-space'
    ).trim();
    const branchIdRaw = req.query.branchId ? String(req.query.branchId).trim() : '';
    const requestedChannel = String(req.query.channel || '').trim().toLowerCase();

    const caller = resolveAuthenticatedCaller
      ? await resolveAuthenticatedCaller(req).catch(() => null)
      : null;

    const isPlatformOperator = Boolean(
      caller &&
        (caller.platformRole === 'platform_owner' || caller.platformRole === 'platform_admin')
    );

    const allowedTenantIds = new Set<string>();
    if (caller) {
      if (Array.isArray(caller.memberships) && caller.memberships.length > 0) {
        for (const m of caller.memberships) {
          if (m.status === 'active') allowedTenantIds.add(m.tenantId);
        }
      } else {
        allowedTenantIds.add((caller.tenantId || 'tenant-koji-space').trim());
      }
    }

    // If an authenticated non-platform user requests a tenant they do not belong to, deny immediately
    if (caller && !isPlatformOperator && !allowedTenantIds.has(requestedTenantId)) {
      res.status(403).json({ error: 'Cross-tenant realtime stream subscription denied.' });
      return;
    }

    const effectiveTenantId = caller
      ? isPlatformOperator
        ? requestedTenantId
        : allowedTenantIds.has(requestedTenantId)
          ? requestedTenantId
          : Array.from(allowedTenantIds)[0] || 'tenant-koji-space'
      : requestedTenantId;

    const channel: LiveClient['channel'] = caller
      ? 'staff'
      : requestedChannel === 'display'
        ? 'display'
        : 'public';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const id = nextClientId++;
    clients.set(id, {
      id,
      res,
      tenantId: effectiveTenantId,
      branchId: branchIdRaw || null,
      authenticated: Boolean(caller),
      actorEmail: caller?.email || null,
      isPlatformOperator,
      allowedTenantIds,
      channel,
      connectedAt: Date.now(),
    });
    ensureHeartbeat();

    res.write(
      `retry: 3000\nevent: connected\ndata: ${JSON.stringify({
        ok: true,
        clientId: id,
        tenantId: effectiveTenantId,
        channel,
        authenticated: Boolean(caller),
        ts: Date.now(),
      })}\n\n`
    );

    req.on('close', () => {
      clients.delete(id);
      if (clients.size === 0 && heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    });
  });
}
