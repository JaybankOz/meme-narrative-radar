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
// in one cell. Columns: Token | Narrative | 1h change | Price | FDV | Liquidity | Age.
const narrativesTokens = [
  { token: "DOGE", tokenName: "Dogecoin", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "", narrative: "Dog", change1h: 80, price: 0.00001, fdv: 60_000, liquidity: 9_000, age: "35m" },
  { token: "kittylick", tokenName: "kittylick Cat", tokenAddress: "KittyMintAddress11111111111111111111111", poolAddress: "addr2", imageUrl: "", narrative: "Cat", change1h: 337.9, price: 0.003, fdv: 80_000, liquidity: 16_000, age: "2h" },
];
const narrHtml = render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "change1h", dir: "desc" }, "all");
const narrRows = [...narrHtml.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => cellTexts(m[0]));
check("Narrative Board has one row per token, 2 rows for 2 tokens", narrRows.length === 2);
check("Narrative row order is Token, Narrative, 1h change, Price, FDV, Liquidity, Age",
  narrRows[0].length === 7 && narrRows[0][0].includes("kittylick") && narrRows[0][1] === "Cat" &&
  narrRows[0][2].includes("337.9%") && narrRows[0][3].includes("0.003") && narrRows[0][4].includes("80,000") && narrRows[0][5].includes("16,000") && narrRows[0][6] === "2h");
check("Narrative Age sorts by real age, not alphabetically: 2h after 35m when ascending",
  render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "age", dir: "asc" }, "all").indexOf("DOGE") < render.narratives({ narratives_tokens: narrativesTokens }, "24h", { key: "age", dir: "asc" }, "all").indexOf("kittylick"));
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

// Flat Launchpad League: one row per token, never 3 tokens stacked
// in one cell. Columns: Token | Launchpad | 1h change | Price | FDV | Liquidity | Age.
const launchpadTokens = [
  { token: "PUMPDOG", tokenName: "Pump Dog", tokenAddress: "LpPumpAddress11111111111111111111111", poolAddress: "addrLp1", imageUrl: "", narrative: "Dog", launchpad: "pump-fun", launchpad_label: "Pump.fun", change1h: 120, price: 0.001, fdv: 50_000, liquidity: 5_000, age: "10m" },
  { token: "LABCAT", tokenName: "Lab Cat", tokenAddress: "LpLabAddress111111111111111111111111", poolAddress: "addrLp2", imageUrl: "", narrative: "Cat", launchpad: "raydium-launchlab", launchpad_label: "Launchlab", change1h: 60, price: 0.002, fdv: 40_000, liquidity: 4_000, age: "3h" },
];
const lpHtml = render.launchpads({ launchpad_tokens: launchpadTokens }, "24h", { key: "change1h", dir: "desc" }, "all");
const lpRows = [...lpHtml.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => cellTexts(m[0]));
check("Launchpad League has one row per token, 2 rows for 2 tokens", lpRows.length === 2);
check("Launchpad row order is Token, Launchpad, 1h change, Price, FDV, Liquidity, Age",
  lpRows[0].length === 7 && lpRows[0][0].includes("PUMPDOG") && lpRows[0][1] === "Pump.fun" &&
  lpRows[0][2].includes("120.0%") && lpRows[0][3].includes("0.001") && lpRows[0][4].includes("50,000") && lpRows[0][5].includes("5,000") && lpRows[0][6] === "10m");
check("Launchpad Age sorts by real age, not alphabetically: 10m before 3h when ascending",
  render.launchpads({ launchpad_tokens: launchpadTokens }, "24h", { key: "age", dir: "asc" }, "all").indexOf("PUMPDOG") < render.launchpads({ launchpad_tokens: launchpadTokens }, "24h", { key: "age", dir: "asc" }, "all").indexOf("LABCAT"));
check("Launchpad second row is the Launchlab token, with Launchlab as its launchpad",
  lpRows[1][0].includes("LABCAT") && lpRows[1][1] === "Launchlab");
check("Launchpad token is a clickable button with its CA",
  lpHtml.includes('data-token-address="LpPumpAddress11111111111111111111111"') &&
  lpHtml.includes('data-token-address="LpLabAddress111111111111111111111111"'));
check("Launchpad row has no stacked tokens: each cell holds one token only",
  !lpHtml.includes("<br>"));
check("Launchpad League sorts by 1h change descending by default: hottest first",
  lpHtml.indexOf("PUMPDOG") < lpHtml.indexOf("LABCAT"));
