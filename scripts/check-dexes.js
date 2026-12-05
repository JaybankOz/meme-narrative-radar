// scripts/check-dexes.js
// Lists every Solana dex id CoinGecko knows, and keeps the ones that look like Raydium or Launchlab.
// Run: node --env-file=.env scripts/check-dexes.js

const KEY = process.env.COINGECKO_API_KEY;
const BASE = "https://pro-api.coingecko.com/api/v3/onchain";

async function get(path) {
  const res = await fetch(BASE + path, {
    headers: { "x-cg-pro-api-key": KEY, accept: "application/json" },
  });
  console.log(`[${res.status}] ${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

(async () => {
  const all = [];

  // Read pages until one comes back empty
  for (let page = 1; page <= 10; page++) {
        const res = await fetch(BASE + `/networks/solana/dexes?page=${page}`, {
      headers: { "x-cg-pro-api-key": KEY, accept: "application/json" },
    });
    if (!res.ok) break; // stop at the first page the API rejects
    const data = await res.json();
    const rows = data.data || [];
    if (rows.length === 0) break;
    for (const d of rows) all.push({ id: d.id, name: d.attributes?.name });
  }

  console.log(`\nTotal Solana dexes: ${all.length}`);

  // Keep anything that looks like Raydium, Launchlab or BONK
  const matches = all.filter(d => /raydium|launch|bonk/i.test(d.id + " " + (d.name || "")));
  console.log("Matches:", matches);
})().catch(err => {
  console.error("FAILED:", err.message);
  process.exit(1);
});