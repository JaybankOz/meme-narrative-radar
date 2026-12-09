// snapshot.js - Stage 8. Builds one snapshot from live CoinGecko data
// or, when live data fails or there is no key, from the sample file.
// The ONLY place live pools are turned into boards. Used by
// backend/routes.js (Node server) and by api/*.js (Vercel serverless),
// so both paths return the same shape.
//
// Snapshot shape (matches js/render.js):
//   { updated, updatedAt, source: "live" | "sample", cached, error?,
//     narratives, bonding, launchpads, rugs, biggestLoser }
// Peaks are recorded in the cache on every live build, so the Rug
// Board's peak FDV / peak liquidity grow from our own history.
const fs = require("node:fs");
const config = require("./config");
const client = require("./coingecko");
const { buildNarrativeBoard, buildBondingRadar, buildLaunchpadLeague, buildRugBoard } = require("./aggregate");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const loadSample = () => {
  const raw = fs.readFileSync(config.samplePath, "utf8");
  const sample = JSON.parse(raw);
  const biggestLoser = [...(sample.launchpads ?? [])]
    .sort((a, b) => a.fdv_change_24h - b.fdv_change_24h)[0] ?? null;
  return {
    ...sample,
    updated: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: "sample",
    biggestLoser,
  };
};

const dedupePools = (pools) => {
  const seen = new Map();
  for (const pool of pools) {
    const key = pool.poolAddress || pool.poolId;
    if (key && !seen.has(key)) seen.set(key, pool);
  }
  return [...seen.values()];
};

// Fetch live pools, tolerating a failed endpoint. Returns [] on total
// failure; the caller decides the fallback. Calls are sequential with
// a short pause, so unauthenticated requests do not burst the rate limit.
const fetchLivePools = async () => {
  const pools = [];
  const tryFetch = async (label, fn) => {
    try {
      const rows = await fn();
      console.log(`snapshot ${label}: ${rows.length} pools`);
      pools.push(...rows);
    } catch (err) {
      console.log(`snapshot ${label}: failed (${err.message.slice(0, 120)})`);
    }
    await sleep(500);
  };
  await tryFetch("trending page 1", () => client.getTrendingPools(1));
  await tryFetch("trending page 2", () => client.getTrendingPools(2));
  for (const dexId of ["pump-fun", "raydium-launchlab", "letsbonk-fun"]) {
    await tryFetch(`dex ${dexId}`, () => client.getDexPools(dexId, 1));
  }
  if (config.coingeckoApiKey) {
    await tryFetch("new pools", () => client.getNewPools(1));
  }
  return dedupePools(pools.filter((p) => p.fdvUsd > 0));
};

const buildLiveSnapshot = async (cache) => {
  const pools = await fetchLivePools();
  if (pools.length < 3) throw new Error(`only ${pools.length} live pools fetched, need at least 3`);
  const now = Date.now();
  for (const pool of pools) {
    cache.recordPeak(pool.poolAddress || pool.tokenAddress, { fdv_usd: pool.fdvUsd, reserve_in_usd: pool.reserveUsd });
  }
  const getPeak = (id) => cache.getPeak(id);
  const { rows: launchpads, biggestLoser } = buildLaunchpadLeague(pools, now);
  return {
    updated: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    source: "live",
    cached: false,
    narratives: buildNarrativeBoard(pools),
    bonding: buildBondingRadar(pools, now),
    launchpads,
    rugs: buildRugBoard(pools, getPeak, now),
    biggestLoser,
  };
};

// Main entry: fresh cached snapshot if there is one, else build live,
// else the last good snapshot, else the sample snapshot. Never throws.
// The fallback is cached too, so a failed live refresh does not make
// every request re-hit CoinGecko. Concurrent callers share one build.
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
      if (stale) {
        cache.setSnapshot(stale);
        return { ...stale, cached: true, error: `Live refresh failed, showing last good data: ${err.message}` };
      }
      const sample = loadSample();
      sample.error = `Live data unavailable (${err.message}), showing sample data.`;
      cache.setSnapshot(sample);
      return sample;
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

module.exports = { loadSample, buildLiveSnapshot, getSnapshot, findTokenInSnapshot, getLiveTokenDetail };