// Launchpad filter: only that launchpad's tokens show.
const lpFiltered = render.launchpads(
  { launchpad_tokens: launchpadTokens, launchpadTokensByLaunchpad: { all: launchpadTokens, "pump-fun": [launchpadTokens[0]], "raydium-launchlab": [launchpadTokens[1]], "letsbonk-fun": [] } },
  "24h", { key: "change1h", dir: "desc" }, "raydium-launchlab");
check("Launchpad filter shows only that launchpad's tokens",
  lpFiltered.includes("LABCAT") && !lpFiltered.includes("PUMPDOG"));
// Empty flat list: no gainers yet, never a grouped row.
const lpEmpty = render.launchpads({ launchpad_tokens: [] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Empty flat Launchpad League shows No gainers yet", lpEmpty.includes("No gainers yet"));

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
check("Narrative headers are token, narrative, change1h, price, fdv, liquidity, age",
  JSON.stringify(headerOrder("narrative-board")) === JSON.stringify(["token", "narrative", "change1h", "price", "fdv", "liquidity", "age"]));
check("Launchpad headers are token, launchpad, change1h, price, fdv, liquidity, age",
  JSON.stringify(headerOrder("launchpad-league")) === JSON.stringify(["token", "launchpad", "change1h", "price", "fdv", "liquidity", "age"]));
check("Rug Board has NO Age header (Jay: Age only on Top Narratives, Launchpad League, Bonding)",
  !headerOrder("rug-board").includes("age"));
check("No Top losers header anywhere in index.html",
  !indexHtml.includes("Top loser") && !indexHtml.includes("top_loser"));
// Bonding Radar: 9 columns, 1h change only. 6h / 24h change are
// identical for most new tokens (launched minutes ago), so they
// add no information, they only take width and make the table wrap.
// Columns: Token | Launchpad | Price | FDV | Liquidity | 1h change |
// Volume 24h | Bonding progress | Age.
check("Bonding headers are token, launchpad, price, fdv, liquidity, change_1h, volume_24h, bonding_progress, age",
  JSON.stringify(headerOrder("bonding-radar")) === JSON.stringify(["token", "launchpad", "price", "fdv", "liquidity", "change_1h", "volume_24h", "bonding_progress", "age"]));
check("Bonding headers have no 6h or 24h change column",
  !headerOrder("bonding-radar").includes("change_6h") && !headerOrder("bonding-radar").includes("change_24h"));

const bondRow = { token: "DOGE", tokenAddress: "DogMintAddress11111111111111111111111111", poolAddress: "addr1", imageUrl: "", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.00001, fdv: 60_000, liquidity: 9_000, change_1h: 80, change_6h: 200, change_24h: 100, volume_24h: 48_000, bonding_progress: 60, age: "35m" };
const bondHtml = render.bonding({ bonding: [bondRow] }, "24h", "all", { key: "change_1h", dir: "desc" }, { page: 1, pageSize: 10 });
const bondRows = [...bondHtml.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => cellTexts(m[0]));
check("Bonding row has 9 cells, not 11", bondRows.length === 1 && bondRows[0].length === 9);
check("Bonding row shows 1h change +80.0% only, never the 6h +200% or 24h +100% values",
  bondRows[0][5].includes("+80.0%") && !bondHtml.includes("+200.0%") && !bondHtml.includes("+100.0%"));
check("Bonding row order is Token, Launchpad, Price, FDV, Liquidity, 1h change, Volume, Progress, Age",
  bondRows[0][0].includes("DOGE") && bondRows[0][1] === "Pump.fun" && bondRows[0][6].includes("48,000") &&
  bondRows[0][7].includes("60.0% to graduation") && bondRows[0][8] === "35m");
// Bonding progress cap: a snapshot value over 99% must render as
// 99.0% to graduation, never over 100% (live: progress is
// min(99, fdv / 100000 * 100), so a value like 223.49% can only
// come from a bad / wrapped value, and the render clamps it).
const bondCappedHtml = render.bonding({ bonding: [{ ...bondRow, bonding_progress: 223.49 }] }, "24h", "all", { key: "change_1h", dir: "desc" }, { page: 1, pageSize: 10 });
check("Bonding progress over 99% renders as 99.0% to graduation, never over 100%",
  bondCappedHtml.includes("99.0% to graduation") && !bondCappedHtml.includes("223.49%"));
check("Bonding progress cell does not wrap (bonding-progress class)",
  bondCappedHtml.includes('class="bonding-progress"'));

// Alignment / readability, all tables (CSS check, no browser):
// th and td vertically centred with the same line-height, sort
// buttons are centred flex rows, token image + name are centred.
const css = fs.readFileSync(path.join(__dirname, "..", "css/styles.css"), "utf8");
const renderJs = fs.readFileSync(path.join(__dirname, "..", "js/render.js"), "utf8");
const appJsTop = fs.readFileSync(path.join(__dirname, "..", "js/app.js"), "utf8");
check("CSS: th and td are vertical-align middle with line-height 1.4",
  /th,\s*td\s*{[^}]*vertical-align:\s*middle[^}]*line-height:\s*1\.4/s.test(css));
check("CSS: .sort-btn is inline-flex with align-items center and a gap",
  /\.sort-btn\s*{[^}]*display:\s*inline-flex[^}]*align-items:\s*center[^}]*gap:\s*0\.25rem/s.test(css));
