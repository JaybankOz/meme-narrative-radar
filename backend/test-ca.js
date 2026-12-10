// backend/test-ca.js - Contract address (CA) proof test.
// Top gainer / top loser must carry the real Solana mint address from
// CoinGecko, never an invented one. Run: node backend/test-ca.js
const { buildNarrativeBoard, buildLaunchpadLeague } = require("./aggregate");

const now = Date.now();
const pool = (over) => ({
  poolId: "solana_x", poolAddress: "addr", tokenAddress: "tok", token: "T", tokenName: "T",
  tokenSymbol: "T", dexId: "pump-fun", priceUsd: 0.00001, fdvUsd: 10_000, reserveUsd: 1_000,
  createdAt: new Date(now - 3_600_000).toISOString(), change1h: 0, change6h: 0, change24h: 0,
  volume1h: 0, volume6h: 0, volume24h: 0, buys24h: 0, sells24h: 0, imageUrl: "https://example.invalid/img.png", ...over,
});

const pools = [
  pool({ tokenAddress: "DogMintAddress11111111111111111111111111", tokenName: "Dogecoin", tokenSymbol: "DOGE", fdvUsd: 60_000, change1h: 80, change24h: 100, poolAddress: "addr1" }),
  // RUGDOG is a loser, not a rug here: -40% 1h / -50% 24h is above
  // the -90% dead line, so it stays an eligible top loser. A dead
  // token (-96% 24h) would be excluded from top losers instead.
  pool({ tokenAddress: "RugMintAddress22222222222222222222222222", tokenName: "Rug Dog", tokenSymbol: "RUGDOG", fdvUsd: 1_000, change1h: -40, change24h: -50, poolAddress: "addr3" }),
];

let failures = 0;
const check = (label, ok) => { if (!ok) { failures += 1; console.log(`FAIL ${label}`); } };
const looksLikeAddress = (v) => /^[A-Za-z0-9]{32,44}$/.test(v ?? "");

const narratives = buildNarrativeBoard(pools);
const dog = narratives.find((n) => n.name === "Dog");
check("Dog top gainer label DOGE (1h +80%)", dog.top_gainer.startsWith("DOGE") && dog.top_gainer.includes("(1h)") && dog.top_gainer.includes("+80.0%"));
check("Dog top gainer address is the DOGE mint", dog.top_gainer_address === "DogMintAddress11111111111111111111111111");
check("Dog top gainer address looks like a Solana address", looksLikeAddress(dog.top_gainer_address));
check("Dog top gainer token DOGE", dog.top_gainer_token === "DOGE");
check("Dog top gainer pool addr1", dog.top_gainer_pool === "addr1");
check("Dog top gainer image passes through", dog.top_gainer_image === "https://example.invalid/img.png");
check("Dog top loser address is the RUGDOG mint", dog.top_loser_address === "RugMintAddress22222222222222222222222222");
check("Dog top loser token RUGDOG", dog.top_loser_token === "RUGDOG");
// A dead token (-99% 1h) is never a top loser: it belongs on Rug
// Board, not in the Narrative top losers, even though its CA is real.
const deadBoard = buildNarrativeBoard([
  ...pools,
  pool({ tokenAddress: "DeadMintAddress33333333333333333333333333", tokenName: "Dead Dog", tokenSymbol: "DEAD", fdvUsd: 1_000, change1h: -99, change24h: -99, poolAddress: "addr9" }),
]).find((n) => n.name === "Dog");
check("Dead token (-99% 1h) is never a top loser", !deadBoard.top_losers.some((t) => t.tokenAddress === "DeadMintAddress33333333333333333333333333") && deadBoard.top_loser.startsWith("RUGDOG"));

const { rows } = buildLaunchpadLeague(pools, now);
const pump = rows.find((r) => r.id === "pump-fun");
check("Pump.fun top gainer address is the DOGE mint", pump.top_gainer_address === "DogMintAddress11111111111111111111111111");
check("Pump.fun top loser address is the RUGDOG mint", pump.top_loser_address === "RugMintAddress22222222222222222222222222");
const empty = buildLaunchpadLeague([], now).rows.find((r) => r.id === "pump-fun");
check("Empty launchpad top gainer is none with no address", empty.top_gainer === "none" && empty.top_gainer_address === "");

// --- Frontend render check (Node stub for window, no browser) ---
const fs = require("node:fs");
const vm = require("node:vm");
const sandbox = { window: { MNR: { format: {
  fmtPct: (n) => `${n >= 0 ? "+" : ""}${Number(n).toFixed(1)}%`,
  fmtCappedPct: (n, unreliable) => (unreliable ? ">10,000%" : `${n >= 0 ? "+" : ""}${Number(n).toFixed(1)}%`),
  fmtSignedUsd: (n) => `${n >= 0 ? "+" : "-"}$${Math.abs(n)}`,
  fmtUsd: (n) => `$${n}`,
  fmtPrice: (n) => `$${n}`,
  pctClass: (n) => (n >= 0 ? "gain" : "loss"),
} } }, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(`${__dirname}/../js/render.js`, "utf8"), sandbox);
const R = sandbox.window.MNR.render;
// Flat Narrative Board: one row per token. The DOGE row carries
// its CA as a clickable button; RUGDOG is not in the flat list,
// so it must never render here.
const narrHtml = R.narratives({ narratives_tokens: [{ token: "DOGE", tokenName: "Dogecoin", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "https://example.invalid/img.png", narrative: "Dog", change1h: 80, price: 0.00001, fdv: 60_000, liquidity: 9_000 }] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Narrative top gainer renders as a button with the CA", narrHtml.includes('data-token="DogMintAddress11111111111111111111111111"') && narrHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"'));
check("Narrative flat row shows its narrative next to the token", narrHtml.includes(">Dog<"));
check("Narrative top loser is not rendered", !narrHtml.includes('data-token="RugMintAddress22222222222222222222222222"') && !narrHtml.includes("RUGDOG"));
// Flat Launchpad League: one row per token. The DOGE row carries
// its CA as a clickable button, with its launchpad next to it;
// RUGDOG is not in the flat list, so it must never render here.
const lpHtml = R.launchpads({ launchpad_tokens: [{ token: "DOGE", tokenName: "Dogecoin", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "https://example.invalid/img.png", narrative: "Dog", launchpad: "pump-fun", launchpad_label: "Pump.fun", change1h: 80, price: 0.00001, fdv: 60_000, liquidity: 9_000 }] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Launchpad top gainer renders as a button with the CA", lpHtml.includes('data-token="DogMintAddress11111111111111111111111111"') && lpHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"'));
check("Launchpad flat row shows its launchpad next to the token", lpHtml.includes(">Pump.fun<"));
check("Launchpad top loser is not rendered", !lpHtml.includes('data-token="RugMintAddress22222222222222222222222222"') && !lpHtml.includes("RUGDOG"));
const noneHtml = R.launchpads({ launchpad_tokens: [] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Empty launchpad flat list renders No gainers yet, not a button", noneHtml.includes("No gainers yet") && !noneHtml.includes("data-token-address"));
const bondHtml = R.bonding({ bonding: [{ token: "DOGE", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.00001, fdv: 60000, liquidity: 9000, change_1h: 80, change_6h: 200, change_24h: 100, volume_24h: 48000, bonding_progress: 60, age: "35m" }] }, "24h", "all", { key: "change_1h", dir: "desc" }, { page: 1, pageSize: 10 });
check("Bonding token renders as a button with the CA", bondHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"'));

console.log(`CA test: ${failures} failures.`);
if (failures) process.exit(1);
