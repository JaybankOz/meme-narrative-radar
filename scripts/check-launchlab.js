// scripts/check-launchlab.js
// Searches several pages of new_pools for a raydium-launchlab pool.
// Run: node --env-file=.env scripts/check-launchlab.js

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
  let found = null;
  const seen = new Set();

  // Check pages 1 to 5 of new pools
  for (let page = 1; page <= 5 && !found; page++) {
    const data = await get(`/networks/${NET}/new_pools?page=${page}`);
    const pools = data.data || [];
    for (const p of pools) seen.add(p.relationships?.dex?.data?.id);
    found = pools.find(p => p.relationships?.dex?.data?.id === "raydium") || null;
  }

  console.log("DEX IDS seen across pages:", [...seen]);

  if (!found) {
    console.log("No raydium pool in pages 1 to 5. Stop here.");
    return;
  }

  console.log("Launchlab pool:", found.attributes.address);

  // Token info: launchpad_details
  const mint = found.relationships.base_token.data.id.replace(/^solana_/, "");
  const info = await get(`/networks/${NET}/tokens/${mint}/info`);
  console.log("launchpad_details:", JSON.stringify(info.data.attributes.launchpad_details, null, 2));
})().catch(err => {
  console.error("FAILED:", err.message);
  process.exit(1);
});