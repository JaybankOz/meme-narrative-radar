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
// Falling candles must really fall: close below open, so the
// candle body is red, not a flat open == close candle.
const falling = Array.from({ length: 5 }, (_, i) => [base + i * day, 0.05 - i * 0.001, 0.06, 0.04, 0.049 - i * 0.001, 1000]);
// Mixed: one up candle, one down candle, from real OHLCV rows.
const mixed = [
  [base, 0.01, 0.012, 0.009, 0.011, 100],
  [base + day, 0.011, 0.012, 0.008, 0.009, 100],
];

const svg = render.priceChart(rising);
check("priceChart returns an svg", svg.startsWith("<svg") && svg.includes("</svg>"));
check("priceChart is a candlestick chart, not a line chart: no polyline", !svg.includes("<polyline"));
check("priceChart draws one candle body per candle", (svg.match(/class="candle"/g) ?? []).length === 5);
check("priceChart draws a wick line per candle", (svg.match(/<line /g) ?? []).length >= 5);
check("priceChart rising candles are green", svg.includes('fill="#176b3a"'));
check("priceChart shows latest close", svg.includes("Latest close"));
check("priceChart shows 5 daily candles", svg.includes("5 daily candles"));
check("priceChart falling candles are red", render.priceChart(falling).includes('fill="#a52b2b"'));
const mixedSvg = render.priceChart(mixed);
check("priceChart mixed chart has both a green and a red candle", mixedSvg.includes('fill="#176b3a"') && mixedSvg.includes('fill="#a52b2b"') && (mixedSvg.match(/class="candle"/g) ?? []).length === 2);
check("priceChart with 1 candle returns empty, no fake candle", render.priceChart([rising[0]]) === "");
check("priceChart with no data returns empty", render.priceChart([]) === "" && render.priceChart(null) === "");
check("priceChart ignores rows with a bad close", render.priceChart([rising[0], [base + day, 0.01, 0.02, 0.009, "nope", 100], rising[2]]) !== "");
check("priceChart accepts millisecond timestamps", render.priceChart(rising.map((r) => [r[0] * 1000, ...r.slice(1)])) !== "");

// Minute OHLCV: a token launched minutes ago has only 1 daily
// candle but many 5-minute candles, and that must draw a chart.
// 20 five-minute rows, 5 minutes apart, rising closes.
const minBase = 1_796_770_000;
const minute20 = Array.from({ length: 20 }, (_, i) => [minBase + i * 300, 0.01 + i * 0.0005, 0.02, 0.009, 0.01 + i * 0.0005, 100]);
const minuteSvg = render.priceChart(minute20, "5-minute candles");
check("priceChart draws 20 five-minute candles", minuteSvg.startsWith("<svg") && minuteSvg.includes("20 5-minute candles"));
check("priceChart with 1 daily candle is empty but 20 five-minute candles draw", render.priceChart([rising[0]], "daily candles") === "" && minuteSvg !== "");
check("priceChart minute labels show the time as well as the date", /[AP]M/.test(minuteSvg));
const minute1 = Array.from({ length: 3 }, (_, i) => [minBase + i * 60, 0.01 + i * 0.0005, 0.02, 0.009, 0.01 + i * 0.0005, 50]);
check("priceChart draws 3 one-minute candles for a 3-minute-old token", render.priceChart(minute1, "1-minute candles").includes("3 1-minute candles"));

// enrichTokenWithOhlcv must never throw and must return the original
// token when it cannot do a live lookup. A short / non-address token
// skips the lookup entirely, so this runs with no network.
const { getPoolOhlcvWithFallback } = require("./coingecko");
(async () => {
  const token = { token: "DOGT", tokenAddress: "short", price: 0.001, narrative: "Dog", launchpad_label: "Pump.fun" };
  const out = await enrichTokenWithOhlcv(token);
  check("enrich returns the same token when the address is not a real address", out === token);
  const nullOut = await enrichTokenWithOhlcv(null);
  check("enrich returns null for a null token", nullOut === null);

  // Fallback chain, with a stub fetcher (no network): the real
  // CoinGecko minute endpoint supports aggregate 1, 5 and 15.
  const oneCandle = [minute20[0]];
  // 5-minute gives 1 candle (token under 5 minutes old), 1-minute
  // gives 20: the chart must come from the 1-minute step.
  const young = await getPoolOhlcvWithFallback("pool", async (_addr, { timeframe, aggregate }) => {
    if (timeframe === "minute" && aggregate === 5) return oneCandle;
    if (timeframe === "minute" && aggregate === 1) return minute20;
    return [];
  });
  check("fallback uses 1-minute candles when 5-minute has only 1 candle", young.label === "1-minute candles" && young.ohlcv.length === 20 && young.caption === "1-minute chart, last 2 hours");
  // 5-minute gives 20: the first step wins, no further calls needed.
  const calls = [];
  const fiveMin = await getPoolOhlcvWithFallback("pool", async (_addr, opts) => { calls.push(opts.timeframe); return minute20; });
  check("fallback uses 5-minute candles when they exist", fiveMin.label === "5-minute candles" && fiveMin.ohlcv.length === 20 && calls.length === 1);
  // A failed 5-minute step falls through to 1-minute.
  const afterFail = await getPoolOhlcvWithFallback("pool", async (_addr, { timeframe, aggregate }) => {
    if (timeframe === "minute" && aggregate === 5) throw new Error("401");
    if (timeframe === "minute" && aggregate === 1) return minute20;
    return [];
  });
  check("fallback survives a failed 5-minute step", afterFail.label === "1-minute candles" && afterFail.ohlcv.length === 20);
  // Every step returns <2 closes: no chart, never a fake one.
  const none = await getPoolOhlcvWithFallback("pool", async () => oneCandle);
  check("fallback returns empty when every timeframe has under 2 closes", none.ohlcv.length === 0 && none.label === "");
  console.log(`Price chart test: ${failures} failures.`);
  if (failures) process.exit(1);
})();
