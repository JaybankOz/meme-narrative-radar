// aggregate.js - Stage 7. One function per board, pure maths on
// normalised pools (see backend/coingecko.js). No CoinGecko calls,
// no rendering, no holders anywhere.
//
// FDV only, never market_cap_usd. FDV at time T is derived from the
// current FDV and the price change since T:
//   fdvAtT = fdvUsd / (1 + changeT / 100)
// Dollar move over T = fdvUsd - fdvAtT. Percent move over T for a
// group = sum(dollar moves) / sum(fdvAtT) * 100.
//
// Bonding score (explainable, hand-checkable):
//   score = change1h + 0.5 * change6h + 0.2 * min(volumeGrowth, 100)
//           + 0.1 * bondingProgress
// where volumeGrowth = (volume1h - volume6h/6) / (volume6h/6) * 100,
// i.e. this hour's volume rate versus the average hourly rate over
// the last 6 hours. Bonding progress is an estimate:
//   progress = min(99, fdvUsd / 100_000 * 100)
// A pool is bonding while fdvUsd < 100_000.
//
// Rug rule: price down 90% or more on ANY timeframe (1h, 6h or 24h),
// plus a sharp liquidity drop. The threshold is -90% only: tokens
// down 80-90% are NOT rugs and do not appear here. A token that fell
// 99% in the last hour is dead even if its 24h change has not caught
// up yet.
// Liquidity drop = (reserveUsd - peakLiquidity) / peakLiquidity * 100.
// On a pool's first sighting there is no peak history yet, so it is
// marked isNew and included on the price
// evidence alone. Once history exists, liquidityDown <= -50 is required.
// A token down 90%+ in price whose liquidity has NOT dropped with
// established history is a price crash, not a rug, and stays off the
// Rug Board (see the DOWNDOG test). Value destroyed = max(peakFdv,
// fdv 1h ago, fdv 6h ago, fdv 24h ago) - fdvUsd.
// Liquidity pulled = peakLiquidity - reserveUsd (0 when no peak yet).
// Dead rule, shared by Bonding (exclusion) and Rug (inclusion):
// down 90% or more on any timeframe means dead, not bonding. The Rug
// Board threshold is the same -90%: more Rug tokens come from a
// larger pool sample, not from lowering the threshold.
const DEAD_DROP = -90;
const isDead = (p) => p.change1h <= DEAD_DROP || p.change6h <= DEAD_DROP || p.change24h <= DEAD_DROP;
// Outlier guard: a 1h change over +10,000% or under -99.9% is not a
// real move, it is a bad pool (e.g. SAH +4,196,841% in 1h on a
// $10-liquidity pool, while its $50,000-liquidity pool was -99%).
// Changes are capped at +10,000% / -99.9% for every dollar / percent
// calculation, so one bad pool cannot drive a +$1.8B dollar move, and
// a token whose 1h change is outside that range is skipped for top
// gainer / loser ranking (see unreliable1h below).
const CHANGE_CAP_HIGH = 10_000;
const CHANGE_CAP_LOW = -99.9;
const clampChange = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(CHANGE_CAP_HIGH, Math.max(CHANGE_CAP_LOW, n));
};
const isOutlier1h = (change1h) => {
  const n = Number(change1h);
  return Number.isFinite(n) && (n > CHANGE_CAP_HIGH || n < CHANGE_CAP_LOW);
};
// Deduplicate by token, not by pool: the same tokenAddress can appear
// in several pools (different dexes / pairs) with wildly different
// price_change_percentage values, so picking top gainer / loser from
// pools lets one token be both top gainer and top loser (SAH
// +4,196,841% and -99% in 1h, WEIRDCAT +81.1% and -82.9% in 1h).
// Keep only ONE pool per token: the pool with the highest liquidity
// (reserveUsd), which is the most reliable price. Ties break on FDV.
// Every board uses this helper, so all boards see the same token list.
// The returned pools carry capped changes (see clampChange) plus
// unreliable1h, set from the ORIGINAL 1h change before capping.
const dedupeByToken = (pools) => {
  const best = new Map();
  for (const pool of pools ?? []) {
    const key = pool.tokenAddress || pool.poolAddress || pool.poolId || "";
    if (!key) continue;
    const prev = best.get(key);
    if (!prev || pool.reserveUsd > prev.reserveUsd || (pool.reserveUsd === prev.reserveUsd && pool.fdvUsd > prev.fdvUsd)) {
      best.set(key, pool);
    }
  }
  return [...best.values()].map((pool) => ({
    ...pool,
    change1h: clampChange(pool.change1h),
    change6h: clampChange(pool.change6h),
    change24h: clampChange(pool.change24h),
    unreliable1h: isOutlier1h(pool.change1h),
  }));
};
const { tagNarrative, tagLaunchpad, LAUNCHPADS } = require("./tagging");

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const BONDING_FDV_CAP = 100_000;

