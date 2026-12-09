# Meme Narrative Radar

Meme Narrative Radar shows which Solana meme narratives are hot today, which launchpads are printing and which are bleeding, which bonding tokens are moving fastest, and which memes just rugged and by how much.

Built for the Long Tail: a CoinGecko API Hackathon on Solana, Analytics, Data and Media track.

## Live demo

Deploy this repo on Vercel, or run it locally with `npm start` and open http://127.0.0.1:3000

## What it does

- Narrative Board: narratives like Dog, Cat and AI, with volume weighted change, dollar move in FDV, token count, top gainer and top loser.
- Bonding Radar: memecoins still on the bonding curve, ranked by speed. Score uses price change, volume growth and bonding progress. No holder data is used.
- Launchpad League: Pump.fun, Launchlab and LetsBonk, in percent and in FDV dollars. Values use FDV, labelled FDV, because market cap is null on checked Launchlab pools.
- Biggest Loser Launchpad: the launchpad with the biggest dollar loss today, with its top losing token.
- Rug Board: suspected rugs only, ranked by value destroyed. Rule is price down more than 90 percent in 24h plus a sharp liquidity drop. Peaks come from our own snapshot history since first seen.
- Token Detail: click any token to see its price, FDV, liquidity and launchpad.
- Daily Recap: one snapshot for today, with a copy button.
- Every table header is clickable to sort. Every board has its own 1h, 6h and 24h control.

## How CoinGecko API is used

CoinGecko API data is core to this app. All market data shown comes from CoinGecko, attributed wherever it is shown.

Endpoints used, in Stage 5 onward:

- `GET /api/dex?network=solana` style pool listings, via the CoinGecko onchain API, to find new and trending Solana pools on Pump.fun, Raydium Launchlab and LetsBonk.
- Token pool data, including `fdv_usd`, `reserve_in_usd`, price change and volume, for the Bonding Radar, Launchpad League and Rug Board.
- Token info and pool OHLCV for Token Detail.

In Stage 4, the backend serves a sample snapshot from `data/sample.json` through `/api/snapshot`, with no CoinGecko calls yet. That lets the frontend, sorting, filters and token detail be tested end to end before live data is wired in.

## How to run

```bash
npm start
```

Then open http://127.0.0.1:3000

Copy `.env.example` to `.env` and add your CoinGecko API key when you reach Stage 5. Never commit `.env`.

## API

- `GET /api/health` returns `{ ok: true, stage: 4, coingecko: false }`
- `GET /api/snapshot` returns the current snapshot, cached for 5 minutes
- `GET /api/token/:address` returns one token from the snapshot, or 404

The same routes are available as Vercel serverless functions under `api/`.

## Stack

Vanilla HTML, CSS and JavaScript, with a small Node backend. No React, Next.js or Tailwind in v1.

## Scope

Solana only. Pump.fun, Launchlab and LetsBonk only. Meteora DBC and Boop.fun are out of scope.

## Attribution

Data: CoinGecko API. Data shown on this page is attributed to CoinGecko.

Meme Narrative Radar is an analytics tool. It is not financial advice and it does not tell you to buy or sell.
