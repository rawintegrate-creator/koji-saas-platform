import type { Express, Request, Response } from 'express';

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

interface LiveClient {
  id: number;
  res: Response;
  tenantId: string;
  branchId: string | null;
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

export function broadcastLiveEvent(
  event: LiveEventName,
  payload: Record<string, unknown> = {},
  scope?: { tenantId?: string; branchId?: string | null }
): void {
  if (clients.size === 0) return;
  const serialized = JSON.stringify({ ...payload, ts: Date.now() });
  const frame = `event: ${event}\ndata: ${serialized}\n\n`;
  for (const [id, client] of clients.entries()) {
    if (scope?.tenantId && client.tenantId !== scope.tenantId) continue;
    if (scope?.branchId && client.branchId && client.branchId !== scope.branchId) continue;
    try {
      client.res.write(frame);
    } catch {
      clients.delete(id);
    }
  }
}

export function registerLiveStreamRoute(app: Express): void {
  app.get('/api/live/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const tenantId = String(req.query.tenantId || process.env.KOJI_DEFAULT_TENANT_ID || 'tenant-koji-space').trim();
    const branchIdRaw = req.query.branchId ? String(req.query.branchId).trim() : '';
    const id = nextClientId++;
    clients.set(id, {
      id,
      res,
      tenantId,
      branchId: branchIdRaw || null,
      connectedAt: Date.now(),
    });
    ensureHeartbeat();

    // Instruct browser EventSource default retry interval (3s)
    res.write(`retry: 3000\nevent: connected\ndata: ${JSON.stringify({ ok: true, clientId: id, tenantId, ts: Date.now() })}\n\n`);

    req.on('close', () => {
      clients.delete(id);
      if (clients.size === 0 && heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    });
  });
}
