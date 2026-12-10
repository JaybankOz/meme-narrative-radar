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
  bondCappedHtml.includes("bonding-progress"));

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
check("Last updated, LIVE note and data-status are gone entirely",
  !indexHtml.includes('id="last-updated"') && !indexHtml.includes('id="live-note"') && !indexHtml.includes('id="data-status"') &&
  !indexHtml.includes("Last updated") && !indexHtml.includes("refreshes about every 60 seconds") &&
  !appJsTop.includes("updateLastUpdated") && !css.includes(".live-dot"));
check("Narrative heading is Top Narratives, not Narrative Board",
  indexHtml.includes("<h2>Top Narratives</h2>") && !indexHtml.includes("Narrative Board"));
// Captions moved above the table (2026-12-10 review fix): a section
// description belongs above its table, not underneath it.
check("Narrative note is short, centered, and above the table",
  sectionHtml("narrative-board").split("<table>")[0].includes('<p class="section-note">The hottest meme tokens on Solana</p>') &&
  !afterTable("narrative-board").includes("The hottest meme tokens on Solana"));
check("Narrative Other note is under the table, honest about keyword tagging",
  afterTable("narrative-board").includes("Narratives are tagged by keyword") &&
  afterTable("narrative-board").includes("most tokens read Other"));
check("Bonding note is shortened and above the table",
  sectionHtml("bonding-radar").split("<table>")[0].includes('<p class="section-note">Memecoins still on the bonding curve are going up fast</p>'));
check("Bonding header label is Progress, not the wrapping Bonding progress",
  indexHtml.includes('aria-label="Sort by Bonding progress">Progress <span') &&
  !indexHtml.includes(">Bonding progress <span"));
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
check("Daily Recap is scrapped entirely: no section, no list, no copy button",
  !indexHtml.includes('id="daily-recap"') &&
  !indexHtml.includes('id="recap-list"') &&
  !indexHtml.includes('id="copy-recap"') &&
  !indexHtml.includes("Daily Recap") &&
  !indexHtml.includes("recap-label") &&
  !indexHtml.includes("recap-value") &&
  !css.includes("#daily-recap") &&
  !css.includes(".recap-label") &&
  !css.includes(".recap-value") &&
  !css.includes("#copy-recap"));
check("CSS: the five section headings are centered with no left bar",
  /#narrative-board h2,\s*#bonding-radar h2,\s*#launchpad-league h2,\s*#rug-board h2,\s*#token-detail h2\s*{[^}]*text-align:\s*center[^}]*border-left:\s*none/s.test(css));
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
  indexHtml.includes('id="detail-close"') &&
  indexHtml.includes('id="detail-back"') &&
  indexHtml.includes('class="detail-extra"') &&
  indexHtml.includes('id="detail-change"') &&
  indexHtml.includes('id="detail-age"') &&
  indexHtml.includes('id="detail-narrative"') &&
  indexHtml.includes('id="detail-launchpad"') &&
  indexHtml.includes('id="detail-volume"') &&
  /\.detail-card\s*{[^}]*max-width:\s*40rem[^}]*margin-inline:\s*auto/s.test(css) &&
  /\.detail-card #detail-token \.token-img\s*{[^}]*width:\s*48px/s.test(css) &&
  /\.detail-stat-value-price\s*{[^}]*font-size:\s*1\.3rem/s.test(css) &&
  /#token-detail\s*{[^}]*scroll-margin-top/s.test(css));
