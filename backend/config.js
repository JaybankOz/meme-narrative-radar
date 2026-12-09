// config.js - all settings in one place. No secrets here, only defaults.
// Real values come from .env, with safe defaults when .env is missing.
const path = require("node:path");

const rootDir = path.join(__dirname, "..");
const dataDir = path.join(rootDir, "data");

const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "127.0.0.1",
  coingeckoApiKey: (process.env.COINGECKO_API_KEY ?? "").trim(),
  // "demo" (default, Analyst / demo key) or "pro". Decides the base URL
  // and the header name in backend/coingecko.js. Never log the key.
  coingeckoApiTier: (process.env.COINGECKO_API_TIER ?? "demo").toLowerCase() === "pro" ? "pro" : "demo",
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS ?? 300),
  rootDir,
  dataDir,
  samplePath: path.join(dataDir, "sample.json"),
};

module.exports = config;
