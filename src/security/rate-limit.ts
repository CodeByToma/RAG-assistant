/**
 * In-memory sliding-window rate limits (single container). Cleans expired entries.
 */

export type RateLimitDecision =
  | { ok: true }
  | { ok: false; retryAfterSec: number; reason: 'minute' | 'day' | 'global' };

type Bucket = {
  minuteHits: number[];
  dayHits: number[];
};

export class RateLimiter {
  private visitors = new Map<string, Bucket>();
  private globalDayHits: number[] = [];
  private lastCleanup = Date.now();

  constructor(
    private readonly perMinute: number,
    private readonly perDay: number,
    private readonly globalDailyCap: number,
  ) {}

  check(visitorKey: string, now = Date.now()): RateLimitDecision {
    this.maybeCleanup(now);

    this.globalDayHits = prune(this.globalDayHits, now - 86_400_000);
    if (this.globalDayHits.length >= this.globalDailyCap) {
      const oldest = this.globalDayHits[0] ?? now;
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + 86_400_000 - now) / 1000)),
        reason: 'global',
      };
    }

    let bucket = this.visitors.get(visitorKey);
    if (!bucket) {
      bucket = { minuteHits: [], dayHits: [] };
      this.visitors.set(visitorKey, bucket);
    }

    bucket.minuteHits = prune(bucket.minuteHits, now - 60_000);
    bucket.dayHits = prune(bucket.dayHits, now - 86_400_000);

    if (bucket.minuteHits.length >= this.perMinute) {
      const oldest = bucket.minuteHits[0] ?? now;
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)),
        reason: 'minute',
      };
    }
    if (bucket.dayHits.length >= this.perDay) {
      const oldest = bucket.dayHits[0] ?? now;
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + 86_400_000 - now) / 1000)),
        reason: 'day',
      };
    }

    bucket.minuteHits.push(now);
    bucket.dayHits.push(now);
    this.globalDayHits.push(now);
    return { ok: true };
  }

  /** Exposed for tests. */
  size(): number {
    return this.visitors.size;
  }

  forceCleanup(now = Date.now()): void {
    this.cleanup(now);
  }

  private maybeCleanup(now: number): void {
    if (now - this.lastCleanup < 60_000) return;
    this.cleanup(now);
  }

  private cleanup(now: number): void {
    this.lastCleanup = now;
    this.globalDayHits = prune(this.globalDayHits, now - 86_400_000);
    for (const [key, bucket] of this.visitors) {
      bucket.minuteHits = prune(bucket.minuteHits, now - 60_000);
      bucket.dayHits = prune(bucket.dayHits, now - 86_400_000);
      if (bucket.minuteHits.length === 0 && bucket.dayHits.length === 0) {
        this.visitors.delete(key);
      }
    }
  }
}

function prune(hits: number[], minTs: number): number[] {
  return hits.filter((t) => t >= minTs);
}
