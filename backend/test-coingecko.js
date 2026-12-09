// backend/test-coingecko.js - Stage 5 test script. Run: node backend/test-coingecko.js
// Tests each CoinGecko endpoint alone, in Stage 5 order, with pauses
// between calls so unauthenticated requests do not trip the rate limit.
// Prints real data, never the API key.
const { getTrendingPools, getToken, getPoolOhlcv, getTokenInfo, CoinGeckoError } = require("./coingecko");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const run = async () => {
  // 1. Trending pools.
  const trending = await getTrendingPools(1);
  console.log(`1. trending pools: ${trending.length} pools`);
  console.log(`   first: ${trending[0]?.tokenName} (${trending[0]?.tokenSymbol}) dex=${trending[0]?.dexId} fdv=${trending[0]?.fdvUsd} change24h=${trending[0]?.change24h}`);
  await sleep(8_000);

  // Known token: first trending pool's base token.
  const tokenAddress = trending[0]?.tokenAddress;
  const poolAddress = trending[0]?.poolAddress;
  if (!tokenAddress) throw new Error("no token in trending pools to test with");

  // 2. Token info.
  const token = await getToken(tokenAddress);
  console.log(`2. token: ${token.name} (${token.symbol}) price=${token.priceUsd} fdv=${token.fdvUsd} topPools=${token.topPools.length}`);
  await sleep(8_000);

  // 3. OHLCV for that token's pool.
  const ohlcv = await getPoolOhlcv(poolAddress, { timeframe: "day", aggregate: 1, limit: 5 });
  console.log(`3. ohlcv: ${ohlcv.length} candles, first=${JSON.stringify(ohlcv[0])}`);
  await sleep(8_000);

  // 4. Token info / security (same endpoint, by design).
  const info = await getTokenInfo(tokenAddress);
  console.log(`4. token info: ${info.name} securityFlags=${JSON.stringify(info.securityFlags)}`);
  await sleep(8_000);

  // Handled error: bad token address.
  try {
    await getToken("11111111111111111111111111111111");
    console.log("bad token: UNEXPECTED success");
  } catch (err) {
    console.log(`bad token: handled error, status=${err instanceof CoinGeckoError ? err.status : "?"} message=${err.message.slice(0, 120)}`);
  }
  console.log("Stage 5 test done.");
};

run().catch((err) => {
  console.error(`Stage 5 test failed: ${err.message}`);
  process.exit(1);
});
