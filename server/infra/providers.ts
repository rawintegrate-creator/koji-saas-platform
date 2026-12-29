import crypto from 'node:crypto';

/**
 * KOJI External Infrastructure Provider Abstractions (Fail-Safe, Env-Driven)
 * Never hardcodes credentials and never fakes external settlement or delivery.
 */

export interface InfraProviderHealth {
  provider: string;
  configured: boolean;
  mode: string;
  requiredEnvVars: string[];
  notes: string;
}

export function getInfrastructureStatus(): InfraProviderHealth[] {
  const hasPg = Boolean((process.env.DATABASE_URL || '').trim());
  const hasS3 = Boolean((process.env.S3_BUCKET || '').trim() && (process.env.S3_ACCESS_KEY_ID || '').trim());
  const hasSmtp = Boolean((process.env.SMTP_HOST || '').trim() && (process.env.SMTP_USER || '').trim());
  const paymentProvider = (process.env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  const hasPayment = Boolean(
    paymentProvider &&
      (process.env.PAYMENT_SERVER_KEY || process.env.MIDTRANS_SERVER_KEY || process.env.XENDIT_CALLBACK_TOKEN || process.env.STRIPE_WEBHOOK_SECRET)
  );
  const hasWildcardDomain = Boolean((process.env.KOJI_TENANT_BASE_DOMAIN || '').trim());
  const hasMonitoring = Boolean((process.env.SENTRY_DSN || process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim());

  return [
    {
      provider: 'PostgreSQL Database',
      configured: hasPg,
      mode: hasPg ? 'postgres-pool' : 'local-json-fallback',
      requiredEnvVars: ['DATABASE_URL', 'PGSSLMODE', 'REQUIRE_POSTGRES'],
      notes: hasPg
        ? 'DATABASE_URL configured; ordered migrations 001–004 with RLS activate automatically.'
        : 'Unconfigured: running in local atomic JSON fallback mode. Provision PostgreSQL 16 before multi-tenant launch.',
    },
    {
      provider: 'Object Storage (Media & Proof Uploads)',
      configured: hasS3,
      mode: hasS3 ? 's3-compatible' : 'local-disk-uploads',
      requiredEnvVars: ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'],
      notes: hasS3
        ? 'S3/R2 bucket configured for durable media storage.'
        : 'Writes to local /uploads directory; mount persistent volume or configure S3/R2 for multi-replica durability.',
    },
    {
      provider: 'Transactional Email / SMTP',
      configured: hasSmtp,
      mode: hasSmtp ? 'smtp' : 'disabled-fail-safe',
      requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
      notes: hasSmtp
        ? 'SMTP transport configured.'
        : 'Unconfigured: password reset, MFA OTP, and lead email alerts fail safely without faking delivery.',
    },
    {
      provider: 'Payment Gateway (QRIS & Billing)',
      configured: hasPayment,
      mode: hasPayment ? paymentProvider : 'manual-cashier-verification',
      requiredEnvVars: ['PAYMENT_PROVIDER', 'PAYMENT_SERVER_KEY', 'PAYMENT_WEBHOOK_SECRET'],
      notes: hasPayment
        ? `Payment gateway adapter configured (${paymentProvider}) with signed webhook verification.`
        : 'Unconfigured: Kiosk & Storefront orders queue cleanly for real cashier confirmation in POS (no simulated auto-settlement).',
    },
    {
      provider: 'Multi-Tenant Custom Domain Routing',
      configured: hasWildcardDomain,
      mode: hasWildcardDomain ? 'wildcard-host-routing' : 'query-and-default-host',
      requiredEnvVars: ['KOJI_TENANT_BASE_DOMAIN'],
      notes: hasWildcardDomain
        ? `Wildcard routing active for *.${process.env.KOJI_TENANT_BASE_DOMAIN}`
        : 'Configure wildcard DNS + Traefik TLS for dynamic tenant subdomains.',
    },
    {
      provider: 'Monitoring & Error Reporting',
      configured: hasMonitoring,
      mode: hasMonitoring ? 'telemetry-enabled' : 'health-endpoint-only',
      requiredEnvVars: ['SENTRY_DSN', 'OTEL_EXPORTER_OTLP_ENDPOINT'],
      notes: 'GET /api/health and GET /api/platform/health always active.',
    },
  ];
}

/**
 * Verifies HMAC-SHA256 webhook signature from external payment gateways (timing-safe).
 * Fails closed when PAYMENT_WEBHOOK_SECRET is not configured.
 */
export function verifyPaymentWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
