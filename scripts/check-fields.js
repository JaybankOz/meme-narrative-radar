// scripts/check-fields.js
// Checks which CoinGecko fields exist for Solana pools.
// Run: node --env-file=.env scripts/check-fields.js
// Needs Node 18 or newer (built-in fetch).

const KEY = process.env.COINGECKO_API_KEY;
const BASE = "https://pro-api.coingecko.com/api/v3/onchain";
const NET = "solana";

async function get(path) {
  const res = await fetch(BASE + path, {
    headers: { "x-cg-pro-api-key": KEY, accept: "application/json" },
  });
  console.log(`\n[${res.status}] ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

(async () => {
  if (!KEY) throw new Error("COINGECKO_API_KEY is empty in .env");

  // 1. New pools: which dex ids appear, and what fields a pool has
  const newPools = await get(`/networks/${NET}/new_pools`);
  const pools = newPools.data || [];
  const dexIds = [...new Set(pools.map(p => p.relationships?.dex?.data?.id))];
  console.log("\nDEX IDS SEEN:", dexIds);
  console.log("Pool attribute keys:", Object.keys(pools[0]?.attributes || {}));

  // Pick one Pump.fun pool and one Launchlab pool if they exist
  const pick = id => pools.find(p => p.relationships?.dex?.data?.id === id);
  const targets = [pick("pump-fun"), pick("raydium-launchlab")].filter(Boolean);
  if (targets.length === 0) {
    console.log("No pump-fun or raydium-launchlab pool in new_pools. Stop here.");
    return;
  }

  for (const pool of targets) {
    const addr = pool.attributes.address;
    const dex = pool.relationships.dex.data.id;
    console.log(`\n===== ${dex} pool ${addr} =====`);

    // 2. Pool detail: current liquidity, market cap, 1h/6h/24h change
    const detail = await get(`/networks/${NET}/pools/${addr}`);
    const a = detail.data.attributes;
    console.log("reserve_in_usd (liquidity now):", a.reserve_in_usd);
    console.log("market_cap_usd:", a.market_cap_usd);
    console.log("fdv_usd:", a.fdv_usd);
    console.log("price_change_percentage:", a.price_change_percentage);
    console.log("volume_usd:", a.volume_usd);
    console.log("Any history-looking keys?", Object.keys(a).filter(k => /hist|peak|max|ago/i.test(k)));

    // 3. OHLCV: is there price history for the last 24 hours?
    const ohlcv = await get(`/networks/${NET}/pools/${addr}/ohlcv/hour?limit=24`);
    const candles = ohlcv.data?.attributes?.ohlcv_list || [];
    console.log("candles returned:", candles.length);
    console.log("first candle [ts, open, high, low, close, volume]:", candles[0]);

    // 4. Token info: holder data
    const baseTokenId = detail.data.relationships.base_token.data.id; // "solana_<mint>"
    const mint = baseTokenId.replace(/^solana_/, "");
    const info = await get(`/networks/${NET}/tokens/${mint}/info`);
    const t = info.data.attributes;
    console.log("token info keys:", Object.keys(t));
    console.log("holders:", t.holders);
  }

  console.log("\nDone. Paste the output here.");
})().catch(err => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});