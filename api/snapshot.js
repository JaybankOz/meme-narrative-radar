// Vercel serverless function for GET /api/snapshot
// Uses the same shared builder as the Node backend (backend/snapshot.js),
// with a module-level cache so warm invocations reuse the snapshot.
// On a cold start, or when live data fails, it returns an empty
// error snapshot with source "error" and an error note, never invented data.
const Cache = require("../backend/cache");
const { getSnapshot } = require("../backend/snapshot");

const cache = globalThis.__mnrCache ??= new Cache(Number(process.env.CACHE_TTL_SECONDS ?? 300));

module.exports = async (req, res) => {
  const snapshot = await getSnapshot(cache);
  res.status(200).json(snapshot);
};
