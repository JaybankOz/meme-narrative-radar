// routes.js - API routes only. No CoinGecko calls in Stage 4.
// GET /api/health -> { ok: true, ... }
// GET /api/snapshot -> the sample snapshot from data/sample.json, cached.
// GET /api/token/:address -> one token from the sample snapshot, or 404.
const fs = require("node:fs");
const config = require("./config");

const loadSample = () => {
  const raw = fs.readFileSync(config.samplePath, "utf8");
  return JSON.parse(raw);
};

const sendJson = (res, status, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
};

const handleApi = (req, res, cache) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const path = url.pathname;

  if (req.method === "GET" && path === "/api/health") {
    sendJson(res, 200, { ok: true, stage: 4, coingecko: false, updatedAt: new Date().toISOString() });
    return true;
  }

  if (req.method === "GET" && path === "/api/snapshot") {
    const cached = cache.getSnapshot();
    if (cached) {
      sendJson(res, 200, { ...cached, cached: true });
      return true;
    }
    try {
      const snapshot = loadSample();
      cache.setSnapshot(snapshot);
      sendJson(res, 200, { ...snapshot, cached: false });
    } catch (err) {
      sendJson(res, 500, { error: "sample snapshot could not be loaded" });
    }
    return true;
  }

  const tokenMatch = path.match(/^\/api\/token\/([^/]+)$/);
  if (req.method === "GET" && tokenMatch) {
    const name = decodeURIComponent(tokenMatch[1]).toUpperCase();
    try {
      const snapshot = cache.getSnapshot() ?? loadSample();
      const all = [...(snapshot.bonding ?? []), ...(snapshot.rugs ?? [])];
      const token = all.find((t) => String(t.token).toUpperCase() === name);
      if (!token) {
        sendJson(res, 404, { error: "token not found", token: name });
        return true;
      }
      sendJson(res, 200, token);
    } catch (err) {
      sendJson(res, 500, { error: "token lookup failed" });
    }
    return true;
  }

  return false;
};

module.exports = { handleApi, sendJson };
