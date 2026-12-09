// backend/test-price-chart.js - Token Detail price chart.
// Test data only: hand-built OHLCV rows, never served to users.
// Run: node backend/test-price-chart.js
const fs = require("node:fs");
const path = require("node:path");
const { enrichTokenWithOhlcv } = require("./snapshot");

// Load the browser render/format files in a stubbed window, so the
// chart is tested as real code, not a copy.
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

// OHLCV rows: [timestamp (seconds), open, high, low, close, volume]
const day = 86_400;
const base = 1_765_000_000;
const rising = Array.from({ length: 5 }, (_, i) => [base + i * day, 0.01 + i * 0.001, 0.02, 0.009, 0.01 + i * 0.001, 1000]);
const falling = Array.from({ length: 5 }, (_, i) => [base + i * day, 0.05 - i * 0.001, 0.06, 0.04, 0.05 - i * 0.001, 1000]);

const svg = render.priceChart(rising);
check("priceChart returns an svg", svg.startsWith("<svg") && svg.includes("</svg>"));
check("priceChart has a polyline with 5 points", (svg.match(/[\d.]+,[\d.]+/g) ?? []).length >= 5);
check("priceChart rising line is green", svg.includes('stroke="#176b3a"'));
check("priceChart shows latest close", svg.includes("Latest close"));
check("priceChart shows 5 daily candles", svg.includes("5 daily candles"));
check("priceChart falling line is red", render.priceChart(falling).includes('stroke="#a52b2b"'));
check("priceChart with 1 candle returns empty, no fake line", render.priceChart([rising[0]]) === "");
check("priceChart with no data returns empty", render.priceChart([]) === "" && render.priceChart(null) === "");
check("priceChart ignores rows with a bad close", render.priceChart([rising[0], [base + day, 0.01, 0.02, 0.009, "nope", 100], rising[2]]) !== "");
check("priceChart accepts millisecond timestamps", render.priceChart(rising.map((r) => [r[0] * 1000, ...r.slice(1)])) !== "");

// enrichTokenWithOhlcv must never throw and must return the original
// token when it cannot do a live lookup. A short / non-address token
// skips the lookup entirely, so this runs with no network.
(async () => {
  const token = { token: "DOGT", tokenAddress: "short", price: 0.001, narrative: "Dog", launchpad_label: "Pump.fun" };
  const out = await enrichTokenWithOhlcv(token);
  check("enrich returns the same token when the address is not a real address", out === token);
  const nullOut = await enrichTokenWithOhlcv(null);
  check("enrich returns null for a null token", nullOut === null);
  console.log(`Price chart test: ${failures} failures.`);
  if (failures) process.exit(1);
})();