const fdvAt = (fdvUsd, changePct) => fdvUsd / (1 + changePct / 100);
const fmtTop = (pool, change) => `${pool.tokenSymbol || pool.token} ${change >= 0 ? "+" : ""}${change.toFixed(1)}%`;
// Top gainer / top loser are HOT NOW, not a 24h peak: ranked by 1h
// change, so a token that pumped earlier today and has since dumped
// does not stay on top. The "(1h)" suffix makes that clear on screen.
// The narrative / launchpad Change column itself stays 24h.
const fmtTop1h = (pool, change) => `${fmtTop(pool, change)} (1h)`;
// Top-token proof: the display string plus the real Solana mint (CA)
// from CoinGecko, so the frontend can make it clickable and show the CA.
// Never invented: every address comes from pool.tokenAddress.
// tokenName is carried too: two different tokens can share a symbol
// (live: two TRUMP mints, two NEURALESE mints, two TPC mints), so the
// symbol alone does not identify a token.
const topInfo = (pool, change) => ({
  label: pool ? fmtTop1h(pool, change) : "none",
  token: pool ? (pool.tokenSymbol || pool.token) : "",
  tokenName: pool ? (pool.tokenName ?? "") : "",
  shortAddress: pool?.tokenAddress ? pool.tokenAddress.slice(0, 4) : "",
  ambiguous: false,
  tokenAddress: pool ? (pool.tokenAddress ?? "") : "",
  poolAddress: pool ? (pool.poolAddress ?? "") : "",
  imageUrl: pool ? (pool.imageUrl ?? "") : "",
  change1h: pool ? change : 0,
});

