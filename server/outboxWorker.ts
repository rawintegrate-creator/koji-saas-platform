import type { Pool } from 'pg';
import type { SaasDb } from './saasDb';
import { claimPgOutboxBatch, withTenantTx } from './pgRuntime';
import { processOutboxEvent } from './transactionHub';

export interface OutboxWorkerMetrics {
  running: boolean;
  cycles: number;
  delivered: number;
  failed: number;
  deadLettered: number;
  lastCycleAt: number | null;
}

/**
 * Computes exponential backoff delay in milliseconds (capped at 5 minutes).
 */
export function computeBackoffMs(attempts: number, baseMs = 2000): number {
  const safeAttempts = Math.max(1, Math.min(10, Math.floor(attempts)));
  return Math.min(5 * 60_000, baseMs * 2 ** (safeAttempts - 1));
}

export function createOutboxWorker(
  saasDb: SaasDb,
  options?: { intervalMs?: number; batchSize?: number; onLog?: (entry: Record<string, unknown>) => void }
) {
  const intervalMs = Math.max(250, options?.intervalMs ?? 5000);
  const batchSize = Math.max(1, Math.min(100, options?.batchSize ?? 20));
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  const metrics: OutboxWorkerMetrics = {
    running: false,
    cycles: 0,
    delivered: 0,
    failed: 0,
    deadLettered: 0,
    lastCycleAt: null,
  };

  const runOnce = (): { processed: number; delivered: number; failed: number; deadLettered: number } => {
    const rows = saasDb.db
      .prepare(`
        SELECT event_id
        FROM domain_outbox_events
        WHERE status IN ('pending', 'failed') AND attempts < max_attempts
        ORDER BY occurred_at ASC
        LIMIT ?
      `)
      .all(batchSize) as Array<{ event_id: string }>;

    let delivered = 0;
    let failed = 0;
    let deadLettered = 0;

    for (const r of rows) {
      const outcome = processOutboxEvent(saasDb, r.event_id);
      if (outcome.status === 'delivered') delivered++;
      else if (outcome.status === 'dead_letter') deadLettered++;
      else failed++;
    }

    metrics.cycles++;
    metrics.delivered += delivered;
    metrics.failed += failed;
    metrics.deadLettered += deadLettered;
    metrics.lastCycleAt = Date.now();

    if (rows.length > 0 && options?.onLog) {
      options.onLog({ component: 'outbox_worker', processed: rows.length, delivered, failed, deadLettered });
    }
    return { processed: rows.length, delivered, failed, deadLettered };
  };

  const start = () => {
    if (timer) return;
    stopped = false;
    metrics.running = true;
    timer = setInterval(() => {
      if (stopped) return;
      try {
        runOnce();
      } catch (err) {
        options?.onLog?.({ component: 'outbox_worker', level: 'error', error: err instanceof Error ? err.message : String(err) });
      }
    }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
  };

  const stop = () => {
    stopped = true;
    metrics.running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  return { start, stop, runOnce, getMetrics: () => ({ ...metrics }) };
}

export type PgOutboxEventHandler = (event: {
  event_id: string;
  tenant_id: string;
  event_type: string;
  payload_json: unknown;
}) => Promise<void>;

/**
 * Multi-instance-safe PostgreSQL 16 outbox worker using `FOR UPDATE SKIP LOCKED`.
 * Zero SQLite calls: safe to run concurrently across N container replicas.
 */
export function createPgOutboxWorker(
  pool: Pool,
  handler: PgOutboxEventHandler,
  options?: { intervalMs?: number; batchSize?: number; onLog?: (entry: Record<string, unknown>) => void }
) {
  const intervalMs = Math.max(250, options?.intervalMs ?? 5000);
  const batchSize = Math.max(1, Math.min(100, options?.batchSize ?? 20));
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;
  let inFlight = false;

  const metrics: OutboxWorkerMetrics = {
    running: false,
    cycles: 0,
    delivered: 0,
    failed: 0,
    deadLettered: 0,
    lastCycleAt: null,
  };

  const runOnce = async (): Promise<{ processed: number; delivered: number; failed: number; deadLettered: number }> => {
    const claimed = await claimPgOutboxBatch(pool, batchSize);
    let delivered = 0;
    let failed = 0;
    let deadLettered = 0;

    for (const ev of claimed) {
      try {
        await handler(ev);
        await withTenantTx(pool, { tenantId: ev.tenant_id, isPlatformOperator: true }, async (client) => {
          await client.query(
            `UPDATE domain_outbox_events SET status = 'delivered', last_error = NULL WHERE event_id = $1`,
            [ev.event_id]
          );
        });
        delivered++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const statusRes = await withTenantTx(pool, { tenantId: ev.tenant_id, isPlatformOperator: true }, async (client) => {
          const r = await client.query<{ status: string }>(
            `
              UPDATE domain_outbox_events
              SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'failed' END,
                  last_error = $2
              WHERE event_id = $1
              RETURNING status
            `,
            [ev.event_id, msg]
          );
          return r.rows[0]?.status ?? 'failed';
        });
        if (statusRes === 'dead_letter') deadLettered++;
        else failed++;
      }
    }

    metrics.cycles++;
    metrics.delivered += delivered;
    metrics.failed += failed;
    metrics.deadLettered += deadLettered;
    metrics.lastCycleAt = Date.now();

    if (claimed.length > 0 && options?.onLog) {
      options.onLog({ component: 'pg_outbox_worker', processed: claimed.length, delivered, failed, deadLettered });
    }
    return { processed: claimed.length, delivered, failed, deadLettered };
  };

  const start = () => {
    if (timer) return;
    stopped = false;
    metrics.running = true;
    timer = setInterval(() => {
      if (stopped || inFlight) return;
      inFlight = true;
      void runOnce()
        .catch((err) => {
          options?.onLog?.({
            component: 'pg_outbox_worker',
            level: 'error',
            error: err instanceof Error ? err.message : String(err),
          });
        })
        .finally(() => {
          inFlight = false;
        });
    }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
  };

  const stop = () => {
    stopped = true;
    metrics.running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  return { start, stop, runOnce, getMetrics: () => ({ ...metrics }) };
}
