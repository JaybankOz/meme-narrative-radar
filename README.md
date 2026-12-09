# Meme Narrative Radar

Meme Narrative Radar shows which Solana meme narratives are hot today, which launchpads are printing and which are bleeding, which bonding tokens are moving fastest, and which memes just rugged and by how much.

Built for the Long Tail: a CoinGecko API Hackathon on Solana, Analytics, Data and Media track.

## Live demo

Deploy this repo on Vercel, or run it locally with `npm start` and open http://127.0.0.1:3000

## What it does

- Narrative Board: narratives like Dog, Cat and AI, with volume weighted change, dollar move in FDV, token count, and top gainers (1h) only. Top losers were scrapped: only gaining tokens are shown here.
- Bonding Radar: memecoins still on the bonding curve, ranked by speed. Score uses price change, volume growth and bonding progress. No holder data is used.
- Launchpad League: Pump.fun, Launchlab and LetsBonk, in percent and in FDV dollars. Values use FDV, labelled FDV, because market cap is null on checked Launchlab pools.
- Biggest Loser Launchpad: the launchpad with the biggest dollar loss today, with its top losing token.
- Rug Board: suspected rugs only, ranked by value destroyed. Rule is price down more than 90 percent in 24h plus a sharp liquidity drop. Peaks come from our own snapshot history since first seen.
- Token Detail: click any token to see its price, FDV, liquidity and launchpad.
- Daily Recap: one snapshot for today, with a copy button.
- Every table header is clickable to sort. The time filter buttons above the tables were removed; timeframe is fixed at 24h and the 1h, 6h and 24h change headers in Bonding Radar do the sorting.

## How CoinGecko API is used

CoinGecko API data is core to this app. All market data shown comes from CoinGecko, attributed wherever it is shown.

Endpoints actually used (backend/coingecko.js is the only file that calls CoinGecko):

- `GET /onchain/networks/solana/trending_pools?include=base_token,quote_token,dex` — trending pools, the main snapshot source.
- `GET /onchain/networks/solana/dexes/{pump-fun,raydium-launchlab,letsbonk-fun}/pools?include=base_token,dex` — pools per launchpad, pages 1 to 3 each.
- `GET /onchain/networks/solana/new_pools?include=base_token,dex` — newest pools for the 7-day cohort, pages 1 to 2. Needs a key, skipped without one.
- `GET /onchain/networks/solana/tokens/{address}?include=top_pools` — token info for Token Detail. No holder data is returned by this endpoint, and no holder call is built.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/day?aggregate=1&limit=30` — daily candles for Token Detail.

Base URL is https://api.coingecko.com/api/v3/onchain with header x-cg-demo-api-key for a demo / Analyst key, or https://pro-api.coingecko.com/api/v3/onchain with header x-cg-pro-api-key when COINGECKO_API_TIER=pro. The key is read only from the COINGECKO_API_KEY environment variable, never logged, and never sent to the browser.

How the numbers are made: narrative change is FDV-weighted, dollar move is current FDV minus FDV derived from the price change (fdv / (1 + change / 100)). Bonding score is change1h + 0.5 * change6h + 0.2 * volume growth (capped at 100) + 0.1 * bonding progress, where bonding progress is an estimate, min(99, fdv / 100000 * 100), and a pool counts as bonding while fdv is under $100,000. Rug value destroyed is max(peak FDV, FDV 24h ago) minus current FDV, liquidity pulled is peak liquidity minus current liquidity, peaks come from our own snapshot store (timestamp, fdv_usd, reserve_in_usd, kept 24h), because CoinGecko returns current values only.

In Stage 8, the backend serves a live snapshot from `/api/snapshot`, cached for 60 seconds. There is no hard-coded fallback data anywhere in the app. When live data fails, `/api/snapshot` returns an empty snapshot (source "error", empty narratives, bonding and rugs, the three launchpads listed with 0 tokens) with a clear error note, and the page shows empty states, never invented tokens. Without a CoinGecko key, the onchain endpoints return 401 from this environment, so the app shows that empty error state.

**CoinGecko key expiry:** the Pro key in use was given by CoinGecko for this build and, as told by Jay, is active for about one month from 9 Dec 2026. After it expires, the app will show a live-data-unavailable error and empty boards until a new key is added as `COINGECKO_API_KEY` (with `COINGECKO_API_TIER=pro` for a Pro key) in Vercel, followed by a redeploy.

## Real-time

This is REST polling, not a WebSocket stream. The page re-fetches `/api/snapshot` every 60 seconds and the backend cache expires after 60 seconds (`CACHE_TTL_SECONDS=60`), so a refresh after 60 seconds gets fresh CoinGecko data. The Last updated line shows seconds and a ticking "Xs ago" counter, and cells whose price or change moved on a refresh flash green (up) or red (down) for about 1.5 seconds.

CoinGecko Pro data updates about every 45 seconds, so 60 seconds is that frequency rounded up. Polling faster would not give new data. A full snapshot build is 19 CoinGecko calls (trending pages 1-4, dex pages 1-4 for each of the three launchpads, new pools pages 1-3); at one build per minute that is 19 calls/min, well inside the Pro limit of 500 calls/min.

True 1-second streaming would need CoinGecko WebSocket (OnchainSimpleTokenPrice, Analyst and above, 0.1 credit per message). That cannot safely run in the browser, because the API key would leak, and it cannot run as a persistent connection on Vercel serverless. It would need a separate persistent server relay, which is out of scope for this Vercel deployment.

## How to run

```bash
npm start
```

Then open http://127.0.0.1:3000

Copy `.env.example` to `.env` and add your CoinGecko API key when you reach Stage 5. Never commit `.env`.

## API

- `GET /api/health` returns `{ ok: true, stage: 8, coingecko: true/false }`
- `GET /api/snapshot` returns the live snapshot, cached for 60 seconds, or an empty error snapshot with an error note when live data fails
- `GET /api/token/:address` returns one token from the snapshot, or a live CoinGecko lookup for a real Solana address, or 404

The same routes are available as Vercel serverless functions under `api/`.

## Stack

Vanilla HTML, CSS and JavaScript, with a small Node backend. No React, Next.js or Tailwind in v1.

## Scope

Solana only. Pump.fun, Launchlab and LetsBonk only. Meteora DBC and Boop.fun are out of scope.

## Attribution

Data: CoinGecko API. Data shown on this page is attributed to CoinGecko.

Meme Narrative Radar is an analytics tool. It is not financial advice and it does not tell you to buy or sell.
