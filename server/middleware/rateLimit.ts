import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  bucket: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
}

interface BucketEntry {
  timestamps: number[];
}

/**
 * Lightweight, dependency-free sliding-window rate limiter per IP + route bucket.
 * Sets standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers.
 */
export function createRateLimiter(opts: RateLimitOptions) {
  const store = new Map<string, BucketEntry>();
  const windowMs = Math.max(1000, opts.windowMs);
  const maxRequests = Math.max(1, opts.maxRequests);

  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, entry] of store.entries()) {
      entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
      if (entry.timestamps.length === 0) store.delete(key);
    }
  }, Math.min(60_000, windowMs));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${opts.bucket}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const entry = store.get(key) || { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= maxRequests) {
      const oldest = entry.timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: opts.message || 'Too many requests. Please slow down and try again shortly.',
        code: 'RATE_LIMITED',
        retryAfterSec,
      });
      return;
    }

    entry.timestamps.push(now);
    store.set(key, entry);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - entry.timestamps.length)));
    next();
  };
}
