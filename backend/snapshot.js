// snapshot.js - Stage 8. Builds one snapshot from live CoinGecko data.
// No hard-coded data, no fallback data. If live data fails, the
// snapshot is empty boards with a clear error, never invented tokens.
// The ONLY place live pools are turned into boards. Used by
// backend/routes.js (Node server) and by api/*.js (Vercel serverless),
// so both paths return the same shape.
//
// Snapshot shape (matches js/render.js):
//   { updated, updatedAt, source: "live" | "error", cached, error?,
//     sources: [{label, count, status}], poolCount,
//     narratives, narrativesByLaunchpad, bonding, launchpads, rugs, biggestLoser }
// narratives is the overall ("all") board; narrativesByLaunchpad holds
// the same board recomputed per launchpad, so the frontend filter can
// show a different Narrative Board per launchpad.
// sources records, per CoinGecko call, how many pools it returned and
// whether it failed (e.g. 401 without a key). A dex source returning
// 0 is reported in sources / error, never silently shown as a real 0.
// Peaks are recorded in the cache on every live build, so the Rug
// Board's peak FDV / peak liquidity grow from our own history.
const config = require("./config");
const client = require("./coingecko");
const { buildNarrativeBoard, buildNarrativesByLaunchpad, buildBondingRadar, buildLaunchpadLeague, buildRugBoard } = require("./aggregate");
const { LAUNCHPADS } = require("./tagging");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Empty snapshot: the three launchpads in scope, listed with no data,
// all other boards empty, biggest loser null. No numbers are invented.
const buildEmptySnapshot = (error, sources = []) => ({
  updated: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  source: "error",
  cached: false,
  sources,
  poolCount: 0,
  narratives: [],
  narrativesByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
  bonding: [],
  launchpads: Object.values(LAUNCHPADS).map(({ id, label }) => ({
    id,
    label,
    tokens_total: 0,
    change_1h: 0,
    change_6h: 0,
    change_24h: 0,
    fdv_change_1h: 0,
    fdv_change_6h: 0,
    fdv_change_24h: 0,
    tokens_7d: 0,
    top_gainer: "none",
    top_loser: "none",
  })),
  rugs: [],
  biggestLoser: null,
  ...(error ? { error } : {}),
});

const dedupePools = (pools) => {
  const seen = new Map();
  for (const pool of pools) {
    const key = pool.poolAddress || pool.poolId;
    if (key && !seen.has(key)) seen.set(key, pool);
  }
  return [...seen.values()];
};

// Fetch live pools, tolerating a failed endpoint. Returns
// { pools, sources } where sources is one entry per CoinGecko call:
// { label, count, status } with status "ok" or "failed: <message>".
// Calls are sequential with a short pause, so unauthenticated requests
// do not burst the rate limit. Without a key every onchain endpoint
// now returns 401, so the sources list is how Vercel logs show that.
// Solana only: every call is /networks/solana/... in backend/coingecko.js.
const fetchLivePools = async () => {
  const pools = [];
  const sources = [];
  const tryFetch = async (label, fn) => {
    try {
      const rows = await fn();
      console.log(`snapshot ${label}: ${rows.length} pools`);
      sources.push({ label, count: rows.length, status: "ok" });
      pools.push(...rows);
    } catch (err) {
      const status = `failed: ${err.message.slice(0, 120)}`;
      console.log(`snapshot ${label}: ${status}`);
      sources.push({ label, count: 0, status });
    }
    await sleep(config.coingeckoApiKey ? 250 : 200);
  };
  for (let page = 1; page <= 3; page += 1) {
    await tryFetch(`trending page ${page}`, () => client.getTrendingPools(page));
  }
  // Early abort: if trending returned nothing and every trending call
  // failed (401 without a key, then 429 from the burst), the dex calls
  // will fail the same way. Skip them instead of burning the rate
  // limit and blowing the Vercel 10s serverless timeout.
  if (pools.length === 0 && sources.every((s) => s.status !== "ok")) {
    console.log("snapshot: trending all failed, skipping dex/new pools");
    return { pools: [], sources };
  }
  for (const dexId of ["pump-fun", "raydium-launchlab", "letsbonk-fun"]) {
    for (let page = 1; page <= 3; page += 1) {
      await tryFetch(`dex ${dexId} page ${page}`, () => client.getDexPools(dexId, page));
    }
  }
  if (config.coingeckoApiKey) {
    for (let page = 1; page <= 2; page += 1) {
      await tryFetch(`new pools page ${page}`, () => client.getNewPools(page));
    }
  }
  return { pools: dedupePools(pools.filter((p) => p.fdvUsd > 0)), sources };
};

