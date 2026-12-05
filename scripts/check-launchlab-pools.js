// scripts/check-launchlab-pools.js
// Lists top pools on raydium-launchlab and letsbonk-fun.
// Run: node --env-file=.env scripts/check-launchlab-pools.js

const KEY = process.env.COINGECKO_API_KEY;
const BASE = "https://pro-api.coingecko.com/api/v3/onchain";
const NET = "solana";

async function get(path) {
  const res = await fetch(BASE + path, {
    headers: { "x-cg-pro-api-key": KEY, accept: "application/json" },
  });
  console.log(`[${res.status}] ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

(async () => {
  for (const dex of ["raydium-launchlab", "letsbonk-fun"]) {
    console.log(`\n===== ${dex} =====`);

    // This is the call that matters: pools that belong to this one dex
    const data = await get(`/networks/${NET}/dexes/${dex}/pools?page=1`);
    const pools = data.data || [];
    console.log("pools returned:", pools.length);

    for (const p of pools.slice(0, 5)) {
      const a = p.attributes;
      console.log({
        name: a.name,
        address: a.address,
        dex: p.relationships?.dex?.data?.id,
        created: a.pool_created_at,
        market_cap_usd: a.market_cap_usd,
        fdv_usd: a.fdv_usd,
        reserve_in_usd: a.reserve_in_usd,
        h24_change: a.price_change_percentage?.h24,
      });
    }
  }
})().catch(err => {
  console.error("FAILED:", err.message);
  process.exit(1);
});