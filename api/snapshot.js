// Vercel serverless function for GET /api/snapshot
// Uses the same shared builder as the Node backend (backend/snapshot.js),
// with a module-level cache so warm invocations reuse the snapshot.
// On a cold start, or when live data fails, it falls back to the
// sample snapshot with source "sample" and an error note, never blank.
const Cache = require("../backend/cache");
const { getSnapshot } = require("../backend/snapshot");

const cache = globalThis.__mnrCache ??= new Cache(Number(process.env.CACHE_TTL_SECONDS ?? 300));

module.exports = async (req, res) => {
  const snapshot = await getSnapshot(cache);
  res.status(200).json(snapshot);
};
