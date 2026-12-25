import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { recordOrderPaidJournal } from './referenceAdaptations';
import { emitOutboxEvent, processOutboxEvent } from './transactionHub';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;
export type PaymentProviderId = 'midtrans' | 'xendit' | 'stripe';

export function ensurePaymentWebhookTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      tenant_id TEXT,
      event_type TEXT NOT NULL,
      reference_id TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('processed', 'ignored', 'failed')) DEFAULT 'processed',
      created_at INTEGER NOT NULL,
      UNIQUE (provider, event_id)
    );
    CREATE INDEX IF NOT EXISTS idx_webhook_provider_ref ON webhook_events(provider, reference_id);
  `);
}

export function getPaymentProvidersStatus() {
  const midtrans = Boolean(process.env.MIDTRANS_SERVER_KEY?.trim());
  const xendit = Boolean(process.env.XENDIT_CALLBACK_TOKEN?.trim());
  const stripe = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
  return {
    midtrans: { configured: midtrans, status: midtrans ? 'configured_sandbox_or_live' : 'not_configured', mode: process.env.MIDTRANS_IS_PRODUCTION === 'true' ? 'production' : 'sandbox' },
    xendit: { configured: xendit, status: xendit ? 'configured_sandbox_or_live' : 'not_configured' },
    stripe: { configured: stripe, status: stripe ? 'configured_sandbox_or_live' : 'not_configured' },
  };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * Cryptographic webhook signature verification per provider.
 * Returns `{ ok: true }` ONLY when the provider secret is configured AND signature matches.
 */
export function verifyProviderWebhookSignature(
  provider: PaymentProviderId,
  req: Request
): { ok: true } | { ok: false; status: number; error: string; code: string } {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  if (provider === 'midtrans') {
    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
    if (!serverKey) {
      return { ok: false, status: 503, error: 'MIDTRANS_SERVER_KEY is not configured.', code: 'PROVIDER_NOT_CONFIGURED' };
    }
    const orderId = String(body.order_id || '');
    const statusCode = String(body.status_code || '');
    const grossAmount = String(body.gross_amount || '');
    const signatureKey = String(body.signature_key || '').toLowerCase();
    if (!orderId || !statusCode || !grossAmount || !signatureKey) {
      return { ok: false, status: 400, error: 'Missing Midtrans signature fields.', code: 'SIGNATURE_FIELDS_MISSING' };
    }
    const expected = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex')
      .toLowerCase();
    if (!timingSafeEqualStr(signatureKey, expected)) {
      return { ok: false, status: 401, error: 'Invalid Midtrans webhook signature.', code: 'WEBHOOK_SIGNATURE_INVALID' };
    }
    return { ok: true };
  }

  if (provider === 'xendit') {
    const callbackToken = (process.env.XENDIT_CALLBACK_TOKEN || '').trim();
    if (!callbackToken) {
      return { ok: false, status: 503, error: 'XENDIT_CALLBACK_TOKEN is not configured.', code: 'PROVIDER_NOT_CONFIGURED' };
    }
    const incoming = String(req.headers['x-callback-token'] || '').trim();
    if (!incoming || !timingSafeEqualStr(incoming, callbackToken)) {
      return { ok: false, status: 401, error: 'Invalid Xendit callback token.', code: 'WEBHOOK_SIGNATURE_INVALID' };
    }
    return { ok: true };
  }

  if (provider === 'stripe') {
    const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      return { ok: false, status: 503, error: 'STRIPE_WEBHOOK_SECRET is not configured.', code: 'PROVIDER_NOT_CONFIGURED' };
    }
    const sigHeader = String(req.headers['stripe-signature'] || '');
    const parts = Object.fromEntries(
      sigHeader.split(',').map((kv) => {
        const idx = kv.indexOf('=');
        return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ['', ''];
      })
    );
    const t = parts.t;
    const v1 = parts.v1;
    if (!t || !v1) {
      return { ok: false, status: 401, error: 'Missing Stripe-Signature header.', code: 'WEBHOOK_SIGNATURE_INVALID' };
    }
    const rawPayload = typeof (req as Request & { rawBody?: string }).rawBody === 'string'
      ? (req as Request & { rawBody?: string }).rawBody!
      : JSON.stringify(body);
    const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawPayload}`).digest('hex');
    if (!timingSafeEqualStr(v1, expected)) {
      return { ok: false, status: 401, error: 'Invalid Stripe webhook signature.', code: 'WEBHOOK_SIGNATURE_INVALID' };
    }
    return { ok: true };
  }

  return { ok: false, status: 400, error: 'Unsupported payment provider.', code: 'UNSUPPORTED_PROVIDER' };
}

