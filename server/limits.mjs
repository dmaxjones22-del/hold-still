// Rate limiting for the WebSocket server. Counters live in memory, per server instance. The limit on guessing room codes
// has to hold across instances, so it is in store.mjs.

/** Allows `burst` messages at once, refilled at `perSecond`. */
export class TokenBucket {
  constructor(perSecond, burst) {
    Object.assign(this, { perSecond, burst, tokens: burst, last: Date.now() });
  }

  take(now = Date.now()) {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** Counts events per key over a sliding window. */
export class SlidingWindow {
  constructor(limit, windowMs) {
    Object.assign(this, { limit, windowMs, hits: new Map() });
  }

  recent(key, now) {
    return (this.hits.get(key) ?? []).filter((at) => now - at < this.windowMs);
  }

  blocked(key, now = Date.now()) {
    return this.recent(key, now).length >= this.limit;
  }

  add(key, now = Date.now()) {
    this.hits.set(key, [...this.recent(key, now), now]);
  }

  /** Takes back the latest event. */
  undo(key) {
    this.hits.get(key)?.pop();
  }

  sweep(now = Date.now()) {
    for (const key of this.hits.keys()) if (this.recent(key, now).length === 0) this.hits.delete(key);
  }
}
