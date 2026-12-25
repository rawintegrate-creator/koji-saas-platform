import crypto from 'node:crypto';
import type { StorageAdapter } from './tenantStorage';

export interface S3StorageConfig {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string; // e.g., https://<account>.r2.cloudflarestorage.com
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

export function resolveS3ConfigFromEnv(): S3StorageConfig | null {
  const bucket = (process.env.S3_BUCKET || '').trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    bucket,
    region: (process.env.S3_REGION || 'auto').trim(),
    accessKeyId,
    secretAccessKey,
    endpoint: (process.env.S3_ENDPOINT || '').trim() || undefined,
  };
}

/**
 * Production S3 / Cloudflare R2 compatible adapter signed with AWS SigV4
 * using Node's built-in `crypto` and `fetch` (zero external AWS SDK dependency).
 */
export function createS3StorageAdapter(config: S3StorageConfig): StorageAdapter {
  const buildUrl = (key: string): { url: URL; host: string } => {
    const cleanKey = key.replace(/^\/+/, '');
    if (config.endpoint) {
      const ep = new URL(config.endpoint);
      const url = new URL(`${ep.origin}/${config.bucket}/${cleanKey}`);
      return { url, host: ep.host };
    }
    const host = `${config.bucket}.s3.${config.region}.amazonaws.com`;
    return { url: new URL(`https://${host}/${cleanKey}`), host };
  };

  const signRequest = (
    method: 'PUT' | 'GET' | 'DELETE',
    key: string,
    payload: Buffer | string
  ): { url: string; headers: Record<string, string> } => {
    const { url, host } = buildUrl(key);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(payload);

    const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [method, url.pathname, url.search ? url.search.slice(1) : '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

    const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

    const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, config.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return {
      url: url.toString(),
      headers: {
        Host: host,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authorization,
      },
    };
  };

  return {
    name: 's3',
    async put(key, data) {
      const { url, headers } = signRequest('PUT', key, data);
      const res = await fetch(url, { method: 'PUT', headers, body: new Uint8Array(data) });
      if (!res.ok) throw new Error(`S3 PUT failed (${res.status}) for ${key}`);
    },
    async get(key) {
      const { url, headers } = signRequest('GET', key, '');
      const res = await fetch(url, { method: 'GET', headers });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`S3 GET failed (${res.status}) for ${key}`);
      return Buffer.from(await res.arrayBuffer());
    },
    async remove(key) {
      const { url, headers } = signRequest('DELETE', key, '');
      const res = await fetch(url, { method: 'DELETE', headers });
      if (!res.ok && res.status !== 404) throw new Error(`S3 DELETE failed (${res.status}) for ${key}`);
    },
  };
}
