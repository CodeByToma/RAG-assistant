/**
 * Limit parallel /api/chat calls per visitor (protects LLM quota & CPU).
 */

export class InFlightGuard {
  private active = new Map<string, number>();

  constructor(private readonly maxPerVisitor = 1) {}

  tryAcquire(key: string): boolean {
    const n = this.active.get(key) ?? 0;
    if (n >= this.maxPerVisitor) return false;
    this.active.set(key, n + 1);
    return true;
  }

  release(key: string): void {
    const n = this.active.get(key) ?? 0;
    if (n <= 1) this.active.delete(key);
    else this.active.set(key, n - 1);
  }

  size(): number {
    return this.active.size;
  }
}