check("CSS: .sort-arrow is centred, not floating up",
  /\.sort-arrow\s*{[^}]*display:\s*inline-flex[^}]*align-items:\s*center/s.test(css));
check("CSS: .token-cell-inner is inline-flex with align-items center",
  /\.token-cell-inner\s*{[^}]*display:\s*inline-flex[^}]*align-items:\s*center/s.test(css));
check("CSS: .bonding-progress never wraps",
  /#bonding-radar \.bonding-progress\s*{[^}]*white-space:\s*nowrap/s.test(css));
check("CSS: table body font is at least 0.85rem",
  /th,\s*td\s*{[^}]*font-size:\s*0\.85rem/s.test(css));

// Section layout: centered headings, short notes at the bottom,
// no generic description paragraphs. (Jay, 2026-12-09.)
const sectionHtml = (sectionId) => {
  const after = indexHtml.split(`id="${sectionId}"`)[1];
  return after.split("</section>")[0];
};
const afterTable = (sectionId) => {
  const section = sectionHtml(sectionId);
  return section.split("</table>")[1] ?? "";
};
check("Header first paragraph is the original wording plus Only on Solana",
  indexHtml.includes("Which meme narratives are hot today, which launchpads are printing, which bonding tokens are moving fastest, and what just rugged. Only on Solana.") &&
  !indexHtml.includes("predicted"));
check("Header Solana-only paragraph is gone",
  !indexHtml.includes("<p>Solana only. Pump.fun, Launchlab and LetsBonk only.</p>"));
check("Last updated, LIVE note and data-status are in the footer, not the header",
  indexHtml.split("<footer>")[1].includes('id="last-updated"') && indexHtml.split("<footer>")[1].includes('id="live-note"') && indexHtml.split("<footer>")[1].includes('id="data-status"') &&
  !indexHtml.split("</header>")[0].includes('id="last-updated"') && !indexHtml.split("</header>")[0].includes('id="live-note"'));
check("Narrative heading is Top Narratives, not Narrative Board",
  indexHtml.includes("<h2>Top Narratives</h2>") && !indexHtml.includes("Narrative Board"));
check("Narrative note is short, centered, and under the table",
  afterTable("narrative-board").includes('<p class="section-note">The hottest meme tokens on Solana</p>') &&
  !sectionHtml("narrative-board").split("</table>")[0].includes("section-note"));
check("Bonding note is shortened and under the table",
  afterTable("bonding-radar").includes('<p class="section-note">Memecoins still on the bonding curve are going up fast</p>'));
check("Bonding pagination is under the table, with the note",
  afterTable("bonding-radar").includes("pagination-controls"));
check("Bonding long description is gone: no ranked by speed, no score, no holder line",
  !indexHtml.includes("ranked by speed") && !indexHtml.includes("Score uses price change"));
check("Launchpad League has no description paragraph: old hottest sentence is gone",
  !indexHtml.includes("The hottest Solana meme tokens right now"));
check("Launchpad biggest-loser line under the table is kept",
  sectionHtml("launchpad-league").includes('id="biggest-loser-line"'));
check("Rug Board heading paragraphs are gone",
  !indexHtml.includes("ranked by how much was pulled") && !indexHtml.includes("Rule: price down more than 90%"));
check("Rug Board reserve note is an HTML comment, not a visible paragraph",
  !sectionHtml("rug-board").includes("<p>A token with no liquidity left") &&
  indexHtml.includes("<!-- Rug Board note: a token with no liquidity left"));
check("Daily Recap generic paragraph is gone",
  !indexHtml.includes("One snapshot for today"));
check("Daily Recap still has 5 lines, each with a label and a value span",
  (sectionHtml("daily-recap").match(/class="recap-label"/g) ?? []).length === 5 &&
  (sectionHtml("daily-recap").match(/class="recap-value"/g) ?? []).length === 5);
check("Daily Recap keeps its loser and rug lines, and its Copy button",
  sectionHtml("daily-recap").includes("Biggest loser launchpad today") &&
  sectionHtml("daily-recap").includes("Biggest suspected rug today") &&
  indexHtml.includes('id="copy-recap"'));
check("CSS: the six section headings are centered with no left bar",
  /#narrative-board h2,\s*#bonding-radar h2,\s*#launchpad-league h2,\s*#rug-board h2,\s*#token-detail h2,\s*#daily-recap h2\s*{[^}]*text-align:\s*center[^}]*border-left:\s*none/s.test(css));
check("Token Detail placeholder sentence is gone, section is hidden until a token is selected",
  !indexHtml.includes("Select a token from any board to see its detail here.") &&
  indexHtml.includes('<section id="token-detail" hidden>'));
check("Token Detail is a centred profile card, no chart: no chart column, no chart SVG, no Latest close text, no price table",
  indexHtml.includes('class="detail-card"') &&
  !indexHtml.includes('class="detail-chart-col"') &&
  !indexHtml.includes('id="detail-chart"') &&
  !indexHtml.includes("Latest close") &&
  !indexHtml.includes("detail-layout") &&
  !indexHtml.includes('id="detail-body"') &&
  indexHtml.includes('class="detail-stats"') &&
  indexHtml.includes('id="detail-stat-price"') &&
  indexHtml.includes('id="detail-fdv"') &&
  indexHtml.includes('id="detail-liquidity"') &&
  !indexHtml.includes('id="detail-security"') &&
  !indexHtml.includes('class="detail-badges"') &&
  !indexHtml.includes('class="detail-chip"') &&
  !indexHtml.includes('class="detail-security"') &&
  indexHtml.includes('class="detail-ca-row"') &&
  /\.detail-card\s*{[^}]*max-width:\s*40rem[^}]*margin-inline:\s*auto/s.test(css) &&
  /\.detail-card #detail-token \.token-img\s*{[^}]*width:\s*48px/s.test(css) &&
  /\.detail-stat-value-price\s*{[^}]*font-size:\s*1\.3rem/s.test(css) &&
  /#token-detail\s*{[^}]*scroll-margin-top/s.test(css));
check("Token Detail app.js fills stat tiles, not chips or security",
  appJsTop.includes('detail-stat-price') && appJsTop.includes('detail-fdv') &&
  appJsTop.includes('detail-liquidity') && !appJsTop.includes('detail-security') &&
  !appJsTop.includes('detail-narrative') && !appJsTop.includes('detail-age') &&
  !appJsTop.includes("detail-body"));
check("No chart code anywhere: no priceChart, no candle data, no chart caption in JS/HTML/CSS",
  !renderJs.includes("priceChart") && !appJsTop.includes("priceChart") &&
  !renderJs.toLowerCase().includes("ohlcv") && !appJsTop.toLowerCase().includes("ohlcv") &&
  !indexHtml.includes("chart-caption") && !css.includes("price-chart-svg"));
check("CSS: .section-note is small and centered",
  /\.section-note\s*{[^}]*font-size:\s*0\.8rem[^}]*text-align:\s*center/s.test(css));
check("CSS: Bonding pagination at the bottom is smaller",
  /#bonding-radar \.pagination-controls\s*{[^}]*font-size:\s*0\.8rem/s.test(css) &&
  /#bonding-radar \.pagination-controls button,\s*#bonding-radar \.pagination-controls select\s*{[^}]*min-height:\s*1\.9rem/s.test(css));
check("CSS: Daily Recap is a centered card, each line a flex row with label and value",
  /#daily-recap ul\s*{[^}]*list-style:\s*none[^}]*display:\s*grid[^}]*margin-inline:\s*auto/s.test(css) &&
  /#daily-recap li\s*{[^}]*display:\s*flex[^}]*justify-content:\s*space-between/s.test(css) &&
  /\.recap-label\s*{[^}]*font-weight:\s*650/s.test(css) &&
  /\.recap-value\s*{[^}]*font-weight:\s*650/s.test(css));
// Recap render in app.js splits each line at the first ": " into
// its label and value spans, so the text stays identical for Copy.
const appJs = fs.readFileSync(path.join(__dirname, "..", "js/app.js"), "utf8");
check("app.js splits recap lines into .recap-label / .recap-value at the first colon",
  appJs.includes('li.querySelector(".recap-label")') && appJs.includes('li.querySelector(".recap-value")') &&
  appJs.includes('indexOf(": ")'));

check("Rug Board copy has no Suspected or not enough history wording",
  !indexHtml.includes("Suspected") && !indexHtml.includes("not enough history"));

console.log(`Column order test: ${failures} failures.`);
if (failures) process.exit(1);
