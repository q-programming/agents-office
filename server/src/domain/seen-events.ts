const SEEN_EVENT_LIMIT = 5000;
const SEEN_EVICTION_FRACTION = 5;

/** Bounded set of event ids used to drop duplicate deliveries. The oldest ids are evicted first. */
export class SeenEvents {
  private readonly ids = new Set<string>();

  /** Records the id and returns false when it was already seen. */
  add(eventId: string): boolean {
    if (this.ids.has(eventId)) {
      return false;
    }
    this.ids.add(eventId);
    if (this.ids.size > SEEN_EVENT_LIMIT) {
      this.evictOldest();
    }
    return true;
  }

  private evictOldest(): void {
    const evictCount = SEEN_EVENT_LIMIT / SEEN_EVICTION_FRACTION;
    const iterator = this.ids.values();
    for (let evicted = 0; evicted < evictCount; evicted++) {
      const next = iterator.next();
      if (next.done) {
        return;
      }
      this.ids.delete(next.value);
    }
  }
}
