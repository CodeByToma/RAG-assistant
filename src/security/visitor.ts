/**
 * Anonymize visitor IPs with HMAC-SHA256 — never send raw IPs to Sentry.
 */
import { createHmac } from 'node:crypto';

export function hashVisitorId(ip: string, secret: string): string {
  return createHmac('sha256', secret).update(ip).digest('hex').slice(0, 32);
}

export function extractClientIp(
  headers: Headers | Record<string, string | undefined>,
  socketIp: string | undefined,
  trustProxy: boolean,
): string {
  if (trustProxy) {
    const real =
      headers instanceof Headers
        ? headers.get('x-real-ip')
        : (headers['x-real-ip'] ?? headers['X-Real-IP']);
    if (real && real.trim()) {
      // First hop only
      return real.split(',')[0]!.trim();
    }
  }
  return socketIp?.trim() || '0.0.0.0';
}
