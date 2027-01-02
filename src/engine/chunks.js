'use strict';
// Dynamic chunk manager for the unified St. Petersburg map (data/map/chunks/).
// Preloads a 3x3 window around the start point, fetches ahead on movement,
// deduplicates in-flight requests, and evicts distant chunks (LRU).
class ChunkManager {
  constructor(manifest, baseUrl = 'data/map/chunks', version = '') {
    this.manifest = manifest || { chunkSize: 700, chunks: {} };
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.version = String(version || '');
    this.chunkSize = Number(this.manifest.chunkSize) || 700;
    this.available = this.manifest.chunks || {};
    this.loaded = new Map();     // key -> { cx, cy, data, lastUsed }
    this.inflight = new Map();   // key -> Promise
    this.loadRadius = 1;         // 3x3 window (max 9 chunks around camera)
    this.evictRadius = 2;        // evict chunks outside 5x5 window
    this.lastKey = null;
    this.stats = { fetched: 0, evicted: 0, hits: 0 };
  }

  keyOf(x, y) {
    const cx = Math.floor(x / this.chunkSize);
    const cy = Math.floor(y / this.chunkSize);
    return { cx, cy, key: `${cx}_${cy}` };
  }

  urlFor(cx, cy) {
    const q = this.version ? `?v=${encodeURIComponent(this.version)}` : '';
    return `${this.baseUrl}/c_${cx}_${cy}.json${q}`;
  }

  async loadChunk(cx, cy) {
    const key = `${cx}_${cy}`;
    if (!this.available[key]) return null;
    if (this.loaded.has(key)) {
      this.loaded.get(key).lastUsed = Date.now();
      this.stats.hits++;
      return this.loaded.get(key).data;
    }
    if (this.inflight.has(key)) return this.inflight.get(key);
    if (typeof fetch !== 'function') return null;

    const p = fetch(this.urlFor(cx, cy))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          this.loaded.set(key, { cx, cy, data, lastUsed: Date.now() });
          this.stats.fetched++;
        }
        return data;
      })
      .catch(() => null)
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, p);
    return p;
  }

  async preloadAround(x, y, radius = this.loadRadius) {
    const { cx, cy } = this.keyOf(x, y);
    const tasks = [];
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const k = `${cx + dx}_${cy + dy}`;
        if (this.available[k]) tasks.push(this.loadChunk(cx + dx, cy + dy));
      }
    }
    await Promise.all(tasks);
    this.lastKey = `${cx}_${cy}`;
    return this.loaded.size;
  }

  update(x, y) {
    const { cx, cy, key } = this.keyOf(x, y);
    if (key === this.lastKey) return;
    this.lastKey = key;

    // Queue missing chunks in loadRadius
    for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
      for (let dy = -this.loadRadius; dy <= this.loadRadius; dy++) {
        const k = `${cx + dx}_${cy + dy}`;
        if (this.available[k] && !this.loaded.has(k) && !this.inflight.has(k)) {
          this.loadChunk(cx + dx, cy + dy);
        }
      }
    }

    // Evict chunks outside evictRadius
    for (const [k, entry] of this.loaded.entries()) {
      if (Math.abs(entry.cx - cx) > this.evictRadius || Math.abs(entry.cy - cy) > this.evictRadius) {
        this.loaded.delete(k);
        this.stats.evicted++;
      }
    }
  }

  getLoadedKeys() {
    return Array.from(this.loaded.keys());
  }
}

if (typeof window !== 'undefined') {
  window.ChunkManager = ChunkManager;
}