// Token Detail extra rows are plain text (detail-narrative /
// detail-age as <dd> rows in .detail-extra), not pills: the pill
// check is that no detail-chip / detail-security exists, not that
// the narrative / age ids never appear.
check("Token Detail app.js fills stat tiles and plain extra rows, not chips or security",
  appJsTop.includes('detail-stat-price') && appJsTop.includes('detail-fdv') &&
  appJsTop.includes('detail-liquidity') && !appJsTop.includes('detail-security') &&
  !appJsTop.includes('detail-chip') &&
  appJsTop.includes('detail-narrative') && appJsTop.includes('detail-age') &&
  appJsTop.includes('detail-change') && appJsTop.includes('detail-volume') &&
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
check("Rug Board copy has no Suspected or not enough history wording",
  !indexHtml.includes("Suspected") && !indexHtml.includes("not enough history"));

console.log(`Column order test: ${failures} failures.`);
if (failures) process.exit(1);

// ---- 2026-12-10 live review fixes ----
// 2. Numeric columns right-aligned; sort arrows larger with a
// distinct active state; row hover visible outside the media query.
check("CSS: numeric columns are right-aligned",
  /th\.num,\s*td\.num\s*{[^}]*text-align:\s*right/s.test(css));
check("CSS: sort arrows are larger (1rem) with a cyan active state",
  /\.sort-arrow\s*{[^}]*font-size:\s*1rem/s.test(css) &&
  /\.sort-btn\[data-sort-dir\]\s*{[^}]*color:\s*var\(--cyan-400\)/s.test(css));
check("CSS: row hover is visible outside the hover media query",
  /tbody tr:hover\s*{[^}]*background:\s*var\(--hover-bg\)/s.test(css) &&
  /--hover-bg:\s*#bfdbfe/s.test(css));
check("CSS: selected token row is highlighted",
  /tbody tr\.selected-row\s*{[^}]*background:\s*var\(--hover-bg\)/s.test(css));
// 1. Token names never break mid-word; Bonding Token column wider.
check("CSS: token buttons do not break mid-word",
  /\.token-btn\s*{[^}]*white-space:\s*nowrap[^}]*word-break:\s*normal/s.test(css));
check("CSS: Bonding Token column is wider (17%)",
  /#bonding-radar th:nth-child\(1\)[^}]*width:\s*17%/s.test(css));
// 4. Rug Board: 0 / positive liquidity down is neutral "0.0%",
// never "+0.0%" in red; $0 liquidity pulled / value destroyed is "—".
const rugZero = [{
  token: "RUGDOG", tokenName: "Rug Dog", tokenAddress: "RugMintAddress1111111111111111111111111", poolAddress: "addr3",
  imageUrl: "", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.000001, fdv: 1_000, liquidity: 1_000,
  down_1h: -40, down_6h: -80, down_24h: -96, value_destroyed: 0, liquidity_pulled: 0, liquidity_down: 0,
  risk: "High risk", isNew: true, history: "new, not enough history", narrative: "Dog",
}];
const rugZeroHtml = render.rugs({ rugs: rugZero }, "24h", "all", { key: "down", dir: "asc" });
check("Rug liquidity down 0 shows neutral 0.0%, never +0.0% in red",
  rugZeroHtml.includes('<td class="num neutral">0.0%</td>') && !rugZeroHtml.includes("+0.0%"));
check("Rug $0 liquidity pulled and $0 value destroyed show —, not $0.00",
  (rugZeroHtml.match(/>—</g) ?? []).length >= 2 && !rugZeroHtml.includes("$0.00"));
// 4. Missing liquidity is "—", a real 0 stays $0.00.
const narrMissingLiq = render.narratives({ narratives_tokens: [
  { token: "NOLIQ", tokenName: "No Liq", tokenAddress: "NoLiqMintAddress11111111111111111111111", poolAddress: "addrN", imageUrl: "", narrative: "Dog", change1h: 50, price: 0.001, fdv: 10_000, liquidity: 0, liquidityKnown: false, age: "5m" },
  { token: "ZEROLIQ", tokenName: "Zero Liq", tokenAddress: "ZeroLiqMint11111111111111111111111111", poolAddress: "addrZ", imageUrl: "", narrative: "Dog", change1h: 40, price: 0.001, fdv: 10_000, liquidity: 0, liquidityKnown: true, age: "5m" },
] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Missing liquidity renders —, real $0 liquidity renders $0.00",
  narrMissingLiq.includes(">—<") && narrMissingLiq.includes("$0.00"));
// 5. Capped +10,000% shows ">10,000%", never exactly +10000.0%.
const bondCapped = render.bonding({ bonding: [{ ...bondRow, token: "TIT", tokenAddress: "TitMintAddress1111111111111111111111111", change_1h: 10_000, unreliable1h: true }] }, "24h", "all", { key: "change_1h", dir: "desc" }, { page: 1, pageSize: 10 });
check("Bonding capped 1h change shows >10,000%, never +10000.0%",
  bondCapped.includes(">10,000%") && !bondCapped.includes("+10000.0%"));
// 6. Duplicate symbols get a short-CA suffix, different addresses stay separate.
const dupHtml = render.narratives({ narratives_tokens: [
  { token: "THREE", tokenName: "Three A", tokenAddress: "8miexXdAAzdxeeDRfk8otH4pX6MPoEtm5iBWcgF5bonk", poolAddress: "addrA", imageUrl: "", narrative: "Other", change1h: 90, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
  { token: "THREE", tokenName: "Three B", tokenAddress: "AbCdEfGhIjKlMnOpQrStUvWxYz1234567890abcd", poolAddress: "addrB", imageUrl: "", narrative: "Other", change1h: 80, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Duplicate THREE tokens get short-CA suffixes and stay separate rows",
  dupHtml.includes("THREE · 8mie") && dupHtml.includes("THREE · AbCd") &&
  dupHtml.includes("8miexXdAAzdxeeDRfk8otH4pX6MPoEtm5iBWcgF5bonk") && dupHtml.includes("AbCdEfGhIjKlMnOpQrStUvWxYz1234567890abcd"));
// 7. "Other" narrative is muted.
const otherHtml = render.narratives({ narratives_tokens: [
  { token: "MISC", tokenName: "Misc", tokenAddress: "MiscMintAddress1111111111111111111111111", poolAddress: "addrM", imageUrl: "", narrative: "Other", change1h: 50, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
] }, "24h", { key: "change1h", dir: "desc" }, "all");
check("Other narrative cell is muted, Dog narrative cell is not",
  otherHtml.includes('<td class="narrative-other">Other</td>') &&
  !narrHtml.includes('class="narrative-other"'));
// 8. Launchpad summary + biggest-loser summary box exist in HTML.
check("Launchpad League has a summary line above the table and a summary-box loser line",
  sectionHtml("launchpad-league").split("<table>")[0].includes('id="launchpad-summary"') &&
  sectionHtml("launchpad-league").includes('class="summary-box"'));
check("app.js has no Daily Recap code: no updateRecap, no recap-list, no copy-recap",
  !appJsTop.includes("updateRecap") && !appJsTop.includes("recap-list") &&
  !appJsTop.includes("copy-recap") && !appJsTop.includes("recap-win") &&
  !appJsTop.includes("recap-loss"));
// Last updated / LIVE note were scrapped 2026-12-10: no Last updated
// line, no LIVE note, no en-GB date formatting for it.
check("Last updated and LIVE note are gone, no date formatting for them",
  !appJsTop.includes('toLocaleDateString("en-GB"') &&
  !indexHtml.includes("refreshes about every 60 seconds") &&
  !indexHtml.includes("updates every 60 seconds"));
// Format helpers: signed dollars keep the $ sign, missing is —.
const fmt = global.window.MNR.format;
check("fmtSignedUsd keeps the $ sign: -$9,420",
  fmt.fmtSignedUsd(-9_420) === "-$9,420" && fmt.fmtSignedUsd(335_470_000) === "+$335.47M");
check("fmtUsd missing is —, real 0 stays $0.00",
  fmt.fmtUsd(null) === "—" && fmt.fmtUsd(undefined) === "—" && fmt.fmtUsd(0) === "$0.00");
check("fmtCappedPct shows >10,000% when unreliable, real value otherwise",
  fmt.fmtCappedPct(10_000, true) === ">10,000%" && fmt.fmtCappedPct(282.4, false) === "+282.4%");

// ---- 2026-12-10 fix round 2: biggest loser, Vol header, league counts, page-wide dup suffixes ----
// 1. Biggest loser line: renderAll must fill #biggest-loser-line from
// data.biggestLoser on every render (the HTML placeholder alone never
// changes), with a $ sign via fmtSignedUsd, a top losing token only
// when strictly negative in 1h, and "none yet" only as the fallback.
check("app.js renderAll fills biggest-loser line from data.biggestLoser with $ sign",
  appJsTop.includes('$("#biggest-loser-line")') && appJsTop.includes("data.biggestLoser") &&
  appJsTop.includes("fdv_change_24h < 0") && appJsTop.includes("fmtSignedUsd(bl.fdv_change_24h)"));
check("app.js biggest loser shows a top losing token only when strictly negative in 1h",
  appJsTop.includes("top_losers") && appJsTop.includes("loser.change1h < 0") &&
  appJsTop.includes('bl.top_loser !== "—"'));
check("app.js biggest loser fallback is none yet when no launchpad lost dollars",
  appJsTop.includes('"Biggest loser launchpad in dollars today: none yet."'));
check("Biggest loser formats as LetsBonk, -$9,420 with $ sign (fmtSignedUsd)",
  fmt.fmtSignedUsd(-9_419.84) === "-$9,420");
// 2. Bonding Volume header is "Vol 24h" on one line, never wrapping.
check("Bonding Volume header is Vol 24h, not Volume 24h",
  indexHtml.includes('aria-label="Sort by Volume 24h">Vol 24h <span') &&
  !indexHtml.includes(">Volume 24h <span"));
check("CSS: Bonding sort buttons never wrap",
  /#bonding-radar \.sort-btn\s*{[^}]*white-space:\s*nowrap/s.test(css));
// 3. League counts are labelled as tokens in this snapshot, with the
// honest cap note; Bonding pagination says bonding tokens.
check("League summary is labelled tokens in this snapshot",
  appJsTop.includes("League summary (tokens in this snapshot)"));
check("League counts footnote is honest about the 4-page cap and the Bonding difference",
  indexHtml.includes("distinct tokens in this snapshot") &&
  indexHtml.includes("capped at 4 pages") &&
  indexHtml.includes("not total market launches") &&
  indexHtml.includes("Bonding Radar counts only tokens under $100,000 FDV"));
check("Bonding pagination label says bonding tokens",
  appJsTop.includes("bonding tokens"));
// 4. Duplicate suffixes are page-wide, not per-table: MOOTS once in
// Top Narratives and once (different address, different case) in
// Bonding Radar must get a suffix in BOTH tables, and a symbol seen
// only once on the page gets none.
const pageWideData = {
  narratives_tokens: [
    { token: "MOOTS", tokenName: "Moots A", tokenAddress: "Aaaa11111111111111111111111111111111", poolAddress: "addrPA", imageUrl: "", narrative: "Other", change1h: 90, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
    { token: "SOLO", tokenName: "Solo", tokenAddress: "Solo11111111111111111111111111111111", poolAddress: "addrPS", imageUrl: "", narrative: "Dog", change1h: 50, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
  ],
  launchpad_tokens: [
    { token: "MOOTS", tokenName: "Moots A", tokenAddress: "Aaaa11111111111111111111111111111111", poolAddress: "addrPA", imageUrl: "", narrative: "Other", launchpad: "pump-fun", launchpad_label: "Pump.fun", change1h: 90, price: 0.001, fdv: 10_000, liquidity: 1_000, age: "5m" },
  ],
  bonding: [
    { token: "moots", tokenName: "moots B", tokenAddress: "Bbbb22222222222222222222222222222222", poolAddress: "addrPB", imageUrl: "", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.001, fdv: 10_000, liquidity: 1_000, change_1h: 80, change_6h: 80, change_24h: 80, volume_24h: 1_000, bonding_progress: 10, age: "5m" },
  ],
  rugs: [],
};
const pageWideSuffixes = render.dupSuffixesForAll(pageWideData, "all");
check("Page-wide dup suffixes: MOOTS has two distinct addresses, so both get a suffix",
  pageWideSuffixes.get("Aaaa11111111111111111111111111111111") === " · Aaaa" &&
  pageWideSuffixes.get("Bbbb22222222222222222222222222222222") === " · Bbbb");
check("Page-wide dup suffixes: SOLO has one address on the page, so no suffix",
  !pageWideSuffixes.has("Solo11111111111111111111111111111111"));
const pageWideNarr = render.narratives(pageWideData, "24h", { key: "change1h", dir: "desc" }, "all", pageWideSuffixes);
check("Page-wide dup suffix shows in Top Narratives even though MOOTS appears once there",
  pageWideNarr.includes("MOOTS · Aaaa") && !pageWideNarr.includes("SOLO ·"));
const pageWideBond = render.bonding(pageWideData, "24h", "all", { key: "change_1h", dir: "desc" }, { page: 1, pageSize: 10 }, pageWideSuffixes);
check("Page-wide dup suffix shows in Bonding Radar for the other MOOTS mint",
  pageWideBond.includes("moots · Bbbb"));
const pageWideLp = render.launchpads(pageWideData, "24h", { key: "change1h", dir: "desc" }, "all", pageWideSuffixes);
check("Page-wide dup suffix shows in Launchpad League for the same MOOTS mint",
  pageWideLp.includes("MOOTS · Aaaa"));
check("Suffix explanation footnote is on the page under the first table",
  indexHtml.includes("first 4 characters of the token contract address") &&
  indexHtml.includes("to tell same-name tokens apart"));
console.log(`Column order test (round 2): ${failures} failures.`);
if (failures) process.exit(1);
