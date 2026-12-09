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
//     narratives, narrativesByLaunchpad, narratives_tokens,
//     narrativesTokensByLaunchpad, bonding, launchpads,
//     launchpad_tokens, launchpadTokensByLaunchpad, rugs, biggestLoser }
// narratives is the overall ("all") grouped board; narrativesByLaunchpad holds
// the same board recomputed per launchpad, so the frontend filter can
// show a different Narrative Board per launchpad. narratives_tokens
// is the flat Narrative Board: one row per token, top 20 positive
// gainers only, each with its narrative as a column; the frontend
// renders that, not the grouped board. launchpad_tokens is the
// flat Launchpad League, the same shape: one row per token, top 20
// positive gainers only, each with its launchpad as a column;
// launchpadTokensByLaunchpad is the same list per launchpad, for
// the launchpad filter.
// sources records, per CoinGecko call, how many pools it returned and
// whether it failed (e.g. 401 without a key). A dex source returning
// 0 is reported in sources / error, never silently shown as a real 0.
// Peaks are recorded in the cache on every live build, so the Rug
// Board's peak FDV / peak liquidity grow from our own history.
const config = require("./config");
const client = require("./coingecko");
const { buildNarrativeBoard, buildNarrativesByLaunchpad, buildNarrativeTokens, buildNarrativeTokensByLaunchpad, buildBondingRadar, buildLaunchpadLeague, buildLaunchpadTokens, buildLaunchpadTokensByLaunchpad, buildRugBoard } = require("./aggregate");
const { LAUNCHPADS } = require("./tagging");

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
  narratives_tokens: [],
  narrativesTokensByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
  launchpad_tokens: [],
  launchpadTokensByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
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
    top_gainers: [],
    top_losers: [],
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
// Calls run in batches of 4 at a time (Promise.allSettled), not
// strictly one after another, so a 19-call build finishes in a few
// seconds instead of ~10s+ and stays well under the Vercel 10s
// serverless timeout. No pause between calls: with a Pro key the
// limit is 500 calls/min and a build is only 19 calls. Without a
// key every onchain endpoint now returns 401, so the sources list
// is how Vercel logs show that.
// Solana only: every call is /networks/solana/... in backend/coingecko.js.
const runLimited = async (jobs, limit = 4) => {
  const results = [];
  for (let i = 0; i < jobs.length; i += limit) {
    const batch = jobs.slice(i, i + limit);
    const settled = await Promise.allSettled(batch.map((job) => job.fn()));
    settled.forEach((result, idx) => {
      const { label } = batch[idx];
      if (result.status === "fulfilled") {
        const rows = result.value ?? [];
        console.log(`snapshot ${label}: ${rows.length} pools`);
        results.push({ label, count: rows.length, status: "ok", rows });
      } else {
        const status = `failed: ${String(result.reason?.message ?? result.reason).slice(0, 120)}`;
        console.log(`snapshot ${label}: ${status}`);
        results.push({ label, count: 0, status, rows: [] });
      }
    });
  }
  return results;
};

const fetchLivePools = async () => {
  const started = Date.now();
  const trendingJobs = [1, 2, 3, 4].map((page) => ({
    label: `trending page ${page}`,
    fn: () => client.getTrendingPools(page),
  }));
  const trending = await runLimited(trendingJobs, 3);
  let results = [...trending];
  // Early abort: if trending returned nothing and every trending call
  // failed (401 without a key, then 429 from the burst), the dex calls
  // will fail the same way. Skip them instead of burning the rate
  // limit and blowing the Vercel 10s serverless timeout.
  const trendingPools = trending.flatMap((r) => r.rows);
  if (trendingPools.length === 0 && trending.every((s) => s.status !== "ok")) {
    console.log("snapshot: trending all failed, skipping dex/new pools");
    return { pools: [], sources: results.map(({ label, count, status }) => ({ label, count, status })) };
  }
  const restJobs = [];
  for (const dexId of ["pump-fun", "raydium-launchlab", "letsbonk-fun"]) {
    for (let page = 1; page <= 4; page += 1) {
      restJobs.push({ label: `dex ${dexId} page ${page}`, fn: () => client.getDexPools(dexId, page) });
    }
  }
  if (config.coingeckoApiKey) {
    for (let page = 1; page <= 3; page += 1) {
      restJobs.push({ label: `new pools page ${page}`, fn: () => client.getNewPools(page) });
    }
  }
  results = [...results, ...(await runLimited(restJobs, 4))];
  const pools = results.flatMap((r) => r.rows);
  console.log(`snapshot build: ${pools.length} pools in ${Date.now() - started}ms`);
  return {
    pools: dedupePools(pools.filter((p) => p.fdvUsd > 0)),
    sources: results.map(({ label, count, status }) => ({ label, count, status })),
  };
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
    narratives_tokens: buildNarrativeTokens(pools, 20, now),
    narrativesTokensByLaunchpad: buildNarrativeTokensByLaunchpad(pools, 20, now),
    launchpad_tokens: buildLaunchpadTokens(pools, 20, now),
    launchpadTokensByLaunchpad: buildLaunchpadTokensByLaunchpad(pools, 20, now),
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
// Chart is minute OHLCV first (see getPoolOhlcvWithFallback in
// coingecko.js): a token launched minutes ago has only 1 daily
// candle, which can never draw a chart, but it has many 1- and
// 5-minute candles. ohlcvLabel / ohlcvCaption say which timeframe
// the chart actually came from, so the chart caption is honest.
const getLiveTokenDetail = async (address) => {
  const token = await client.getToken(address);
  const topPool = token.topPools?.[0];
  const chart = topPool?.poolAddress
    ? await client.getPoolOhlcvWithFallback(topPool.poolAddress)
    : { ohlcv: [], label: "", caption: "" };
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
    ohlcv: chart.ohlcv ?? [],
    ohlcvLabel: chart.label ?? "",
    ohlcvCaption: chart.caption ?? "",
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
      ...(live.ohlcvLabel ? { ohlcvLabel: live.ohlcvLabel } : {}),
      ...(live.ohlcvCaption ? { ohlcvCaption: live.ohlcvCaption } : {}),
    };
  } catch (err) {
    return token;
  }
};

module.exports = { buildEmptySnapshot, buildLiveSnapshot, getSnapshot, findTokenInSnapshot, getLiveTokenDetail, enrichTokenWithOhlcv };
