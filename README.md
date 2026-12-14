# Meme Narrative Radar

Meme Narrative Radar shows which Solana meme narratives are hot today, which launchpads are printing and which are bleeding, which bonding tokens are moving fastest, and which memes just rugged and by how much.

Built for the Long Tail: a CoinGecko API Hackathon on Solana, Analytics, Data and Media track.

## Live demo

https://meme-narrative-radar-inky.vercel.app

You can also deploy this repo on Vercel, or run it locally with `npm start` and open http://127.0.0.1:3000

## What it does

- Top Narratives: the hottest meme tokens on Solana, as a flat list with one token per row, top 20 gainers ranked by 1h change, with narrative (Dog, Cat, AI, Frog, Other and more) as a column beside each token. Top losers were scrapped: only gaining tokens are shown here.
- Bonding Radar: memecoins still on the bonding curve, ranked by how fast they are moving, 9 columns (Token, Launchpad, Price, FDV, Liquidity, 1h change, Vol 24h, Progress, Age), 10 per page by default, with 20 and 50 as options. Score uses price change, volume growth and bonding progress. No holder data is used.
- Launchpad League: a flat top-20 gainer token list for Pump.fun, Launchlab and LetsBonk, with launchpad as a column beside each token, plus a league summary of tokens in the snapshot and the Biggest loser line below. Values use FDV, labelled FDV, because market cap is null on checked Launchlab pools.
- Biggest Loser Launchpad: the launchpad with the biggest dollar loss today, in FDV dollars, with its top losing token when that token is strictly negative in 1h.
- Rug Board: tokens down 90 percent or more on 1h, 6h or 24h, shown as High risk only and ranked by value destroyed. Dead tokens are moved here instead of polluting the gainers. Peaks come from our own snapshot history since first seen.
- Token Detail: click any token to see its profile card, with price, FDV and liquidity as stat tiles, plus 1h change, age, narrative, launchpad and volume 24h as plain text rows, the full contract address with a Copy CA button, and Solscan, GeckoTerminal pool and CoinGecko links. No chart.
- Every table header is clickable to sort. Top gainers are ranked by 1h change, so the boards show what is hot now, not what peaked earlier today.

## How CoinGecko API is used

CoinGecko API data is core to this app. All market data shown comes from CoinGecko, attributed wherever it is shown.

Endpoints actually used (backend/coingecko.js is the only file that calls CoinGecko):

- `GET /onchain/networks/solana/trending_pools?include=base_token,quote_token,dex` — trending pools, pages 1 to 4, the main snapshot source.
- `GET /onchain/networks/solana/dexes/{pump-fun,raydium-launchlab,letsbonk-fun}/pools?include=base_token,dex` — pools per launchpad, pages 1 to 4 each.
- `GET /onchain/networks/solana/new_pools?include=base_token,dex` — newest pools, pages 1 to 3. Needs a key, skipped without one.
- `GET /onchain/networks/solana/tokens/{address}?include=top_pools` — token info for Token Detail. No holder data is returned by this endpoint, and no holder call is built. No candle / OHLCV endpoint is used: the Token Detail chart was scrapped, so no chart data is fetched.

Base URL is https://api.coingecko.com/api/v3/onchain with header x-cg-demo-api-key for a demo / Analyst key, or https://pro-api.coingecko.com/api/v3/onchain with header x-cg-pro-api-key when COINGECKO_API_TIER=pro. The key is read only from the COINGECKO_API_KEY environment variable, never logged, and never sent to the browser.

How the numbers are made: pools are deduplicated by token address, keeping the highest-liquidity pool per token, and tokens are tagged by narrative from token name and symbol, because CoinGecko onchain pools carry no categories, so most tokens read Other. Top Narratives and Launchpad League show only gainers with a 1h change above 0 percent, excluding dead tokens down 90 percent or more and unreliable moves above 10,000 percent. Bonding score is change1h + 0.5 * change6h + 0.2 * volume growth (capped at 100) + 0.1 * bonding progress, where bonding progress is an estimate, min(99, fdv / 100000 * 100), and a pool counts as bonding while fdv is under $100,000. Rug value destroyed is the highest of peak FDV and FDV 1h, 6h and 24h ago, minus current FDV, and liquidity pulled is peak liquidity minus current liquidity. Peaks come from our own snapshot store (timestamp, fdv_usd, reserve_in_usd, kept 24h), because CoinGecko returns current values only. Token counts are distinct tokens in the snapshot, from the first 4 pages per launchpad plus trending and new pools, not total market launches, so a count of 80 for a launchpad means at least 80.

The backend serves a live snapshot from `/api/snapshot`, cached for 60 seconds. There is no hard-coded fallback data anywhere in the app. When live data fails, `/api/snapshot` returns an empty snapshot (source "error", empty boards, the three launchpads listed with 0 tokens) with a clear error note, and the page shows empty states, never invented tokens. Without a CoinGecko key, the onchain endpoints return 401 from this environment, so the app shows that empty error state.

**CoinGecko key expiry:** the Pro key in use was given by CoinGecko for this build and, as told by Jay, is active for about one month from 9 Dec 2026. After it expires, the app will show a live-data-unavailable error and empty boards until a new key is added as `COINGECKO_API_KEY` (with `COINGECKO_API_TIER=pro` for a Pro key) in Vercel, followed by a redeploy.

## Real-time

This is REST polling, not a WebSocket stream. The page re-fetches `/api/snapshot` every 60 seconds and the backend cache expires after 60 seconds (`CACHE_TTL_SECONDS=60`), so a refresh after 60 seconds gets fresh CoinGecko data. Cells whose price or change moved on a refresh flash green (up) or red (down) for about 1.5 seconds.

CoinGecko Pro data updates about every 45 seconds, so 60 seconds is that frequency rounded up. Polling faster would not give new data. A full snapshot build is 19 CoinGecko calls (trending pages 1-4, dex pages 1-4 for each of the three launchpads, new pools pages 1-3); at one build per minute that is 19 calls/min, well inside the Pro limit of 500 calls/min.

True 1-second streaming would need CoinGecko WebSocket (OnchainSimpleTokenPrice, Analyst and above, 0.1 credit per message). That cannot safely run in the browser, because the API key would leak, and it cannot run as a persistent connection on Vercel serverless. It would need a separate persistent server relay, which is out of scope for this Vercel deployment.

## How to run

```bash
npm start
```

Then open http://127.0.0.1:3000

Copy `.env.example` to `.env` and add your CoinGecko API key. Never commit `.env`.

## API

- `GET /api/health` returns `{ ok: true, stage: 8, coingecko: true/false }`
- `GET /api/snapshot` returns the live snapshot, cached for 60 seconds, or an empty error snapshot with an error note when live data fails
- `GET /api/token/:address` returns one token from the snapshot, or a live CoinGecko lookup for a real Solana address, or 404

The same routes are available as Vercel serverless functions under `api/`.

## Stack

Vanilla HTML, CSS and JavaScript, with a small Node backend. No React, Next.js or Tailwind in v1.

## Scope

Solana only. Pump.fun, Launchlab and LetsBonk are the tracked launchpads, with tokens from other Solana dexes kept in the All views. Meteora DBC and Boop.fun are out of scope.

## Attribution

Data: CoinGecko API. Data shown on this page is attributed to CoinGecko.

Meme Narrative Radar is an analytics tool. It is not financial advice and it does not tell you to buy or sell.