export function registerPaymentGatewayRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensurePaymentWebhookTables(saasDb);
  const { db } = saasDb;

  app.get('/api/saas/payment-providers/status', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    res.json({ providers: getPaymentProvidersStatus() });
  });

  // Authoritative signed payment webhook receiver (Midtrans, Xendit, Stripe)
  app.post('/api/webhooks/payments/:provider', (req: Request, res: Response) => {
    const provider = String(req.params.provider || '').trim().toLowerCase() as PaymentProviderId;
    if (!['midtrans', 'xendit', 'stripe'].includes(provider)) {
      res.status(400).json({ error: 'Unsupported payment provider.' });
      return;
    }

    const sig = verifyProviderWebhookSignature(provider, req);
    if (!sig.ok) {
      res.status(sig.status).json({ error: sig.error, code: sig.code });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const eventId = String(
      body.id ||
        body.event_id ||
        body.transaction_id ||
        `${body.order_id || body.external_id || ''}:${body.transaction_status || body.status || body.type || ''}`
    ).trim();

    if (!eventId) {
      res.status(400).json({ error: 'Webhook event identifier missing.' });
      return;
    }

    // Idempotency guard: duplicate webhook event is safely acknowledged without re-applying state
    const existing = db
      .prepare(`SELECT id, status FROM webhook_events WHERE provider = ? AND event_id = ?`)
      .get(provider, eventId) as { id: string; status: string } | undefined;
    if (existing) {
      res.json({ ok: true, duplicate: true, eventId });
      return;
    }

    // Determine target reference (orderNumber or invoiceNumber) & whether settlement succeeded
    let referenceId = '';
    let isPaid = false;
    let isRefunded = false;
    let paymentRef = '';

    if (provider === 'midtrans') {
      referenceId = String(body.order_id || '');
      const txStatus = String(body.transaction_status || '').toLowerCase();
      isPaid = txStatus === 'settlement' || txStatus === 'capture';
      isRefunded = txStatus === 'refund' || txStatus === 'partial_refund';
      paymentRef = String(body.transaction_id || eventId);
    } else if (provider === 'xendit') {
      referenceId = String(body.external_id || '');
      const xStatus = String(body.status || '').toUpperCase();
      isPaid = xStatus === 'PAID' || xStatus === 'SETTLED';
      isRefunded = xStatus === 'REFUNDED';
      paymentRef = String(body.id || eventId);
    } else if (provider === 'stripe') {
      const evtType = String(body.type || '');
      const obj = ((body.data as Record<string, unknown> | undefined)?.object || {}) as Record<string, unknown>;
      const meta = (obj.metadata || {}) as Record<string, unknown>;
      referenceId = String(meta.order_number || meta.invoice_number || obj.client_reference_id || '');
      isPaid = evtType === 'checkout.session.completed' || evtType === 'payment_intent.succeeded';
      isRefunded = evtType === 'charge.refunded';
      paymentRef = String(obj.id || eventId);
    }

    const ts = nowMs();
    let matchedTenantId: string | null = null;
    let outcomeType = 'ignored';
    let paidOrderForJournal: { id: string; order_number: string; total_idr: number; tax_idr: number; branch_id: string | null; customer_name: string; fulfillment_type: string; items_json: string; notes: string } | null = null;

    saasDb.transaction(() => {
      if (referenceId) {
        const ord = db
          .prepare(`SELECT id, tenant_id, branch_id, order_number, total_idr, tax_idr, payment_status, customer_name, fulfillment_type, items_json, notes FROM commerce_orders WHERE order_number = ?`)
          .get(referenceId) as { id: string; tenant_id: string; branch_id: string | null; order_number: string; total_idr: number; tax_idr: number; payment_status: string; customer_name: string; fulfillment_type: string; items_json: string; notes: string } | undefined;

        if (ord) {
          matchedTenantId = ord.tenant_id;
          if (isPaid) {
            db.prepare(`UPDATE commerce_orders SET payment_status = 'paid', status = CASE WHEN status = 'open' THEN 'confirmed' ELSE status END, payment_ref = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
              paymentRef,
              ts,
              ord.id,
              ord.tenant_id
            );
            paidOrderForJournal = {
              id: ord.id,
              order_number: ord.order_number,
              total_idr: ord.total_idr,
              tax_idr: ord.tax_idr,
              branch_id: ord.branch_id,
              customer_name: ord.customer_name,
              fulfillment_type: ord.fulfillment_type,
              items_json: ord.items_json,
              notes: ord.notes,
            };
            db.prepare(`INSERT INTO commerce_order_events (id, tenant_id, order_id, event_type, message, actor_email, created_at) VALUES (?, ?, ?, 'payment_verified', ?, ?, ?)`).run(
              uid('oev'),
              ord.tenant_id,
              ord.id,
              `Authoritative ${provider} payment confirmed (${paymentRef}).`,
              `webhook:${provider}`,
              ts
            );
            outcomeType = 'order_paid';
          } else if (isRefunded) {
            db.prepare(`UPDATE commerce_orders SET payment_status = 'refunded', refund_amount_idr = total_idr, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
              ts,
              ord.id,
              ord.tenant_id
            );
            outcomeType = 'order_refunded';
          }
        } else {
          const inv = db
            .prepare(`SELECT id, tenant_id, subscription_id FROM invoices WHERE invoice_number = ?`)
            .get(referenceId) as { id: string; tenant_id: string; subscription_id: string | null } | undefined;
          if (inv && isPaid) {
            matchedTenantId = inv.tenant_id;
            db.prepare(`UPDATE invoices SET status = 'paid', paid_at = ?, payment_ref = ? WHERE id = ? AND tenant_id = ?`).run(
              ts,
              paymentRef,
              inv.id,
              inv.tenant_id
            );
            if (inv.subscription_id) {
              db.prepare(`UPDATE subscriptions SET status = 'active', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
                ts,
                inv.subscription_id,
                inv.tenant_id
              );
            }
            outcomeType = 'invoice_paid';
          }
        }
      }

      db.prepare(`
        INSERT INTO webhook_events (id, provider, event_id, tenant_id, event_type, reference_id, payload_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uid('whk'),
        provider,
        eventId,
        matchedTenantId,
        outcomeType,
        referenceId,
        JSON.stringify(body),
        matchedTenantId ? 'processed' : 'ignored',
        ts
      );

      if (matchedTenantId) {
        logAuditEvent(db, {
          tenantId: matchedTenantId,
          actorType: 'system',
          actorEmail: `webhook:${provider}`,
          action: `payment.${outcomeType}`,
          targetType: 'payment_webhook',
          targetId: referenceId,
          metadata: { provider, eventId, paymentRef },
          ipAddress: getClientIp(req),
        });
      }
    });

    if (matchedTenantId && paidOrderForJournal) {
      const paidOrd: { id: string; order_number: string; total_idr: number; tax_idr: number; branch_id: string | null; customer_name: string; fulfillment_type: string; items_json: string; notes: string } = paidOrderForJournal;
      recordOrderPaidJournal(saasDb, matchedTenantId, paidOrd, `webhook:${provider}`);
      const evt = emitOutboxEvent(saasDb, {
        tenantId: matchedTenantId,
        branchId: paidOrd.branch_id,
        aggregateId: paidOrd.id,
        eventType: 'payment.succeeded',
        idempotencyKey: `payment.succeeded:${paidOrd.id}`,
        actor: { type: 'webhook', id: provider },
        payload: {
          originType: 'commerce_web',
          orderNumber: paidOrd.order_number,
          customerName: paidOrd.customer_name,
          fulfillmentType: paidOrd.fulfillment_type,
          items: safeJsonParse<unknown[]>(paidOrd.items_json, []),
          notes: paidOrd.notes,
        },
      });
      processOutboxEvent(saasDb, evt.eventId);
    }
    if (matchedTenantId) {
      broadcastLiveEvent('saas:commerce_updated', { tenantId: matchedTenantId, action: outcomeType, referenceId });
    }

    res.json({ ok: true, provider, eventId, outcomeType });
  });
}
