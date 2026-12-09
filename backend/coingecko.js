// coingecko.js - Stage 5. The ONLY file that talks to CoinGecko.
// Every other backend file asks it for data. No holder calls: holder
// signals are DROPPED, holders.count is null on checked tokens.
//
// Base URLs:
//   demo / Analyst key -> https://api.coingecko.com/api/v3/onchain
//     header: x-cg-demo-api-key
//   pro key (COINGECKO_API_TIER=pro) -> https://pro-api.coingecko.com/api/v3/onchain
//     header: x-cg-pro-api-key
// Without a key, trending pools still answer sometimes, but CoinGecko
// rate-limits unauthenticated calls hard (401 after a small burst).
// new_pools always needs a key. The snapshot builder tolerates a
// failed endpoint and returns an empty error snapshot instead.
//
// Logging: endpoint, status and time only. The key is never logged,
// never returned to the frontend, and never put in an error message.
const config = require("./config");

const DEMO_BASE = "https://api.coingecko.com/api/v3/onchain";
const PRO_BASE = "https://pro-api.coingecko.com/api/v3/onchain";

const getBase = () => (config.coingeckoApiTier === "pro" ? PRO_BASE : DEMO_BASE);
const getHeaderName = () => (config.coingeckoApiTier === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key");

class CoinGeckoError extends Error {
  constructor(status, message, path) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
    this.path = path;
  }
}

