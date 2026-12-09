// routes.js - API routes only. No CoinGecko calls here directly;
// backend/snapshot.js builds the snapshot, this file only serves it.
// GET /api/health -> { ok: true, stage, coingecko: hasKey, ... }
// GET /api/snapshot -> live snapshot when fresh, cached snapshot when
//   still fresh, last good live snapshot, or an empty error snapshot when live fails.
// GET /api/token/:address -> one token from the snapshot, enriched
//   with its OHLCV chart data when possible, or a live CoinGecko
//   lookup for a real Solana address, or 404.
const { getSnapshot, findTokenInSnapshot, getLiveTokenDetail, enrichTokenWithOhlcv } = require("./snapshot");

const sendJson = (res, status, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
};

const looksLikeAddress = (value) => /^[A-Za-z0-9]{32,44}$/.test(value);

const handleApi = async (req, res, cache) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const path = url.pathname;

  if (req.method === "GET" && path === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      stage: 8,
      coingecko: Boolean((process.env.COINGECKO_API_KEY ?? "").trim()),
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  if (req.method === "GET" && path === "/api/snapshot") {
    try {
      const snapshot = await getSnapshot(cache);
      sendJson(res, 200, snapshot);
    } catch (err) {
      sendJson(res, 500, { error: "snapshot could not be built" });
    }
    return true;
  }

  const tokenMatch = path.match(/^\/api\/token\/([^/]+)$/);
  if (req.method === "GET" && tokenMatch) {
    const name = decodeURIComponent(tokenMatch[1]);
    try {
      const snapshot = await getSnapshot(cache);
      const token = findTokenInSnapshot(snapshot, name);
      if (token) {
        // Snapshot rows have no ohlcv, so enrich with the chart data
        // when possible; on failure the snapshot row is returned as-is.
        sendJson(res, 200, await enrichTokenWithOhlcv(token));
        return true;
      }
      if (looksLikeAddress(name)) {
        try {
          const live = await getLiveTokenDetail(name);
          sendJson(res, 200, live);
          return true;
        } catch (err) {
          sendJson(res, 404, { error: "token not found", token: name });
          return true;
        }
      }
      sendJson(res, 404, { error: "token not found", token: name });
    } catch (err) {
      sendJson(res, 500, { error: "token lookup failed" });
    }
    return true;
  }

  return false;
};

module.exports = { handleApi, sendJson };
