/** Ventana deslizante en memoria para limitar global, por IP y por cuenta. */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  allow(key: string, max: number, windowMs: number): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  reset(key: string) {
    this.hits.delete(key);
  }

  size() {
    return this.hits.size;
  }
}