const buildLiveSnapshot = async (cache) => {
  const { pools, sources } = await fetchLivePools();
  const failed = sources.filter((s) => s.status !== "ok").map((s) => s.label);
  const zeroDex = sources.filter((s) => s.label.startsWith("dex ") && s.status === "ok" && s.count === 0).map((s) => s.label);
  if (pools.length < 10) {
    throw new Error(`only ${pools.length} live pools fetched, need at least 10. Failed sources: ${failed.join(", ") || "none"}. Zero-pool dex sources: ${zeroDex.join(", ") || "none"}.`);
  }
  const now = Date.now();
  for (const pool of pools) {
    cache.recordPeak(pool.poolAddress || pool.tokenAddress, { fdv_usd: pool.fdvUsd, reserve_in_usd: pool.reserveUsd });
  }
  const getPeak = (id) => cache.getPeak(id);
  const { rows: launchpads, biggestLoser } = buildLaunchpadLeague(pools, now);
  const sourceNote = [
    ...(failed.length ? [`failed sources: ${failed.join(", ")}`] : []),
    ...(zeroDex.length ? [`zero-pool dex sources: ${zeroDex.join(", ")}`] : []),
  ].join("; ");
  return {
    updated: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    source: "live",
    cached: false,
    sources,
    poolCount: pools.length,
    ...(sourceNote ? { error: sourceNote } : {}),
    narratives: buildNarrativeBoard(pools),
    narrativesByLaunchpad: buildNarrativesByLaunchpad(pools),
    bonding: buildBondingRadar(pools, now),
    launchpads,
    rugs: buildRugBoard(pools, getPeak, now),
    biggestLoser,
  };
};

// Main entry: fresh cached snapshot if there is one, else build live,
// else the last good snapshot, else an empty error snapshot. Never throws.
// The empty fallback is cached too, so a failed live refresh does not
// make every request re-hit CoinGecko. Concurrent callers share one build.
let building = null;

const getSnapshot = async (cache) => {
  const fresh = cache.getSnapshot();
  if (fresh) return { ...fresh, cached: true };
  if (building) return building;
  building = (async () => {
    try {
      const live = await buildLiveSnapshot(cache);
      cache.setSnapshot(live);
      return live;
    } catch (err) {
      const stale = cache.getStaleSnapshot?.() ?? null;
      // Only reuse a stale snapshot if it was live data, never an error.
      if (stale && stale.source === "live") {
        cache.setSnapshot(stale);
        return { ...stale, cached: true, error: `Live refresh failed, showing last good data: ${err.message}` };
      }
      const empty = buildEmptySnapshot(`Live data unavailable (${err.message}), no data to show.`);
      cache.setSnapshot(empty);
      return empty;
    } finally {
      building = null;
    }
  })();
  return building;
};

const findTokenInSnapshot = (snapshot, name) => {
  const needle = String(name).toUpperCase();
  const all = [...(snapshot.bonding ?? []), ...(snapshot.rugs ?? [])];
  return all.find((t) => String(t.token).toUpperCase() === needle
    || String(t.tokenAddress ?? "").toUpperCase() === needle
    || String(t.poolAddress ?? "").toUpperCase() === needle) ?? null;
};

// Live token detail for a real Solana address not in the snapshot.
const getLiveTokenDetail = async (address) => {
  const token = await client.getToken(address);
  const topPool = token.topPools?.[0];
  const ohlcv = topPool?.poolAddress ? await client.getPoolOhlcv(topPool.poolAddress, { timeframe: "day", aggregate: 1, limit: 30 }) : [];
  return {
    token: token.symbol || token.name,
    tokenName: token.name,
    tokenSymbol: token.symbol,
    tokenAddress: token.address,
    poolAddress: topPool?.poolAddress ?? "",
    imageUrl: token.imageUrl ?? topPool?.imageUrl ?? "",
    price: token.priceUsd,
    fdv: token.fdvUsd,
    liquidity: topPool?.reserveUsd ?? 0,
    narrative: "Other",
    launchpad: topPool?.dexId ?? "other",
    launchpad_label: topPool?.dexName ?? "Other",
    securityFlags: token.securityFlags,
    ohlcv,
    source: "live",
  };
};

// Enrich a snapshot token (bonding / rug row) with its OHLCV chart data.
// Snapshot rows carry tokenAddress + poolAddress but no ohlcv, so a
// chart could never be drawn from the snapshot alone. This does one
// live lookup by token address and merges only the chart (plus fresh
// price / FDV / liquidity when the lookup returns them). On any
// failure it returns the original token unchanged, never throws, so
// Token Detail still shows the snapshot numbers with
// "Price chart: not available yet." instead of breaking.
const looksLikeAddress = (value) => /^[A-Za-z0-9]{32,44}$/.test(String(value ?? ""));
const enrichTokenWithOhlcv = async (token) => {
  if (!token || !looksLikeAddress(token.tokenAddress)) return token;
  try {
    const live = await getLiveTokenDetail(token.tokenAddress);
    return {
      ...token,
      ...(live.price ? { price: live.price } : {}),
      ...(live.fdv ? { fdv: live.fdv } : {}),
      ...(live.liquidity ? { liquidity: live.liquidity } : {}),
      ...(live.imageUrl ? { imageUrl: live.imageUrl } : {}),
      // Keep the snapshot's tagged narrative / launchpad: the live
      // lookup returns narrative "Other" and the top pool's dex,
      // which would overwrite the tagged values.
      ohlcv: Array.isArray(live.ohlcv) ? live.ohlcv : [],
    };
  } catch (err) {
    return token;
  }
};

module.exports = { buildEmptySnapshot, buildLiveSnapshot, getSnapshot, findTokenInSnapshot, getLiveTokenDetail, enrichTokenWithOhlcv };
