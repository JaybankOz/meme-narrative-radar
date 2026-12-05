// scripts/check-fdv.js
// Confirms fdv_usd is present and numeric on Launchlab pools.
// Run: node --env-file=.env scripts/check-fdv.js

const KEY = process.env.COINGECKO_API_KEY;
const BASE = "https://pro-api.coingecko.com/api/v3/onchain";

async function get(path) {
  const res = await fetch(BASE + path, {
    headers: { "x-cg-pro-api-key": KEY, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

(async () => {
  const data = await get(`/networks/solana/dexes/raydium-launchlab/pools?page=1`);
  const pools = data.data || [];

  // Count pools where fdv_usd is a real number, not null or missing
  const withFdv = pools.filter(p => p.attributes.fdv_usd && !isNaN(Number(p.attributes.fdv_usd)));
  const withMcap = pools.filter(p => p.attributes.market_cap_usd);

  console.log("pools:", pools.length);
  console.log("with fdv_usd:", withFdv.length);
  console.log("with market_cap_usd:", withMcap.length);
})().catch(err => {
  console.error("FAILED:", err.message);
  process.exit(1);
});