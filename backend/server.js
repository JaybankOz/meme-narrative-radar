// server.js - Stage 4 backend skeleton. No CoinGecko yet.
// Serves the static frontend from the project root, and the API from routes.js.
// Run it with: npm start
// Then open: http://127.0.0.1:3000
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");
const Cache = require("./cache");
const { handleApi } = require("./routes");

const cache = new Cache(config.cacheTtlSeconds);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const serveStatic = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  let filePath = url.pathname === "/" ? "/index.html" : url.pathname;
  // Block paths that try to escape the project root.
  const safePath = path.normalize(path.join(config.rootDir, filePath));
  if (!safePath.startsWith(config.rootDir)) {
    res.writeHead(403, { "content-type": "text/plain" });
    res.end("Forbidden");
    return true;
  }
  if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) return false;
  const ext = path.extname(safePath);
  res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream" });
  fs.createReadStream(safePath).pipe(res);
  return true;
};

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    if (handleApi(req, res, cache)) return;
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "api route not found" }));
    return;
  }
  if (!serveStatic(req, res)) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
});

server.listen(config.port, config.host, () => {
  console.log(`Meme Narrative Radar Stage 4 running at http://${config.host}:${config.port}`);
  console.log("API: /api/health, /api/snapshot, /api/token/:address");
});
