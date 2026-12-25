import type { Express, Request, Response } from 'express';
import { getActiveTenantIdOrNull } from './legacyTenantDb';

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
  | 'saas:tenants_updated'
  | 'saas:website_published'
  | 'saas:commerce_updated'
  | 'saas:inbox_updated'
  | 'saas:ai_approval_updated';

interface LiveClient {
  id: number;
  res: Response;
  connectedAt: number;
  /** Tenant scope for this stream. null = unscoped legacy/public client (only receives unscoped or matching events). */
  tenantId: string | null;
  isPlatform: boolean;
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
 * Broadcasts a live SSE event.
 * When `tenantId` is passed (either directly via options or inside payload.tenantId),
 * ONLY clients subscribed to that exact tenant (or authorized platform operators) receive it.
 */
export function broadcastLiveEvent(
  event: LiveEventName,
  payload: Record<string, unknown> = {},
  options?: { tenantId?: string; platformOnly?: boolean }
): void {
  if (clients.size === 0) return;
  const scopedTenantId =
    options?.tenantId ||
    (typeof payload.tenantId === 'string' && payload.tenantId ? payload.tenantId : null) ||
    getActiveTenantIdOrNull();
  const platformOnly = Boolean(options?.platformOnly);
  const serialized = JSON.stringify({ ...payload, ts: Date.now() });
  const frame = `event: ${event}\ndata: ${serialized}\n\n`;

  for (const [id, client] of clients.entries()) {
    if (platformOnly && !client.isPlatform) continue;
    if (scopedTenantId && !client.isPlatform && client.tenantId !== scopedTenantId) {
      continue;
    }
    try {
      client.res.write(frame);
    } catch {
      clients.delete(id);
    }
  }
}

/**
 * Registers `/api/live/events`.
 * Supports optional server-verified `resolveStreamScope(req)` so authenticated SaaS streams
 * are strictly isolated by tenantId and platform status.
 */
export function registerLiveStreamRoute(
  app: Express,
  resolveStreamScope?: (req: Request) => Promise<{ tenantId: string | null; isPlatform: boolean }>
): void {
  app.get('/api/live/events', async (req: Request, res: Response) => {
    let scope: { tenantId: string | null; isPlatform: boolean } = {
      tenantId: null,
      isPlatform: false,
    };
    if (resolveStreamScope) {
      try {
        scope = await resolveStreamScope(req);
      } catch {
        scope = { tenantId: null, isPlatform: false };
      }
    }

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
      connectedAt: Date.now(),
      tenantId: scope.tenantId,
      isPlatform: scope.isPlatform,
    });
    ensureHeartbeat();

    // Instruct browser EventSource default retry interval (3s)
    res.write(
      `retry: 3000\nevent: connected\ndata: ${JSON.stringify({
        ok: true,
        clientId: id,
        tenantScoped: Boolean(scope.tenantId),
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
