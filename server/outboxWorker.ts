import type { SaasDb } from './saasDb';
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
