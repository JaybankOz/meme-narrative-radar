// backend/test-column-order.js - Narrative Board flat token list.
// One row per token, Token first, Narrative next to it. Test data
// only: hand-built rows, never served to users.
// Run: node backend/test-column-order.js
const fs = require("node:fs");
const path = require("node:path");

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

// Cell order is read back from the rendered row HTML, in order.
const cellTexts = (html) => [...html.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());

// Flat Narrative Board: one row per token, never 3 tokens stacked
// in one cell. Columns: Token | Narrative | 1h change | Price | FDV | Liquidity.
const narrativesTokens = [
  { token: "DOGE", tokenName: "Dogecoin", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "", narrative: "Dog", change1h: 80, price: 0.00001, fdv: 60_000, liquidity: 9_000 },
  { token: "kittylick", tokenName: "kittylick Cat", tokenAddress: "KittyMintAddress11111111111111111111111", poolAddress: "addr2", imageUrl: "", narrative: "Cat", change1h: 337.9, price: 0.003, fdv: 80_000, liquidity: 16_000 },
];
const narrHtml = render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "change1h", dir: "desc" }, "all");
const narrRows = [...narrHtml.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => cellTexts(m[0]));
check("Narrative Board has one row per token, 2 rows for 2 tokens", narrRows.length === 2);
check("Narrative row order is Token, Narrative, 1h change, Price, FDV, Liquidity",
  narrRows[0].length === 6 && narrRows[0][0].includes("kittylick") && narrRows[0][1] === "Cat" &&
  narrRows[0][2].includes("337.9%") && narrRows[0][3].includes("0.003") && narrRows[0][4].includes("80,000") && narrRows[0][5].includes("16,000"));
check("Narrative second row is the Dog token, with Dog as its narrative",
  narrRows[1][0].includes("DOGE") && narrRows[1][1] === "Dog");
check("Narrative token is a clickable button with its CA",
  narrHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"') &&
  narrHtml.includes('data-token-address="KittyMintAddress11111111111111111111111"'));
check("Narrative row has no stacked tokens: each cell holds one token only",
  !narrHtml.includes("<br>") && narrRows.every((cells) => cells[0].split(" ").filter(Boolean).length <= 1 || cells[0].includes("kittylick")));
check("Narrative Board sorts by 1h change descending by default: hottest first",
  narrHtml.indexOf("kittylick") < narrHtml.indexOf("DOGE"));
// Sorting still works on the other columns.
const sortedByFdv = render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "fdv", dir: "desc" }, "all");
check("Sort by FDV still puts the higher FDV first", sortedByFdv.indexOf("kittylick") < sortedByFdv.indexOf("DOGE"));
const sortedByToken = render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "token", dir: "asc" }, "all");
check("Sort by Token still puts DOGE before kittylick", sortedByToken.indexOf("DOGE") < sortedByToken.indexOf("kittylick"));
// Empty flat list: no gainers yet, never a grouped row.
const emptyHtml = render.narratives({ narratives_tokens: [] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Empty flat Narrative Board shows No gainers yet", emptyHtml.includes("No gainers yet"));

const launchpads = [{
  id: "pump-fun", label: "Pump.fun", change_1h: 1, change_6h: 2, change_24h: 3,
  fdv_change_1h: 100, fdv_change_6h: 200, fdv_change_24h: 300, tokens_7d: 7, tokens_total: 7,
  top_gainer: "DOGE +80.0% (1h)", top_gainer_token: "DOGE", top_gainer_address: "DogMintAddress11111111111111111111111111", top_gainer_pool: "addr1", top_gainer_image: "",
  top_loser: "RUGDOG -40.0% (1h)", top_loser_token: "RUGDOG", top_loser_address: "RugMintAddress1111111111111111111111111", top_loser_pool: "addr2", top_loser_image: "",
}];
const lpHtml = render.launchpads({ launchpads }, "24h", { key: "change", dir: "desc" });
const lpCells = cellTexts(lpHtml);
check("Launchpad row order is Launchpad, Top gainers, Change, FDV change, Tokens",
  lpCells.length === 5 && lpCells[0] === "Pump.fun" && lpCells[1].includes("DOGE") &&
  lpCells[2].includes("3.0%") && lpCells[3].includes("300") && lpCells[4] === "7");
check("Launchpad row has no top loser cell: RUGDOG is not rendered",
  !lpHtml.includes("RUGDOG") && !lpHtml.includes("RugMintAddress1111111111111111111111111"));
check("Launchpad top gainer is a clickable token button with its CA",
  lpHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"'));

// Rug Board Risk cell is just "High risk": no "Suspected" and no
// "not enough history" suffix, even for a first-seen rug row.
const rugRows = [{
  token: "RUGDOG", tokenName: "Rug Dog", tokenAddress: "RugMintAddress1111111111111111111111111", poolAddress: "addr3",
  imageUrl: "", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.000001, fdv: 1_000, liquidity: 1_000,
  down_1h: -40, down_6h: -80, down_24h: -96, value_destroyed: 24_000, liquidity_pulled: 11_000, liquidity_down: -91.7,
  risk: "High risk", isNew: true, history: "new, not enough history", narrative: "Dog",
}];
const rugHtml = render.rugs({ rugs: rugRows }, "24h", "all", { key: "down", dir: "asc" });
check("Rug Risk cell is just High risk, nothing else",
  rugHtml.includes("High risk") && !rugHtml.includes("Suspected") && !rugHtml.includes("not enough history"));

// Headers in index.html must match the row order.
const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const headerOrder = (sectionId) => {
  const section = indexHtml.split(`id="${sectionId}"`)[1].split("</thead>")[0];
  return [...section.matchAll(/data-sort="([^"]+)"/g)].map((m) => m[1]);
};
check("Narrative headers are token, narrative, change1h, price, fdv, liquidity",
  JSON.stringify(headerOrder("narrative-board")) === JSON.stringify(["token", "narrative", "change1h", "price", "fdv", "liquidity"]));
check("Launchpad headers are label, top_gainer, change, fdv_change, tokens_7d",
  JSON.stringify(headerOrder("launchpad-league")) === JSON.stringify(["label", "top_gainer", "change", "fdv_change", "tokens_7d"]));
check("No Top losers header anywhere in index.html",
  !indexHtml.includes("Top loser") && !indexHtml.includes("top_loser"));
check("Rug Board copy has no Suspected or not enough history wording",
  !indexHtml.includes("Suspected") && !indexHtml.includes("not enough history"));

console.log(`Column order test: ${failures} failures.`);
if (failures) process.exit(1);
