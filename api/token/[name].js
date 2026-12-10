// Vercel serverless function for GET /api/token/:name
// e.g. /api/token/<solana address>
// Uses the same shared snapshot + live lookup as the Node backend.
const Cache = require("../../backend/cache");
const { getSnapshot, findTokenInSnapshot, getLiveTokenDetail, enrichTokenWithLiveData } = require("../../backend/snapshot");

const cache = globalThis.__mnrCache ??= new Cache(Number(process.env.CACHE_TTL_SECONDS ?? 60));
const looksLikeAddress = (value) => /^[A-Za-z0-9]{32,44}$/.test(value);

module.exports = async (req, res) => {
  const name = String(req.query?.name ?? "");
  const snapshot = await getSnapshot(cache);
  const token = findTokenInSnapshot(snapshot, name);
  if (token) return res.status(200).json(await enrichTokenWithLiveData(token));
  if (looksLikeAddress(name)) {
    try {
      return res.status(200).json(await getLiveTokenDetail(name));
    } catch (err) {
      return res.status(404).json({ error: "token not found", token: name });
    }
  }
  return res.status(404).json({ error: "token not found", token: name });
};
