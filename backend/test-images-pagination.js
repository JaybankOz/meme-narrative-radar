// backend/test-images-pagination.js - Coin images + Bonding pagination.
// Test data only: hand-built CoinGecko pool objects, never served to users.
// Run: node backend/test-images-pagination.js
const fs = require("node:fs");
const path = require("node:path");
const { normalizePool } = require("./coingecko");
const { buildBondingRadar, buildRugBoard } = require("./aggregate");

// Load the browser render/format files in a stubbed window, so the
// pagination + image rendering is tested as real code, not a copy.
global.window = {};
const loadBrowser = (file) => {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  // eslint-disable-next-line no-eval
  eval(src);
};
loadBrowser("js/format.js");
loadBrowser("js/render.js");
const render = global.window.MNR.render;

let failures = 0;
const check = (label, ok) => { if (!ok) { failures += 1; console.log(`FAIL ${label}`); } };

// --- 1. normalizePool: imageUrl from included base_token ---
const body = {
  data: [{
    id: "solana_pool1",
    attributes: { address: "pool1", base_token_price_usd: "0.00001", fdv_usd: "10000", reserve_in_usd: "1000", pool_created_at: new Date().toISOString(), price_change_percentage: { h1: "10", h6: "20", h24: "30" }, volume_usd: { h1: "100", h6: "600", h24: "1000" }, transactions: { h24: { buys: 5, sells: 2 } } },
    relationships: { base_token: { data: { id: "solana_tok1" } }, dex: { data: { id: "pump-fun" } } },
  }],
  included: [{ id: "solana_tok1", attributes: { name: "Dog Test", symbol: "DOGT", image_url: "https://example.com/dogt.png" } }],
};
const pool = normalizePool(body.data[0], new Map(body.included.map((i) => [i.id, i])));
check("normalizePool imageUrl from base_token image_url", pool.imageUrl === "https://example.com/dogt.png");
check("normalizePool token/symbol", pool.token === "DOGT" && pool.tokenName === "Dog Test");

const noImg = normalizePool({ attributes: {}, relationships: { base_token: { data: { id: "solana_x" } } } }, new Map());
check("normalizePool imageUrl is empty string when missing", noImg.imageUrl === "");

// --- 2. aggregate passes imageUrl through ---
const now = Date.now();
const mkPool = (i) => ({
  poolId: `p${i}`, poolAddress: `addr${i}`, tokenAddress: `tok${i}`, token: `T${i}`,
  tokenName: `Token ${i}`, tokenSymbol: `T${i}`, dexId: "pump-fun", priceUsd: 0.00001,
  fdvUsd: 10_000 + i, reserveUsd: 1_000, createdAt: new Date(now - 3_600_000).toISOString(),
  change1h: i, change6h: i, change24h: i, volume1h: 100, volume6h: 600, volume24h: 1_000,
  buys24h: 1, sells24h: 0, imageUrl: i === 24 ? "https://example.com/t24.png" : "",
});
const pools25 = Array.from({ length: 25 }, (_, i) => mkPool(i));
const bonding = buildBondingRadar(pools25, now);
check("buildBondingRadar keeps imageUrl", bonding.find((b) => b.token === "T24")?.imageUrl === "https://example.com/t24.png");
check("buildBondingRadar empty imageUrl stays empty", bonding.find((b) => b.token === "T1")?.imageUrl === "");

// Rug board also carries the image through.
const rugPool = { ...mkPool(99), change24h: -96, fdvUsd: 1_000, reserveUsd: 1_000, imageUrl: "https://example.com/rug.png" };
const rugs = buildRugBoard([rugPool], () => ({ peakFdv: 25_000, peakLiquidity: 12_000, samples: 5, firstSeenAt: now - 7_200_000 }), now);
check("buildRugBoard keeps imageUrl", rugs[0]?.imageUrl === "https://example.com/rug.png");

// --- 3. Pagination: 25 bonding rows ---
const data = { bonding, narratives: [], launchpads: [], rugs: [] };
const total = render.bondingTotal(data, "all");
check("bondingTotal is 25", total === 25);
const page = render.paginateRows(bonding, 1, 20);
check("paginate page 1 size 20 has 20 rows, 2 pages", page.pageRows.length === 20 && page.pages === 2 && page.total === 25);
check("paginate page 2 has 5 rows", render.paginateRows(bonding, 2, 20).pageRows.length === 5);
check("paginate page 3 clamps to page 2", render.paginateRows(bonding, 3, 20).page === 2);
check("paginate page size 10 gives 3 pages", render.paginateRows(bonding, 1, 10).pages === 3);
check("paginate page size 50 gives 1 page", render.paginateRows(bonding, 1, 50).pages === 1);
check("paginate invalid size falls back to 10", render.paginateRows(bonding, 1, 999).pageSize === 10);

const html1 = render.bonding(data, "24h", "all", { key: "change_24h", dir: "desc" }, { page: 1, pageSize: 10 });
check("render bonding page 1 size 10 shows 10 rows", (html1.match(/<tr>/g) ?? []).length === 10);
const html2 = render.bonding(data, "24h", "all", { key: "change_24h", dir: "desc" }, { page: 2, pageSize: 10 });
check("render bonding page 2 shows different tokens", html2 !== html1 && (html2.match(/<tr>/g) ?? []).length === 10);

// --- 4. Images in rendered rows ---
check("render bonding includes <img> with CoinGecko URL", html1.includes('<img class="token-img" src="https://example.com/t24.png"'));
check("render bonding img is lazy", html1.includes('loading="lazy"'));
check("render bonding img removes itself on error", html1.includes('onerror="this.remove()"'));
check("render bonding missing image shows initial letter, no broken img", html1.includes('class="token-initial"') && !html1.includes('src=""'));

console.log(`Images + pagination test: ${failures} failures.`);
if (failures) process.exit(1);