// Top gainers are HOT NOW and strictly positive: a token at
// exactly 0.0% in 1h is flat, not a gainer, and must never show as
// one (live: Cat Pluto +0.0%, AI ACT:A +0.0%, Political ELONHOUSE
// and BO +0.0%, Celebrity Starhog +0.0%). Gainers are filtered to
// change1h > 0 only, with no backfill from 0% or negative tokens:
// a narrative with 1 or 2 positive gainers shows only those, and
// a narrative with none shows top_gainers [] and top_gainer "none".
// Dead tokens and unreliable 1h moves are skipped as before.
// If fewer than 3 non-dead losers remain, show only those, never
// backfill with a dead token. If none remain, losers is [].
// One symbol per row: a symbol (case-insensitive, tokenSymbol ||
// token) appears AT MOST ONCE across BOTH top lists combined.
// Different mints can share a symbol (live: KFK BABC… +133.4% and
// KFK 3GKb… +111.3% both in Cat gainers; NEURALESE 92rC… and BCet…
// both in AI gainers; bonk ikkk… -23.8% and bonk GdFo… -20.3% both
// in Dog losers; TRUMP GPtR… in gainers and TRUMP 6p6x… in losers).
// Users read the same name twice as a clash, even with a short-CA
// suffix, so the suffix is not enough. When two mints share a
// symbol, keep only one entry for that symbol in the row: the entry
// with the more extreme 1h change in absolute terms, on its side
// (highest change if both are gainers, lowest if both are losers).
// The dropped entry still counts in `tokens` and in Change / Dollar;
// it is only dropped from the top lists. The side that lost an entry
// is backfilled with the next eligible token with a distinct symbol,
// so a row can still show 3 gainers / 3 losers when enough distinct
// symbols exist. So with 5 distinct tokens the lists are 3 gainers
// + 2 losers, with 2 tokens 1 + 1, and with 1 token 1 gainer and no
// loser (top_loser "—").
// Ambiguous symbols: the short-CA suffix logic below is kept for
// safety (e.g. the same symbol in different rows), but after the
// one-symbol-per-row rule a symbol should not repeat within a row,
// so the suffix should rarely trigger. Different addresses are never
// merged.
const symbolKey = (p) => (p.tokenSymbol || p.token || "").toLowerCase();
const selectTop3 = (pools) => {
  const eligible = [...(pools ?? [])].filter((p) => !p.unreliable1h && !isDead(p)).sort((a, b) => b.change1h - a.change1h);
  const asc = [...eligible].reverse();
  // Step 1, rank partition (old logic, kept): each token is assigned
  // to exactly one side. A token in both the top 3 and the bottom 3
  // (only possible when a narrative has fewer than 6 distinct
  // tokens) is kept only on the side where its rank is more extreme;
  // on a rank tie it stays on the gainer side when its change is
  // >= 0, otherwise on the loser side. So with 5 tokens the lists
  // are 3 gainers + 2 losers, with 2 tokens 1 + 1, and with 1 token
  // 1 gainer and no loser (top_loser "—").
  const n = eligible.length;
  let gainers = [];
  let losers = [];
  eligible.forEach((pool, i) => {
    const gainerRank = i;
    const loserRank = n - 1 - i;
    const inGainers = gainerRank < 3;
    const inLosers = loserRank < 3;
    if (!inGainers && !inLosers) return;
    if (inGainers && !inLosers) { gainers.push(pool); return; }
    if (inLosers && !inGainers) { losers.push(pool); return; }
    if (gainerRank < loserRank || (gainerRank === loserRank && pool.change1h >= 0)) gainers.push(pool);
    else losers.push(pool);
  });
  // Step 2, one symbol per side: two different mints sharing a
  // symbol can both land in the same list (KFK +133.4% and +111.3%
  // both gainers; bonk -23.8% and -20.3% both losers). Keep only
  // the most extreme entry for that symbol on that side: highest
  // change for gainers, lowest for losers.
  const dedupeSide = (list, keepHighest) => {
    const seen = new Set();
    return list.filter((p) => {
      const k = symbolKey(p);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  gainers = dedupeSide(gainers, true);
  losers = dedupeSide([...losers].sort((a, b) => a.change1h - b.change1h), false);
  // Step 3, one symbol per row: a symbol in both lists (TRUMP
  // +0.0% gainer vs TRUMP -1.2% loser) is kept only once, on the
  // side where its 1h change is more extreme in absolute terms;
  // on an absolute tie the gainer side wins when its change is
  // >= 0. The dropped entry still counts in `tokens` and in
  // Change / Dollar; it is only dropped from the top lists.
  // The side that lost an entry is backfilled, if possible, with
  // the next eligible token whose symbol is used in neither list.
  const backfill = (list, ordered) => {
    const used = new Set([...gainers, ...losers].map(symbolKey));
    const out = [...list];
    for (const p of ordered) {
      if (out.length >= 3) break;
      const k = symbolKey(p);
      if (!k || used.has(k)) continue;
      used.add(k);
      out.push(p);
    }
    return out.sort((a, b) => (ordered === asc ? a.change1h - b.change1h : b.change1h - a.change1h));
  };
  for (;;) {
    const gBySymbol = new Map(gainers.map((p) => [symbolKey(p), p]));
    const dup = losers.find((p) => gBySymbol.has(symbolKey(p)));
    if (!dup) break;
    const g = gBySymbol.get(symbolKey(dup));
    if (Math.abs(g.change1h) > Math.abs(dup.change1h) || (Math.abs(g.change1h) === Math.abs(dup.change1h) && g.change1h >= 0)) {
      losers = losers.filter((p) => p !== dup);
      losers = backfill(losers, asc);
    } else {
      gainers = gainers.filter((p) => p !== g);
      gainers = backfill(gainers, eligible);
    }
  }
  const sortedLosers = [...losers].sort((a, b) => a.change1h - b.change1h);
  // Flat 0% fix: gainers must be strictly positive. Filter after
  // the partition / symbol dedupe above, so a 0.0% token that landed
  // in the top 3 by rank is dropped, never backfilled with a 0% or
  // negative token, and a narrative with no positive token ends up
  // with gainers [] (top_gainer "none" via topFields).
  gainers = gainers.filter((p) => p.change1h > 0);
  // Losers must be strictly negative, same as gainers are strictly
  // positive. A token at exactly 0.0% in 1h is not a loser: it is
  // just the least gainer, so it must never be shown as the top
  // losing token (Qoomer +0.0% was shown as the LetsBonk loser).
  // A cohort with no negative token ends up with losers []
  // (top_loser "—" via topFields), never backfilled with a 0% token.
  const filteredLosers = sortedLosers.filter((p) => p.change1h < 0);
  const symbolCounts = {};
  for (const p of [...gainers, ...filteredLosers]) {
    const k = symbolKey(p);
    symbolCounts[k] = (symbolCounts[k] ?? 0) + 1;
  }
  const toInfo = (p) => {
    const info = topInfo(p, p.change1h);
    const k = (p.tokenSymbol || p.token || "").toLowerCase();
    if (symbolCounts[k] > 1 && info.shortAddress) {
      info.label = `${info.label} · ${info.shortAddress}`;
      info.ambiguous = true;
    }
    return info;
  };
  return {
    gainers: gainers.map(toInfo),
    losers: filteredLosers.map(toInfo),
  };
};

const topFields = (gainers, losers, hasTokens = false) => {
  const g = gainers[0] ?? null;
  const l = losers[0] ?? null;
  return {
    top_gainers: gainers,
    top_losers: losers,
    top_gainer: g ? g.label : "none",
    // No loser: "—" when the board has tokens but none is an eligible
    // loser (single-token narrative, or every token dead / unreliable),
    // "none" only when the board has no tokens at all (empty launchpad).
    top_loser: l ? l.label : (hasTokens ? "—" : "none"),
    top_gainer_token: g ? g.token : "",
    top_gainer_token_name: g ? (g.tokenName ?? "") : "",
    top_gainer_address: g ? g.tokenAddress : "",
    top_gainer_pool: g ? g.poolAddress : "",
    top_gainer_image: g ? g.imageUrl : "",
    top_loser_token: l ? l.token : "",
    top_loser_token_name: l ? (l.tokenName ?? "") : "",
    top_loser_address: l ? l.tokenAddress : "",
    top_loser_pool: l ? l.poolAddress : "",
    top_loser_image: l ? l.imageUrl : "",
  };
};

const ageLabel = (createdAt, now) => {
  if (!createdAt) return "unknown";
  const mins = Math.max(0, Math.round((now - new Date(createdAt).getTime()) / 60_000));
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / (24 * 60))}d`;
};

const volumeGrowth = (pool) => {
  const avgHourly6h = pool.volume6h / 6;
  if (!avgHourly6h) return 0;
  return ((pool.volume1h - avgHourly6h) / avgHourly6h) * 100;
};

const groupChange = (pools, timeframe) => {
  // timeframe: "1h" | "6h" | "24h" -> { change, dollar }
  const key = timeframe === "1h" ? "change1h" : timeframe === "6h" ? "change6h" : "change24h";
  let fdvNow = 0;
  let fdvThen = 0;
  for (const p of pools) {
    fdvNow += p.fdvUsd;
    fdvThen += fdvAt(p.fdvUsd, p[key]);
  }
  const dollar = fdvNow - fdvThen;
  return { change: fdvThen ? (dollar / fdvThen) * 100 : 0, dollar };
};

const buildNarrativeBoard = (pools) => {
  const deduped = dedupeByToken(pools);
  const groups = new Map();
  for (const pool of deduped) {
    const narrative = tagNarrative(pool.tokenName, pool.tokenSymbol, pool.categories ?? []);
    if (!groups.has(narrative)) groups.set(narrative, []);
    groups.get(narrative).push(pool);
  }
  return [...groups.entries()].map(([name, rows]) => {
    const c1 = groupChange(rows, "1h");
    const c6 = groupChange(rows, "6h");
    const c24 = groupChange(rows, "24h");
    // Hot now: top gainers / losers are the highest / lowest 1h movers,
    // up to 3 distinct tokens per side, never the same token twice,
    // and never a dead (rug) token: dead tokens belong on the Rug
    // Board, not here. Dead tokens still count in `tokens` and in the
    // Change / Dollar move above.
    const { gainers, losers } = selectTop3(rows);
    const tokens = new Set(rows.map((r) => r.tokenAddress)).size;
    return {
      name,
      change_1h: c1.change,
      change_6h: c6.change,
      change_24h: c24.change,
      dollar_1h: c1.dollar,
      dollar_6h: c6.dollar,
      dollar_24h: c24.dollar,
      tokens,
      ...topFields(gainers, losers, tokens > 0),
    };
  }).sort((a, b) => b.change_24h - a.change_24h);
};

// Flat Narrative Board: NOT grouped by narrative. Each row is ONE
// token, the top gainers only. Tokens are not grouped into one row
// just because they share a narrative (e.g. Cat): the narrative is
// a column next to the token, aligned with that token.
// Rules, shared with the grouped board: deduped by tokenAddress
// (highest-liquidity pool), change1h strictly > 0 (a flat 0.0%
// token is not a gainer), no dead tokens (-90%+ on any timeframe),
// no unreliable 1h moves (> +10,000%), one symbol per list
// (HDG +237.3% and TWO +237.3% are different symbols / addresses,
// so both stay; two mints sharing one symbol keep only the higher
// 1h change). Sorted by 1h change descending, hottest first,
// regardless of narrative. Top 20 maximum, fewer when fewer
// positive gainers exist. Each entry carries everything the
// frontend row needs: token, CA, pool, image, narrative,
// launchpad, 1h change, price, FDV, liquidity.
const buildNarrativeTokens = (pools, limit = 20, now = Date.now()) => {
  const seenSymbols = new Set();
  return dedupeByToken(pools)
    .filter((p) => !p.unreliable1h && !isDead(p) && p.change1h > 0)
    .sort((a, b) => b.change1h - a.change1h)
    .filter((p) => {
      const k = symbolKey(p);
      if (!k || seenSymbols.has(k)) return false;
      seenSymbols.add(k);
      return true;
    })
    .slice(0, limit)
    .map((p) => {
      const launchpad = tagLaunchpad(p.dexId, p);
      return {
        token: p.tokenSymbol || p.token,
        tokenName: p.tokenName,
        tokenAddress: p.tokenAddress,
        poolAddress: p.poolAddress,
        imageUrl: p.imageUrl ?? "",
        narrative: tagNarrative(p.tokenName, p.tokenSymbol, p.categories ?? []),
        launchpad: launchpad.id,
        launchpad_label: launchpad.label,
        change1h: p.change1h,
        change_1h: p.change1h,
        unreliable1h: p.unreliable1h ?? false,
        price: p.priceUsd,
        fdv: p.fdvUsd,
        liquidity: p.reserveUsd,
        liquidityKnown: p.reserveKnown ?? true,
        age: ageLabel(p.createdAt, now),
      };
    });
};

// Flat Narrative Board per launchpad, same top-20 positive-gainer
// list recomputed from that launchpad's pools only. "all" is the
// overall flat list.
const buildNarrativeTokensByLaunchpad = (pools, limit = 20, now = Date.now()) => {
  const map = { all: buildNarrativeTokens(pools, limit, now) };
  for (const { id } of Object.values(LAUNCHPADS)) {
    map[id] = buildNarrativeTokens(pools.filter((p) => tagLaunchpad(p.dexId, p).id === id), limit, now);
  }
  return map;
};

// Flat Launchpad League: NOT grouped by launchpad. Each row is ONE
// token, the top gainers only, exactly like the flat Narrative Board.
// Tokens are not grouped into one row just because they share a
// launchpad, and top gainers are never crunched together in one
// cell: each token is a standalone row, and its launchpad is a
// column next to it. Same rules as buildNarrativeTokens: deduped
// by tokenAddress (highest-liquidity pool), change1h strictly > 0
// (a flat 0.0% token is not a gainer), no dead tokens (-90%+ on
// any timeframe), no unreliable 1h moves (> +10,000%), one symbol
// per list, sorted by 1h change descending, hottest first,
// regardless of launchpad. Top 20 maximum. Entries are the same
// shape as buildNarrativeTokens rows (they already carry
// launchpad, launchpad_label and narrative), so the frontend
// renders them the same way.
const buildLaunchpadTokens = (pools, limit = 20, now = Date.now()) => buildNarrativeTokens(pools, limit, now);

// Flat Launchpad League per launchpad, same top-20 positive-gainer
// list recomputed from that launchpad's pools only. "all" is the
// overall flat list. This is what the launchpad filter shows.
const buildLaunchpadTokensByLaunchpad = (pools, limit = 20, now = Date.now()) => {
  const map = { all: buildLaunchpadTokens(pools, limit, now) };
  for (const { id } of Object.values(LAUNCHPADS)) {
    map[id] = buildLaunchpadTokens(pools.filter((p) => tagLaunchpad(p.dexId, p).id === id), limit, now);
  }
  return map;
};

// Narrative Board per launchpad, recomputed from that launchpad's
// pools only: volume-weighted change, dollar move in FDV, token count,
// top gainer and top loser all come from the subset, never the whole.
// A narrative with 0 tokens for a launchpad is omitted from that list.
// "all" is the overall board, kept for backwards compatibility.
const buildNarrativesByLaunchpad = (pools) => {
  const map = { all: buildNarrativeBoard(pools) };
  for (const { id } of Object.values(LAUNCHPADS)) {
    map[id] = buildNarrativeBoard(pools.filter((p) => tagLaunchpad(p.dexId, p).id === id));
  }
  return map;
};

const buildBondingRadar = (pools, now = Date.now()) => {
  const bonding = dedupeByToken(pools)
    // Dead tokens are not bonding: down 90% or more on 1h, 6h or 24h
    // is excluded even when FDV is still under $100k. They belong on
    // the Rug Board, not here.
    .filter((p) => p.fdvUsd > 0 && p.fdvUsd < BONDING_FDV_CAP && !isDead(p))
    .map((p) => {
      const progress = Math.min(99, Math.max(0, (p.fdvUsd / BONDING_FDV_CAP) * 100));
      const growth = volumeGrowth(p);
      const score = p.change1h + 0.5 * p.change6h + 0.2 * Math.min(growth, 100) + 0.1 * progress;
      const launchpad = tagLaunchpad(p.dexId, p);
      return {
        token: p.tokenSymbol || p.token,
        tokenName: p.tokenName,
        tokenAddress: p.tokenAddress,
        poolAddress: p.poolAddress,
        imageUrl: p.imageUrl ?? "",
        launchpad: launchpad.id,
        launchpad_label: launchpad.label,
        inferred: launchpad.inferred,
        price: p.priceUsd,
        fdv: p.fdvUsd,
        liquidity: p.reserveUsd,
        liquidityKnown: p.reserveKnown ?? true,
        change_1h: p.change1h,
        change_6h: p.change6h,
        change_24h: p.change24h,
        unreliable1h: p.unreliable1h ?? false,
        volume_24h: p.volume24h,
        bonding_progress: progress,
        age: ageLabel(p.createdAt, now),
        narrative: tagNarrative(p.tokenName, p.tokenSymbol, p.categories ?? []),
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
  return bonding;
};

const buildLaunchpadLeague = (pools, now = Date.now()) => {
  const deduped = dedupeByToken(pools);
  const rows = Object.values(LAUNCHPADS).map(({ id, label }) => {
    const cohort = deduped.filter((p) => tagLaunchpad(p.dexId, p).id === id);
    const c1 = groupChange(cohort, "1h");
    const c6 = groupChange(cohort, "6h");
    const c24 = groupChange(cohort, "24h");
    const tokens7d = new Set(
      cohort.filter((p) => p.createdAt && now - new Date(p.createdAt).getTime() <= SEVEN_DAYS_MS).map((p) => p.tokenAddress)
    ).size;
    // Hot now: top gainers / losers are the highest / lowest 1h movers,
    // up to 3 distinct tokens per side, never the same token twice,
    // and never a dead (rug) token: dead tokens belong on the Rug
    // Board, not here. Dead tokens still count in tokens_total and
    // in the Change / FDV change above.
    const { gainers, losers } = selectTop3(cohort);
    return {
      id,
      label,
      tokens_total: new Set(cohort.map((p) => p.tokenAddress)).size,
      change_1h: c1.change,
      change_6h: c6.change,
      change_24h: c24.change,
      fdv_change_1h: c1.dollar,
      fdv_change_6h: c6.dollar,
      fdv_change_24h: c24.dollar,
      tokens_7d: tokens7d,
      ...topFields(gainers, losers, cohort.length > 0),
    };
  });
  // Biggest loser only when a launchpad actually had tokens and
  // actually lost dollars. Otherwise null: the frontend shows
  // "No losing launchpad today", never an invented dollar loss.
  const losers = rows.filter((r) => (r.tokens_total ?? 0) > 0 && r.fdv_change_24h < 0);
  const biggestLoser = losers.sort((a, b) => a.fdv_change_24h - b.fdv_change_24h)[0] ?? null;
  return { rows, biggestLoser };
};

const buildRugBoard = (pools, getPeak, now = Date.now()) => {
  const rugs = [];
  for (const pool of dedupeByToken(pools)) {
    // Dead on any timeframe (1h, 6h or 24h) at -90% or worse, not
    // just 24h: a token that fell 99% in the last hour is a rug
    // candidate now, even if its 24h change is only -50% so far.
    // -80% to -90% is NOT a rug and is excluded here.
    if (!isDead(pool)) continue;
    // No reserve gate: a dead token with reserve 0.0 is exactly the
    // case the user described, no liquidity left, nothing in it again.
    // It qualifies if its FDV is known, because value destroyed is
    // computed from FDV. Liquidity pulled is peakLiquidity - 0 when a
    // peak exists, else 0 (not a fake number).
    if (!(pool.fdvUsd > 0)) continue;
    const peak = getPeak ? getPeak(pool.poolAddress || pool.tokenAddress) : null;
    const isNew = !peak || (now - (peak.firstSeenAt ?? now) < ONE_HOUR_MS);
    const peakFdv = peak?.peakFdv ?? 0;
    const peakLiquidity = peak?.peakLiquidity ?? 0;
    const liquidityDown = peakLiquidity > 0 ? ((pool.reserveUsd - peakLiquidity) / peakLiquidity) * 100 : 0;
    if (!isNew && liquidityDown > -50) continue; // down in price, not down in liquidity: not a rug
    // Value destroyed uses the worst timeframe: a token down 99% in
    // the last hour was worth far more an hour ago than 24h ago.
    // Non-finite candidates (change of exactly -100%) are ignored.
    const fdvThenCandidates = [peakFdv, fdvAt(pool.fdvUsd, pool.change1h), fdvAt(pool.fdvUsd, pool.change6h), fdvAt(pool.fdvUsd, pool.change24h)].filter(Number.isFinite);
    const valueDestroyed = Math.max(...fdvThenCandidates, 0) - pool.fdvUsd;
    const launchpad = tagLaunchpad(pool.dexId, pool);
    rugs.push({
      token: pool.tokenSymbol || pool.token,
      tokenName: pool.tokenName,
      tokenAddress: pool.tokenAddress,
      poolAddress: pool.poolAddress,
      imageUrl: pool.imageUrl ?? "",
      launchpad: launchpad.id,
      launchpad_label: launchpad.label,
      price: pool.priceUsd,
      fdv: pool.fdvUsd,
      liquidity: pool.reserveUsd,
      liquidityKnown: pool.reserveKnown ?? true,
      down_1h: pool.change1h,
      down_6h: pool.change6h,
      down_24h: pool.change24h,
      value_destroyed: Math.max(0, valueDestroyed),
      liquidity_pulled: Math.max(0, peakLiquidity - pool.reserveUsd),
      liquidity_down: liquidityDown,
      risk: "High risk",
      isNew,
      history: isNew ? "new, not enough history" : null,
      narrative: tagNarrative(pool.tokenName, pool.tokenSymbol, pool.categories ?? []),
    });
  }
  return rugs.sort((a, b) => b.value_destroyed - a.value_destroyed);
};

module.exports = { buildNarrativeBoard, buildNarrativesByLaunchpad, buildNarrativeTokens, buildNarrativeTokensByLaunchpad, buildBondingRadar, buildLaunchpadLeague, buildLaunchpadTokens, buildLaunchpadTokensByLaunchpad, buildRugBoard, fdvAt, volumeGrowth, isDead, DEAD_DROP, dedupeByToken, selectTop3 };
