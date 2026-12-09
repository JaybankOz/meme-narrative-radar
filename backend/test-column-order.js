// backend/test-column-order.js - Narrative / Launchpad tokens on the left.
// Test data only: hand-built rows, never served to users.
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

const narratives = [{
  name: "Dog", change_1h: 1, change_6h: 2, change_24h: 3,
  dollar_1h: 100, dollar_6h: 200, dollar_24h: 300, tokens: 5,
  top_gainer: "DOGE +80.0% (1h)", top_gainer_token: "DOGE", top_gainer_address: "DogMintAddress11111111111111111111111111", top_gainer_pool: "addr1", top_gainer_image: "",
  top_loser: "RUGDOG -40.0% (1h)", top_loser_token: "RUGDOG", top_loser_address: "RugMintAddress1111111111111111111111111", top_loser_pool: "addr2", top_loser_image: "",
}];
const narrHtml = render.narratives({ narratives }, "24h", { key: "change", dir: "desc" }, "all");
const narrCells = cellTexts(narrHtml);
check("Narrative row order is Narrative, Top gainers, Change, Dollar, Tokens",
  narrCells.length === 5 && narrCells[0] === "Dog" && narrCells[1].includes("DOGE") &&
  narrCells[2].includes("3.0%") && narrCells[3].includes("300") && narrCells[4] === "5");
check("Narrative top gainer is a clickable token button with its CA",
  narrHtml.includes('data-token-address="DogMintAddress11111111111111111111111111"'));
check("Narrative row has no top loser cell: RUGDOG is not rendered",
  !narrHtml.includes("RUGDOG") && !narrHtml.includes("RugMintAddress1111111111111111111111111"));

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

// Headers in index.html must match the row order.
const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const headerOrder = (sectionId) => {
  const section = indexHtml.split(`id="${sectionId}"`)[1].split("</thead>")[0];
  return [...section.matchAll(/data-sort="([^"]+)"/g)].map((m) => m[1]);
};
check("Narrative headers are name, top_gainer, change, dollar, tokens",
  JSON.stringify(headerOrder("narrative-board")) === JSON.stringify(["name", "top_gainer", "change", "dollar", "tokens"]));
check("Launchpad headers are label, top_gainer, change, fdv_change, tokens_7d",
  JSON.stringify(headerOrder("launchpad-league")) === JSON.stringify(["label", "top_gainer", "change", "fdv_change", "tokens_7d"]));
check("No Top losers header anywhere in index.html",
  !indexHtml.includes("Top loser") && !indexHtml.includes("top_loser"));

// Sorting still works on the moved columns.
const sorted = render.narratives({ narratives: [
  { ...narratives[0], name: "Cat", top_gainer: "CAT +10.0% (1h)" },
  { ...narratives[0], name: "Dog", top_gainer: "DOGE +80.0% (1h)" },
] }, "24h", { key: "top_gainer", dir: "desc" }, "all");
check("Sort by top_gainer still puts the highest 1h gainer first", sorted.indexOf("Dog") < sorted.indexOf("Cat"));

console.log(`Column order test: ${failures} failures.`);
if (failures) process.exit(1);