const requestJson = async (path, params = {}) => {
  const url = new URL(`${getBase()}${path}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });
  const headers = { accept: "application/json" };
  if (config.coingeckoApiKey) headers[getHeaderName()] = config.coingeckoApiKey;
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url.toString(), { headers, signal: controller.signal });
    const ms = Date.now() - started;
    console.log(`coingecko GET ${path} -> ${res.status} ${ms}ms`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.status?.error_message ?? body?.error ?? `CoinGecko request failed with status ${res.status}`;
      // No retry: the snapshot builder tolerates a failed endpoint and
      // falls back to cached live data, or an empty error snapshot. Retrying a 429 from a
      // shared, rate-limited IP only makes the limit worse.
      throw new CoinGeckoError(res.status, message, path);
    }
    return body;
  } catch (err) {
    if (err instanceof CoinGeckoError) throw err;
    if (err?.name === "AbortError") throw new CoinGeckoError(0, "CoinGecko request timed out", path);
    throw new CoinGeckoError(0, `CoinGecko request failed: ${err?.message ?? "network error"}`, path);
  } finally {
    clearTimeout(timer);
  }
};

// ---- Normalisation -------------------------------------------------------
// One canonical pool shape for the rest of the backend. FDV only, never
// market_cap_usd (null on checked Launchlab pools).
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const normalizePool = (pool, included = new Map()) => {
  const a = pool?.attributes ?? {};
  const rel = pool?.relationships ?? {};
  const baseId = rel.base_token?.data?.id ?? "";
  const baseToken = included.get(baseId);
  const baseAttr = baseToken?.attributes ?? {};
  const name = baseAttr.name ?? a.name?.split(" / ")?.[0] ?? "Unknown";
  const symbol = baseAttr.symbol ?? "";
  const tokenAddress = baseId.startsWith("solana_") ? baseId.slice("solana_".length) : baseId;
  const changes = a.price_change_percentage ?? {};
  const volumes = a.volume_usd ?? {};
  const tx = a.transactions ?? {};
  return {
    poolId: pool?.id ?? "",
    poolAddress: a.address ?? "",
    tokenAddress,
    token: symbol || name,
    tokenName: name,
    imageUrl: baseAttr.image_url ?? a.image_url ?? "",
    tokenSymbol: symbol,
    dexId: rel.dex?.data?.id ?? "",
    dexName: included.get(rel.dex?.data?.id ?? "")?.attributes?.name ?? rel.dex?.data?.id ?? "",
    priceUsd: num(a.base_token_price_usd),
    fdvUsd: num(a.fdv_usd),
    reserveUsd: num(a.reserve_in_usd),
    createdAt: a.pool_created_at ?? null,
    change1h: num(changes.h1),
    change6h: num(changes.h6),
    change24h: num(changes.h24),
    volume1h: num(volumes.h1),
    volume6h: num(volumes.h6),
    volume24h: num(volumes.h24),
    buys24h: num(tx.h24?.buys),
    sells24h: num(tx.h24?.sells),
  };
};

const includedMap = (body) => {
  const map = new Map();
  for (const item of body?.included ?? []) map.set(item.id, item);
  return map;
};

const normalizePools = (body) =>
  (body?.data ?? []).map((pool) => normalizePool(pool, includedMap(body)));

// ---- Endpoints, in Stage 5 order ----------------------------------------
// 1. New and trending Solana pools.
const getTrendingPools = async (page = 1) => {
  const body = await requestJson("/networks/solana/trending_pools", {
    include: "base_token,quote_token,dex",
    page,
  });
  return normalizePools(body);
};

// Extra call the snapshot needs: newest pools, for the 7-day cohort.
// Needs a key; throws CoinGeckoError 401 without one, which the
// snapshot builder catches and works around.
const getNewPools = async (page = 1) => {
  const body = await requestJson("/networks/solana/new_pools", {
    include: "base_token,dex",
    page,
  });
  return normalizePools(body);
};

// Pools for one dex, e.g. pump-fun, raydium-launchlab, letsbonk-fun.
const getDexPools = async (dexId, page = 1) => {
  const body = await requestJson(`/networks/solana/dexes/${dexId}/pools`, {
    include: "base_token,dex",
    page,
  });
  return normalizePools(body);
};

// 2. Token info for a known token. Top pools included. No holder data:
// the token endpoint does not return holders, and holder signals
// are dropped, so nothing here asks for them.
const getToken = async (address) => {
  const body = await requestJson(`/networks/solana/tokens/${address}`, { include: "top_pools" });
  const map = includedMap(body);
  const a = body?.data?.attributes ?? {};
  const topPools = (body?.data?.relationships?.top_pools?.data ?? [])
    .map((p) => map.get(p.id))
    .filter(Boolean)
    .map((pool) => normalizePool(pool, map));
  return {
    address: a.address ?? address,
    name: a.name ?? "",
    symbol: a.symbol ?? "",
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    imageUrl: a.image_url ?? "",
    volume24h: num(a.volume_usd?.h24),
    change24h: num(a.price_change_percentage?.h24),
    topPools,
    // Security flags, from this endpoint only. It returns no honeypot
    // or audit flag, so the honest flag is that none is available.
    securityFlags: ["No security data returned by the CoinGecko token endpoint"],
  };
};

// 3. Pool OHLCV. Returns [[timestamp, open, high, low, close, volume], ...]
const getPoolOhlcv = async (poolAddress, { timeframe = "day", aggregate = 1, limit = 30 } = {}) => {
  const body = await requestJson(`/networks/solana/pools/${poolAddress}/ohlcv/${timeframe}`, {
    aggregate,
    limit,
  });
  return body?.data?.attributes?.ohlcv_list ?? [];
};

// Pool OHLCV with a fallback chain, for Token Detail charts.
// Daily OHLCV alone never draws a chart for a memecoin launched
// minutes ago: it has only 1 daily candle, and the chart needs 2
// valid closes. Minute OHLCV is the fix: CoinGecko supports
// timeframe "minute" with aggregate 1, 5 or 15, limit up to 1000.
// A token under 5 minutes old still has only 1 five-minute candle,
// so the chain then tries 1-minute candles (120 points, last 2h),
// then hourly (48 points, last 2 days), then daily (30 points).
// Each step is only tried when the previous one returned fewer
// than 2 valid closes, so a normal token costs 1 call. Returns
// { ohlcv, timeframe, aggregate, label, caption }; ohlcv is []
// when every step failed or returned <2 closes, and the caller
// then shows "not available yet" instead of a fake chart.
const validOhlcvRows = (rows) => (rows ?? []).filter(
  (row) => Array.isArray(row) && row.length >= 5
    && Number.isFinite(Number(row[0])) && Number.isFinite(Number(row[4]))
);
const OHLCV_ATTEMPTS = [
  { timeframe: "minute", aggregate: 5, limit: 100, label: "5-minute candles", caption: "5-minute chart, last 8 hours" },
  { timeframe: "minute", aggregate: 1, limit: 120, label: "1-minute candles", caption: "1-minute chart, last 2 hours" },
  { timeframe: "hour", aggregate: 1, limit: 48, label: "hourly candles", caption: "hourly chart, last 2 days" },
  { timeframe: "day", aggregate: 1, limit: 30, label: "daily candles", caption: "daily chart, last 30 days" },
];
const getPoolOhlcvWithFallback = async (poolAddress, fetchOhlcv = getPoolOhlcv) => {
  for (const attempt of OHLCV_ATTEMPTS) {
    try {
      const rows = await fetchOhlcv(poolAddress, { timeframe: attempt.timeframe, aggregate: attempt.aggregate, limit: attempt.limit });
      if (validOhlcvRows(rows).length >= 2) {
        return { ohlcv: rows, timeframe: attempt.timeframe, aggregate: attempt.aggregate, label: attempt.label, caption: attempt.caption };
      }
    } catch (err) {
      // A failed step (401, 429, timeout) falls through to the
      // next timeframe instead of breaking the chart entirely.
    }
  }
  return { ohlcv: [], timeframe: null, aggregate: null, label: "", caption: "" };
};

// 4. Token info / security. There is no separate CoinGecko security
// endpoint for onchain tokens that returns holder or honeypot data,
// so this is the token endpoint only, by design. See getToken above.
const getTokenInfo = async (address) => getToken(address);

module.exports = {
  CoinGeckoError,
  getTrendingPools,
  getNewPools,
  getDexPools,
  getToken,
  getTokenInfo,
  getPoolOhlcv,
  getPoolOhlcvWithFallback,
  normalizePool,
};
