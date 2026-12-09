// cache.js - in-memory cache with a timestamp, plus the peak store.
// Stage 4 only: it holds the sample snapshot. No CoinGecko calls yet.
// Stage 8 will fill the peak store from real snapshots.
// Peak store shape per pool: { timestamp, fdv_usd, reserve_in_usd }, kept 24h.
const PEAK_KEEP_MS = 24 * 60 * 60 * 1000;

class Cache {
  constructor(ttlSeconds = 300) {
    this.ttlMs = ttlSeconds * 1000;
    this.snapshot = null;
    this.snapshotAt = 0;
    this.peaks = new Map();
  }

  getSnapshot() {
    if (!this.snapshot) return null;
    if (Date.now() - this.snapshotAt > this.ttlMs) return null;
    return this.snapshot;
  }

  // Last good snapshot even when stale, for the Stage 8 fallback.
  getStaleSnapshot() {
    return this.snapshot;
  }

  setSnapshot(snapshot) {
    this.snapshot = snapshot;
    this.snapshotAt = Date.now();
    return snapshot;
  }

  // Record a peak sample for one pool. Called by the snapshot refresh in Stage 8.
  recordPeak(poolId, { fdv_usd, reserve_in_usd }) {
    const now = Date.now();
    const list = this.peaks.get(poolId) ?? [];
    list.push({ timestamp: now, fdv_usd, reserve_in_usd });
    // Keep only the last 24h.
    const kept = list.filter((p) => now - p.timestamp <= PEAK_KEEP_MS);
    this.peaks.set(poolId, kept);
    return kept;
  }

  getPeak(poolId) {
    const list = this.peaks.get(poolId) ?? [];
    if (!list.length) return null;
    return {
      peakFdv: Math.max(...list.map((p) => p.fdv_usd ?? 0)),
      peakLiquidity: Math.max(...list.map((p) => p.reserve_in_usd ?? 0)),
      samples: list.length,
      firstSeenAt: list[0].timestamp,
    };
  }
}

module.exports = Cache;
