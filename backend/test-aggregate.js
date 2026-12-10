// backend/test-aggregate.js - Stage 7 test. Run: node backend/test-aggregate.js
// Hand-built pools with answers checked by hand (see comments).
const { buildNarrativeBoard, buildNarrativesByLaunchpad, buildBondingRadar, buildLaunchpadLeague, buildRugBoard } = require("./aggregate");

const now = Date.now();
const h = 3_600_000;
const pool = (over) => ({
  poolId: "solana_x", poolAddress: "addr", tokenAddress: "tok", token: "T", tokenName: "T",
  tokenSymbol: "T", dexId: "pump-fun", priceUsd: 0.00001, fdvUsd: 10_000, reserveUsd: 1_000,
  createdAt: new Date(now - h).toISOString(), change1h: 0, change6h: 0, change24h: 0,
  volume1h: 0, volume6h: 0, volume24h: 0, buys24h: 0, sells24h: 0, ...over,
});

const pools = [
  // P1 Dog, pump-fun. fdv24hAgo = 60000/2 = 30000, dollar +30000.
  pool({ tokenAddress: "dog1", tokenName: "Dogecoin", tokenSymbol: "DOGE", fdvUsd: 60_000, reserveUsd: 9_000, change1h: 80, change6h: 200, change24h: 100, volume1h: 6_000, volume6h: 12_000, volume24h: 48_000, createdAt: new Date(now - 35 * 60_000).toISOString() }),
  // P2 Cat, Launchlab. fdv24hAgo = 40000/1.5 = 26666.7, dollar +13333.3.
  pool({ tokenAddress: "cat1", tokenName: "Popcat", tokenSymbol: "POPCAT", dexId: "raydium-launchlab", fdvUsd: 40_000, reserveUsd: 6_000, change1h: 40, change6h: 100, change24h: 50, volume1h: 2_000, volume6h: 6_000, volume24h: 20_000, createdAt: new Date(now - 2 * h).toISOString() }),
  // P3 Rug Dog, pump-fun. fdv24hAgo = 1000/0.04 = 25000, peak 25000.
  pool({ tokenAddress: "rug1", tokenName: "Rug Dog", tokenSymbol: "RUGDOG", fdvUsd: 1_000, reserveUsd: 1_000, change1h: -40, change6h: -80, change24h: -96, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // P4 Down in price but NOT down in liquidity: must NOT appear on Rug Board.
  pool({ tokenAddress: "down1", tokenName: "Down Dog", tokenSymbol: "DOWNDOG", fdvUsd: 5_000, reserveUsd: 4_000, change24h: -95, volume24h: 500, createdAt: new Date(now - 2 * 24 * h).toISOString() }),
  // P5 Food, LetsBonk. fdv24hAgo = 20000/1.1 = 18181.8, dollar +1818.2.
  pool({ tokenAddress: "food1", tokenName: "Pizza Token", tokenSymbol: "PIZZA", dexId: "letsbonk-fun", fdvUsd: 20_000, reserveUsd: 3_000, change24h: 10, volume24h: 5_000, createdAt: new Date(now - 3 * 24 * h).toISOString() }),
];

const peaks = new Map([
  ["addr", { peakFdv: 25_000, peakLiquidity: 12_000, samples: 5, firstSeenAt: now - 2 * h }],
]);
// P3 and P4 share poolAddress "addr" in this hand test; give P4 its own peak via token address fallback is not used, so override getPeak by poolAddress is ambiguous here.
// To keep the test honest, give each pool a distinct address first:
pools[0].poolAddress = "addr1"; pools[1].poolAddress = "addr2"; pools[2].poolAddress = "addr3"; pools[3].poolAddress = "addr4"; pools[4].poolAddress = "addr5";
const peakByAddr = {
  addr3: { peakFdv: 25_000, peakLiquidity: 12_000, samples: 5, firstSeenAt: now - 2 * h },
  addr4: { peakFdv: 100_000, peakLiquidity: 4_100, samples: 5, firstSeenAt: now - 2 * h },
};
const getPeak = (id) => peakByAddr[id] ?? null;

const approx = (a, b, tol = 1) => Math.abs(a - b) <= tol;
let failures = 0;
const check = (label, ok) => { if (!ok) { failures += 1; console.log(`FAIL ${label}`); } };

const narratives = buildNarrativeBoard(pools);
const dog = narratives.find((n) => n.name === "Dog");
// Dog group is DOGE (fdvThen 30000), RUGDOG (25000) and DOWNDOG (100000):
// fdvNow 66000, fdvThen 155000, dollar -89000, change -57.4%.
check("Dog narrative change24h ~-57.4%", approx(dog.change_24h, -57.4, 0.5));
check("Dog narrative dollar24h ~-89000", approx(dog.dollar_24h, -89_000, 5));
check("Dog narrative tokens 3 (DOGE, RUGDOG, DOWNDOG)", dog.tokens === 3);
check("Dog top gainer DOGE", dog.top_gainer.startsWith("DOGE"));
// RUGDOG (-96% 24h) and DOWNDOG (-95% 24h) are both dead, so neither
// may be a top loser any more: they belong on the Rug Board, not here.
// DOGE is the only non-dead Dog token, so there is no loser left.
check("Dog top loser is an em dash, not a dead rug token", dog.top_loser === "\u2014" && dog.top_losers.length === 0);
check("Dog top losers never include RUGDOG or DOWNDOG", !dog.top_losers.some((t) => t.token === "RUGDOG" || t.token === "DOWNDOG"));


// Narrative Board per launchpad: each list is recomputed from that
// launchpad's pools only, never the whole set.
const byLp = buildNarrativesByLaunchpad(pools);
check("narrativesByLaunchpad.all matches overall board", byLp.all.length === narratives.length && byLp.all.find((n) => n.name === "Dog").tokens === 3);
// Pump.fun pools are all Dog (DOGE, RUGDOG, DOWNDOG): one Dog row, -57.4% / -$89,000, 3 tokens.
check("Pump.fun narratives has only Dog", byLp["pump-fun"].length === 1 && byLp["pump-fun"][0].name === "Dog");
check("Pump.fun Dog change24h ~-57.4%", approx(byLp["pump-fun"][0].change_24h, -57.4, 0.5));
check("Pump.fun Dog dollar24h ~-89000", approx(byLp["pump-fun"][0].dollar_24h, -89_000, 5));
check("Pump.fun Dog tokens 3", byLp["pump-fun"][0].tokens === 3);
// Launchlab has only POPCAT (Cat): 1 row, +50%, 1 token, top gainer POPCAT.
check("Launchlab narratives has only Cat", byLp["raydium-launchlab"].length === 1 && byLp["raydium-launchlab"][0].name === "Cat");
check("Launchlab Cat change24h 50", approx(byLp["raydium-launchlab"][0].change_24h, 50, 0.5));
check("Launchlab Cat tokens 1", byLp["raydium-launchlab"][0].tokens === 1);
check("Launchlab Cat top gainer POPCAT", byLp["raydium-launchlab"][0].top_gainer.startsWith("POPCAT"));
// LetsBonk has only PIZZA (Food): 1 row, +10%, 1 token.
check("LetsBonk narratives has only Food", byLp["letsbonk-fun"].length === 1 && byLp["letsbonk-fun"][0].name === "Food");
check("LetsBonk Food change24h 10", approx(byLp["letsbonk-fun"][0].change_24h, 10, 0.5));
// Pump.fun list differs from Launchlab list: different narrative, change and tokens.
check("Pump.fun list differs from Launchlab list", byLp["pump-fun"][0].name !== byLp["raydium-launchlab"][0].name && byLp["pump-fun"][0].tokens !== byLp["raydium-launchlab"][0].tokens);
// A launchpad with no pools in the subset gets an empty list, not a zero row.
const pumpOnly = buildNarrativesByLaunchpad(pools.filter((x) => x.dexId === "pump-fun"));
check("Launchlab list is empty when no Launchlab pools", pumpOnly["raydium-launchlab"].length === 0);
check("Empty pools give empty per-launchpad lists", Object.values(buildNarrativesByLaunchpad([])).every((list) => list.length === 0));

// Hot now: top gainer / loser are ranked by 1h, not 24h.
// OLDPEAK pumped +1000% in 24h but is down -20% in the last hour
// (dead now); HOTNOW is only +5% in 24h but up +60% in the last hour.
const hotPools = [
  pool({ tokenAddress: "old1", tokenName: "Old Peak Dog", tokenSymbol: "OLDPEAK", fdvUsd: 50_000, change1h: -20, change24h: 1000, createdAt: new Date(now - 24 * h).toISOString() }),
  pool({ tokenAddress: "hot1", tokenName: "Hot Dog", tokenSymbol: "HOTNOW", fdvUsd: 50_000, change1h: 60, change24h: 5, createdAt: new Date(now - h).toISOString() }),
];
const hotDog = buildNarrativeBoard(hotPools).find((n) => n.name === "Dog");
check("Hot-now top gainer is HOTNOW (1h +60%), not OLDPEAK (24h +1000%)", hotDog.top_gainer.startsWith("HOTNOW") && hotDog.top_gainer.includes("(1h)") && hotDog.top_gainer.includes("+60.0%"));
check("Hot-now top gainer address is HOTNOW mint", hotDog.top_gainer_address === "hot1");
check("Hot-now top loser is OLDPEAK (1h -20%)", hotDog.top_loser.startsWith("OLDPEAK") && hotDog.top_loser.includes("(1h)") && hotDog.top_loser.includes("-20.0%"));
check("Hot-now top loser address is OLDPEAK mint", hotDog.top_loser_address === "old1");
const hotLeague = buildLaunchpadLeague(hotPools, now);
const hotPump = hotLeague.rows.find((r) => r.id === "pump-fun");
check("Launchpad hot-now top gainer is HOTNOW (1h)", hotPump.top_gainer.startsWith("HOTNOW") && hotPump.top_gainer.includes("(1h)"));
check("Launchpad hot-now top loser is OLDPEAK (1h)", hotPump.top_loser.startsWith("OLDPEAK") && hotPump.top_loser.includes("(1h)"));

const bonding = buildBondingRadar(pools, now);
check("Bonding first is DOGE (score 206)", bonding[0].token === "DOGE" && approx(bonding[0].score, 206, 0.5));
check("Bonding second is POPCAT (score 114)", bonding[1].token === "POPCAT" && approx(bonding[1].score, 114, 0.5));
check("Bonding progress DOGE 60", approx(bonding[0].bonding_progress, 60, 0.5));
// Bonding progress cap: progress is min(99, fdv / 100000 * 100),
// so it can never exceed 99%. A token at FDV $99,000 is at 99%,
// and a token at FDV $200,000 is not bonding at all (FDV >=
// $100k), so it never appears with a progress over 99% either.
const capPools = [
  pool({ tokenAddress: "cap99", tokenName: "Cap Dog", tokenSymbol: "CAP99", fdvUsd: 99_000, reserveUsd: 5_000, change1h: 10, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "cap200", tokenName: "Big Dog", tokenSymbol: "BIG200", fdvUsd: 200_000, reserveUsd: 5_000, change1h: 10, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
];
const capBonding = buildBondingRadar(capPools, now);
check("Bonding progress is capped at 99% for FDV $99,000", capBonding.find((b) => b.token === "CAP99")?.bonding_progress === 99);
check("Bonding progress never exceeds 99% for any bonding token", capBonding.every((b) => b.bonding_progress <= 99));
check("Bonding excludes FDV $200,000 token, so no progress over 99% can show", !capBonding.some((b) => b.token === "BIG200"));
// Dead tokens are moved out of Bonding and into Rug Board.
// RUGDOG (-96% 24h) and DOWNDOG (-95% 24h) were in Bonding before;
// both are down 90%+ so neither belongs there now, even though
// their FDV is still under $100k.
check("Bonding excludes RUGDOG (-96% 24h)", !bonding.some((b) => b.token === "RUGDOG"));
check("Bonding excludes DOWNDOG (-95% 24h)", !bonding.some((b) => b.token === "DOWNDOG"));

// Dead-token rule, hand-built: any timeframe at -90% or worse is dead.
const deadPools = [
  // DEAD: FDV $50,000, down -99% on 1h, 6h and 24h. First seen (no peak).
  pool({ tokenAddress: "dead1", poolAddress: "addrDead", tokenName: "Dead Dog", tokenSymbol: "DEAD", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -99, change6h: -99, change24h: -99, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // HALF: FDV $50,000, down -50% in 24h only. Still alive, still bonding.
  pool({ tokenAddress: "half1", poolAddress: "addrHalf", tokenName: "Half Dog", tokenSymbol: "HALF", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -10, change6h: -20, change24h: -50, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // OLD24: FDV $50,000, down -91% in 24h but only -10% in 1h.
  // The 24h rule alone moves it to Rug.
  pool({ tokenAddress: "old241", poolAddress: "addrOld24", tokenName: "Old 24 Dog", tokenSymbol: "OLD24", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -10, change6h: -20, change24h: -91, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // FASTDEAD: FDV $50,000, down -99% in the last hour only, -50% in 24h.
  // The 1h rule alone moves it to Rug.
  pool({ tokenAddress: "fast1", poolAddress: "addrFast", tokenName: "Fast Dead Dog", tokenSymbol: "FASTDEAD", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -99, change6h: -50, change24h: -50, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // NOLIQUID: FDV $50,000, down -99% in 24h, reserve 0.0, no liquidity
  // left at all. That is the exact case the user described, and it
  // must still appear in Rug (FDV is known, so value destroyed is
  // computable), not vanish from both boards.
  pool({ tokenAddress: "noliq1", poolAddress: "addrNoliq", tokenName: "No Liquid Dog", tokenSymbol: "NOLIQUID", fdvUsd: 50_000, reserveUsd: 0, change1h: -99, change6h: -99, change24h: -99, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
  // ATRISK: FDV $50,000, down -85% in 24h, only -10% in 1h. Not dead
  // (-90% is the dead line), so it stays in Bonding, and the Rug
  // Board threshold is also -90%, so it does NOT show in Rug.
  pool({ tokenAddress: "atrisk1", poolAddress: "addrAtRisk", tokenName: "At Risk Dog", tokenSymbol: "ATRISK", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -10, change6h: -40, change24h: -85, volume24h: 500, createdAt: new Date(now - 24 * h).toISOString() }),
];
const deadBonding = buildBondingRadar(deadPools, now);
check("Bonding excludes DEAD (FDV $50k, -99% on all timeframes)", !deadBonding.some((b) => b.token === "DEAD"));
check("Bonding keeps HALF (-50% 24h, FDV $50k)", deadBonding.some((b) => b.token === "HALF"));
check("Bonding excludes OLD24 (-91% 24h, -10% 1h)", !deadBonding.some((b) => b.token === "OLD24"));
check("Bonding excludes FASTDEAD (-99% 1h, -50% 24h)", !deadBonding.some((b) => b.token === "FASTDEAD"));
const deadRugs = buildRugBoard(deadPools, getPeak, now);
check("Rug includes DEAD (-99%, first seen)", deadRugs.some((r) => r.token === "DEAD"));
check("Rug includes OLD24 (-91% 24h, first seen)", deadRugs.some((r) => r.token === "OLD24"));
check("Rug includes FASTDEAD (-99% 1h, first seen)", deadRugs.some((r) => r.token === "FASTDEAD"));
check("Rug includes NOLIQUID (-99%, reserve 0.0, FDV known)", deadRugs.some((r) => r.token === "NOLIQUID"));
check("Bonding excludes NOLIQUID (-99%, reserve 0.0)", !deadBonding.some((b) => b.token === "NOLIQUID"));
check("Rug excludes HALF (-50% 24h, not dead)", !deadRugs.some((r) => r.token === "HALF"));
// Rug Board threshold stays at -90%, not -80%: ATRISK (-85% 24h)
// must NOT appear in Rug, and there is no "At risk" label. DEAD
// (-99%) must appear in Rug as a suspected rug.
check("Rug excludes ATRISK (-85% 24h, below the -90% rug line)", !deadRugs.some((r) => r.token === "ATRISK"));
check("DEAD rug risk is 'High risk'", deadRugs.find((r) => r.token === "DEAD")?.risk === "High risk");
check("Bonding keeps ATRISK (-85% 24h, above the -90% dead line)", deadBonding.some((b) => b.token === "ATRISK"));
check("DEAD rug is marked new, not enough history", deadRugs.find((r) => r.token === "DEAD")?.isNew === true);
check("DEAD rug liquidity pulled is 0, not a fake number", deadRugs.find((r) => r.token === "DEAD")?.liquidity_pulled === 0);

const { rows, biggestLoser } = buildLaunchpadLeague(pools, now);
const pump = rows.find((r) => r.id === "pump-fun");
check("Pump.fun fdv change24h ~-89000", approx(pump.fdv_change_24h, -89_000, 5));
check("Pump.fun tokens_7d 3", pump.tokens_7d === 3);
check("Launchlab change24h 50", approx(rows.find((r) => r.id === "raydium-launchlab").change_24h, 50, 0.5));
check("LetsBonk dollar24h ~1818", approx(rows.find((r) => r.id === "letsbonk-fun").fdv_change_24h, 1_818, 5));
check("Biggest loser is Pump.fun", biggestLoser.id === "pump-fun");
// No real loser: all launchpads up or empty -> biggestLoser must be null,
// never an invented value. Use only up pools.
const upPools = pools.filter((x) => x.change24h >= 0);
const upLeague = buildLaunchpadLeague(upPools, now);
check("Biggest loser is null when no launchpad lost money", upLeague.biggestLoser === null);
const emptyLeague = buildLaunchpadLeague([], now);
check("Biggest loser is null when no pools at all", emptyLeague.biggestLoser === null);

const rugs = buildRugBoard(pools, getPeak, now);
check("Rug Board has exactly RUGDOG", rugs.length === 1 && rugs[0].token === "RUGDOG");
check("RUGDOG risk is 'High risk'", rugs[0].risk === "High risk");
check("RUGDOG value destroyed 24000", approx(rugs[0].value_destroyed, 24_000, 5));
check("RUGDOG liquidity pulled 11000", approx(rugs[0].liquidity_pulled, 11_000, 5));
check("RUGDOG liquidity down ~-91.7", approx(rugs[0].liquidity_down, -91.7, 0.5));
check("DOWNDOG excluded (price down, liquidity not down)", !rugs.some((r) => r.token === "DOWNDOG"));

// --- Dedupe + outlier guard + top 3 (screenshot bug, 09 Dec) ---
// SAH in two pools: a $10-liquidity pool at +4,196,841% 1h and a
// $50,000-liquidity pool at -99% 1h. The representative pool must be
// the high-liquidity one, so SAH is a top LOSER, never a top gainer
// at +4,196,841%, and never on both sides. A normal Other token at
// +10% 1h is the top gainer instead. Other Change / Dollar must stay
// finite: the capped dollar move cannot be +$1.8B from one bad pool.
const sahPools = [
  pool({ tokenAddress: "sah1", poolAddress: "addrSahLow", tokenName: "Sah Token", tokenSymbol: "SAH", fdvUsd: 1_000, reserveUsd: 10, change1h: 4_196_841, change6h: 100, change24h: 100, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "sah1", poolAddress: "addrSahHigh", tokenName: "Sah Token", tokenSymbol: "SAH", fdvUsd: 50_000, reserveUsd: 50_000, change1h: -99, change6h: -50, change24h: -50, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "norm1", poolAddress: "addrNorm", tokenName: "Normal Other", tokenSymbol: "NORM", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 10, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
];
const sahOther = buildNarrativeBoard(sahPools).find((n) => n.name === "Other");
check("SAH dedupe: Other has 2 distinct tokens, not 3 pools", sahOther.tokens === 2);
check("SAH dedupe: top gainer is NORM +10%, not SAH +4,196,841%", sahOther.top_gainer.startsWith("NORM") && !sahOther.top_gainer.includes("4,196,841"));
// SAH's representative pool is -99% in 1h, so SAH is dead: it must
// NOT be a top loser either, even though it was before the dead-token
// exclusion. It belongs on the Rug Board (checked below), and the
// Other board has no non-dead loser left.
check("SAH dedupe: dead SAH (-99% 1h) is not a top loser", !sahOther.top_losers.some((l) => l.tokenAddress === "sah1") && sahOther.top_loser === "\u2014" && sahOther.top_losers.length === 0);
check("SAH dedupe: dead SAH is in Rug Board, not in top losers", buildRugBoard(sahPools, null, now).some((r) => r.tokenAddress === "sah1"));
check("SAH dedupe: Other dollar_24h is finite and under $1,000,000", Number.isFinite(sahOther.dollar_24h) && Math.abs(sahOther.dollar_24h) < 1_000_000);

// WEIRDCAT in two Cat pools: +81.1% 1h on a $1,000-liquidity pool and
// -82.9% 1h on a $50,000-liquidity pool. After dedupe it appears at
// most once across both top lists, as the loser, never both sides.
const weirdPools = [
  pool({ tokenAddress: "weird1", poolAddress: "addrWeirdLow", tokenName: "Weird Cat", tokenSymbol: "WEIRDCAT", fdvUsd: 10_000, reserveUsd: 1_000, change1h: 81.1, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "weird1", poolAddress: "addrWeirdHigh", tokenName: "Weird Cat", tokenSymbol: "WEIRDCAT", fdvUsd: 40_000, reserveUsd: 50_000, change1h: -82.9, change6h: -50, change24h: -50, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "cat2", poolAddress: "addrCat2", tokenName: "Calm Cat", tokenSymbol: "CALM", fdvUsd: 20_000, reserveUsd: 5_000, change1h: 20, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
];
const weirdCat = buildNarrativeBoard(weirdPools).find((n) => n.name === "Cat");
const weirdAppearances = [...weirdCat.top_gainers, ...weirdCat.top_losers].filter((t) => t.tokenAddress === "weird1").length;
check("WEIRDCAT appears at most once across top gainers and top losers", weirdAppearances <= 1);
check("WEIRDCAT top gainer is CALM +20%, not WEIRDCAT +81.1%", weirdCat.top_gainer.startsWith("CALM"));
check("WEIRDCAT top loser is WEIRDCAT -82.9%", weirdCat.top_loser.startsWith("WEIRDCAT"));

// Outlier in its only pool: +20,000% 1h. It is skipped for top
// gainer ranking (capped at +10,000% for the dollar maths), so the
// normal +5% token is the top gainer, not the outlier.
const outlierPools = [
  pool({ tokenAddress: "out1", poolAddress: "addrOut", tokenName: "Outlier Dog", tokenSymbol: "OUT", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 20_000, change6h: 100, change24h: 20_000, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "normdog1", poolAddress: "addrNormDog", tokenName: "Normal Dog", tokenSymbol: "NORMDOG", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 5, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
];
const outDog = buildNarrativeBoard(outlierPools).find((n) => n.name === "Dog");
check("Outlier +20,000% 1h is skipped: top gainer is NORMDOG +5%", outDog.top_gainer.startsWith("NORMDOG"));
check("Outlier +20,000% 1h is not in top_gainers", !outDog.top_gainers.some((g) => g.tokenAddress === "out1"));
check("Outlier dollar_24h is finite and capped (under $100,000)", Number.isFinite(outDog.dollar_24h) && Math.abs(outDog.dollar_24h) < 100_000);

// Single-token narrative: FRUG alone, at exactly 0.0% in 1h.
// A flat 0.0% token is NOT a gainer: top_gainers is empty and
// top_gainer is "none". The loser is an em dash, not FRUG again.
const singlePools = [
  pool({ tokenAddress: "frug1", poolAddress: "addrFrug", tokenName: "Froggy Frug", tokenSymbol: "FRUG", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
];
// Losers must be strictly negative: a token at exactly 0.0% in 1h
// is NOT a loser, it is just the least gainer. Live case: LetsBonk
// biggest loser showed "Top losing token: Qoomer +0.0% (1h)" even
// though Qoomer was flat. Qoomer-style cohort: all 1h changes are
// 0% or positive, but 24h changes are negative, so the launchpad
// still loses dollars in 24h and is the biggest loser.
const flatLoserPools = [
  pool({ tokenAddress: "qoomer1", poolAddress: "addrQoomer", tokenName: "Qoomer Dog", tokenSymbol: "QOOMER", dexId: "letsbonk-fun", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 0, change6h: 0, change24h: -20, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "flat2", poolAddress: "addrFlat2", tokenName: "Flat Dog", tokenSymbol: "FLAT", dexId: "letsbonk-fun", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 5, change6h: 0, change24h: -10, createdAt: new Date(now - h).toISOString() }),
];
const flatLoserLeague = buildLaunchpadLeague(flatLoserPools, now);
const flatBonk = flatLoserLeague.rows.find((r) => r.id === "letsbonk-fun");
check("Qoomer +0.0% is not a top loser: top_losers is empty", flatBonk.top_losers.length === 0);
check("Qoomer +0.0% is not a top loser: top_loser is an em dash", flatBonk.top_loser === "\u2014");
check("Qoomer cohort still loses dollars in 24h, so it is the biggest loser launchpad", flatLoserLeague.biggestLoser?.id === "letsbonk-fun" && flatLoserLeague.biggestLoser.fdv_change_24h < 0);
check("Biggest loser with no negative token has top_loser em dash, not Qoomer", flatLoserLeague.biggestLoser.top_loser === "\u2014");
// A real loser: a -20% token in 1h must be the top loser.
const realLoserPools = [
  pool({ tokenAddress: "real1", poolAddress: "addrReal1", tokenName: "Real Dog", tokenSymbol: "REAL", fdvUsd: 10_000, reserveUsd: 5_000, change1h: -20, change6h: -20, change24h: -20, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "real2", poolAddress: "addrReal2", tokenName: "Gain Dog", tokenSymbol: "GAIN", fdvUsd: 10_000, reserveUsd: 5_000, change1h: 10, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
];
const realDog = buildNarrativeBoard(realLoserPools).find((n) => n.name === "Dog");
check("Real -20% token is the top loser", realDog.top_loser.startsWith("REAL") && realDog.top_loser.includes("-20.0%") && realDog.top_losers.length === 1);

const frug = buildNarrativeBoard(singlePools).find((n) => n.name === "Frog");
check("Single-token Frog at 0.0%: top gainer is none, not FRUG", frug.top_gainer === "none" && frug.top_gainers.length === 0);
check("Single-token Frog top loser is an em dash, not FRUG again", frug.top_loser === "\u2014" && frug.top_losers.length === 0);

// Top 3: a narrative with 5 distinct tokens must show 3 gainers and
// 2 losers (5 distinct tokens, no overlap), sorted by 1h change.
const fivePools = [50, 30, 10, -10, -30].map((c, i) => pool({
  tokenAddress: `five${i}`, poolAddress: `addrFive${i}`, tokenName: `Five Dog ${i}`, tokenSymbol: `FIVE${i}`,
  fdvUsd: 10_000, reserveUsd: 5_000, change1h: c, change6h: c, change24h: c, createdAt: new Date(now - h).toISOString(),
}));
const fiveDog = buildNarrativeBoard(fivePools).find((n) => n.name === "Dog");
check("Top 3: 5-token narrative shows 3 gainers", fiveDog.top_gainers.length === 3);
check("Top 3: 5-token narrative shows 2 losers (no overlap, 5 distinct)", fiveDog.top_losers.length === 2);
check("Top 3: gainers and losers share no tokenAddress", fiveDog.top_gainers.every((g) => !fiveDog.top_losers.some((l) => l.tokenAddress === g.tokenAddress)));
check("Top 3: gainers are sorted by 1h change descending", fiveDog.top_gainers.map((g) => g.change1h).join(",") === "50,30,10");
check("Top 3: losers are sorted by 1h change ascending", fiveDog.top_losers.map((l) => l.change1h).join(",") === "-30,-10");
// Launchpad League also gets top 3 from the same deduped list.
const fiveLeague = buildLaunchpadLeague(fivePools, now).rows.find((r) => r.id === "pump-fun");
check("Launchpad top 3: 3 gainers, 2 losers, no overlap", fiveLeague.top_gainers.length === 3 && fiveLeague.top_losers.length === 2 && fiveLeague.top_gainers.every((g) => !fiveLeague.top_losers.some((l) => l.tokenAddress === g.tokenAddress)));


// --- Dead tokens are never top losers (Narrative / Launchpad) ---
// A token dumped below -90% is pushed to Rug Board, and the same
// logic must work on the Narrative Board, not just Bonding Radar:
// the user was seeing a Rug Board token still showing as top loser.
// DEAD (-99% 1h) must never be a top loser; LOSER (-50% 1h) and
// LOSER2 (-40% 1h) are the losers instead. Dead tokens still count
// in `tokens` and in Change / Dollar (they are part of the day).
const deadTopPools = [
  pool({ tokenAddress: "dtDead", poolAddress: "addrDtDead", tokenName: "Dead Dog", tokenSymbol: "DEAD", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -99, change6h: -50, change24h: -50, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "dtLose", poolAddress: "addrDtLose", tokenName: "Lose Dog", tokenSymbol: "LOSER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -50, change6h: -20, change24h: -50, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "dtLose2", poolAddress: "addrDtLose2", tokenName: "Lose Two Dog", tokenSymbol: "LOSER2", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -40, change6h: -20, change24h: -40, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "dtGain", poolAddress: "addrDtGain", tokenName: "Gain Dog", tokenSymbol: "GAINER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 20, change6h: 10, change24h: 20, createdAt: new Date(now - h).toISOString() }),
];
const deadTopDog = buildNarrativeBoard(deadTopPools).find((n) => n.name === "Dog");
check("Dead top loser: top losers are LOSER and LOSER2 only", deadTopDog.top_losers.map((t) => t.token).join(",") === "LOSER,LOSER2");
check("Dead top loser: DEAD (-99% 1h) is never a top loser", !deadTopDog.top_losers.some((t) => t.tokenAddress === "dtDead") && !deadTopDog.top_gainers.some((t) => t.tokenAddress === "dtDead"));
check("Dead top loser: DEAD is still in Rug Board", buildRugBoard(deadTopPools, null, now).some((r) => r.tokenAddress === "dtDead"));
check("Dead top loser: dead token still counts in tokens and Change", deadTopDog.tokens === 4 && Number.isFinite(deadTopDog.change_24h));
const deadTopLeague = buildLaunchpadLeague(deadTopPools, now).rows.find((r) => r.id === "pump-fun");
check("Launchpad dead top loser: DEAD is never a top loser there either", !deadTopLeague.top_losers.some((t) => t.tokenAddress === "dtDead") && deadTopLeague.top_losers.map((t) => t.token).join(",") === "LOSER,LOSER2");
// All tokens dead: no gainers, no losers, top_loser is an em dash.
const allDeadPools = [
  pool({ tokenAddress: "ad1", poolAddress: "addrAd1", tokenName: "All Dead Dog One", tokenSymbol: "ALLDEAD1", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -99, change6h: -99, change24h: -99, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "ad2", poolAddress: "addrAd2", tokenName: "All Dead Dog Two", tokenSymbol: "ALLDEAD2", fdvUsd: 50_000, reserveUsd: 1_000, change1h: -95, change6h: -95, change24h: -95, createdAt: new Date(now - h).toISOString() }),
];
const allDeadDog = buildNarrativeBoard(allDeadPools).find((n) => n.name === "Dog");
check("All-dead narrative: top_losers is empty and top_loser is an em dash", allDeadDog.top_losers.length === 0 && allDeadDog.top_loser === "\u2014");
check("All-dead narrative: top_gainers is empty and top_gainer is none", allDeadDog.top_gainers.length === 0 && allDeadDog.top_gainer === "none");
check("All-dead narrative: tokens still counts the dead tokens", allDeadDog.tokens === 2);

// --- Ambiguous symbols: two different mints, same symbol ---
// Live: TRUMP GPtR… (+0.0% 1h) vs TRUMP 6p6x… (-1.2% 1h), NEURALESE
// 92rC… vs BCet…, TPC 9VGK… vs 2kMG…. They are different tokens and
// must not look identical in the top lists: the duplicated symbol
// gets a short-CA suffix (first 4 chars of its real mint).
const ambPools = [
  pool({ tokenAddress: "GPtR11111111111111111111111111111111", poolAddress: "addrAmb1", tokenName: "Trump Dog", tokenSymbol: "TRUMP", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "6p6x22222222222222222222222222222222", poolAddress: "addrAmb2", tokenName: "Official Trump Dog", tokenSymbol: "TRUMP", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -1.2, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "ambGain1", poolAddress: "addrAmb3", tokenName: "Gain Dog", tokenSymbol: "GAINER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 10, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
];
const ambDog = buildNarrativeBoard(ambPools).find((n) => n.name === "Dog");
// One symbol per row (new rule, supersedes the old short-CA-suffix
// expectation): TRUMP +0.0% (gainer) vs TRUMP -1.2% (loser) must
// appear only once in the row, on the more extreme side in absolute
// terms, i.e. as the loser at -1.2%. The gainer TRUMP is dropped
// from the top lists (it still counts in tokens / Change).
const ambSymbols = [...ambDog.top_gainers, ...ambDog.top_losers].map((t) => t.token);
check("Duplicate symbol: TRUMP appears only once across gainers and losers", ambSymbols.filter((t) => t === "TRUMP").length === 1);
check("Duplicate symbol: the kept TRUMP is the loser at -1.2%", ambDog.top_losers.some((l) => l.token === "TRUMP" && l.change1h === -1.2) && !ambDog.top_gainers.some((g) => g.token === "TRUMP"));
check("Duplicate symbol: kept TRUMP carries its tokenName", ambDog.top_losers.find((l) => l.token === "TRUMP")?.tokenName === "Official Trump Dog");
check("Duplicate symbol: GAINER is still the top gainer", ambDog.top_gainer.startsWith("GAINER"));

// --- Duplicate symbols, same side: KFK twice in gainers, bonk twice in losers ---
// Live 2026-12-09 17:54 UTC: Cat gainers KFK +133.4% (BABC) and
// KFK +111.3% (3GKb); Dog losers bonk -23.8% (ikkk) and bonk -20.3%
// (GdFo). After the fix each symbol appears at most once per row,
// the more extreme entry is kept, and the side is backfilled with
// the next distinct symbol so it can still show 3 entries.
const kfkPools = [
  pool({ tokenAddress: "BABC11111111111111111111111111111111", poolAddress: "addrKfk1", tokenName: "KFK Cat", tokenSymbol: "KFK", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 133.4, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "3GKb22222222222222222222222222222222", poolAddress: "addrKfk2", tokenName: "KFK Cat Two", tokenSymbol: "KFK", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 111.3, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "kfkOther1", poolAddress: "addrKfk3", tokenName: "Other Cat", tokenSymbol: "OTHER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 50, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "kfkOther2", poolAddress: "addrKfk4", tokenName: "Other Two Cat", tokenSymbol: "OTHER2", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 20, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "kfkLose1", poolAddress: "addrKfk5", tokenName: "Lose Cat", tokenSymbol: "LOSECAT", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -10, change6h: -5, change24h: -5, createdAt: new Date(now - h).toISOString() }),
];
const kfkCat = buildNarrativeBoard(kfkPools).find((n) => n.name === "Cat");
check("KFK appears only once in Cat top gainers", kfkCat.top_gainers.filter((g) => g.token === "KFK").length === 1);
check("KFK kept is the +133.4% entry, not +111.3%", kfkCat.top_gainers.find((g) => g.token === "KFK")?.change1h === 133.4);
check("KFK gainers are KFK and OTHER only (no backfill from the losers list)", kfkCat.top_gainers.map((g) => g.token).join(",") === "KFK,OTHER");
check("KFK still counts in tokens (5 distinct tokens)", kfkCat.tokens === 5);

const bonkPools = [
  pool({ tokenAddress: "ikkk11111111111111111111111111111111", poolAddress: "addrBonk1", tokenName: "Bonk Dog", tokenSymbol: "bonk", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -23.8, change6h: -10, change24h: -10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "GdFo22222222222222222222222222222222", poolAddress: "addrBonk2", tokenName: "Bonk Dog Two", tokenSymbol: "bonk", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -20.3, change6h: -10, change24h: -10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "bonkGain1", poolAddress: "addrBonk3", tokenName: "Gain Dog", tokenSymbol: "GAINER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 30, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "bonkLose1", poolAddress: "addrBonk4", tokenName: "Lose Dog", tokenSymbol: "LOSE1", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -5, change6h: -5, change24h: -5, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "bonkLose2", poolAddress: "addrBonk5", tokenName: "Lose Two Dog", tokenSymbol: "LOSE2", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -2, change6h: -5, change24h: -5, createdAt: new Date(now - h).toISOString() }),
];
const bonkDog = buildNarrativeBoard(bonkPools).find((n) => n.name === "Dog");
check("bonk appears only once in Dog top losers", bonkDog.top_losers.filter((l) => l.token.toLowerCase() === "bonk").length === 1);
check("bonk kept is the -23.8% entry, not -20.3%", bonkDog.top_losers.find((l) => l.token.toLowerCase() === "bonk")?.change1h === -23.8);
check("bonk losers are bonk and LOSE1 only (no backfill from the gainers list)", bonkDog.top_losers.map((l) => l.token.toLowerCase()).join(",") === "bonk,lose1");

// --- Flat 0% tokens are never top gainers (screenshot, 09 Dec) ---
// Live: Cat Pluto +0.0%, AI ACT:A +0.0%, Political ELONHOUSE and
// BO +0.0%, Celebrity Starhog +0.0%. A token at exactly 0.0% in
// 1h is flat, not gaining. Gainers must be change1h > 0 only, with
// no backfill from 0% or negative tokens to reach 3.
const { buildNarrativeTokens } = require("./aggregate");
const flatPools = [
  pool({ tokenAddress: "flatGain1", poolAddress: "addrFlat1", tokenName: "Gain Dog", tokenSymbol: "GAINER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 20, change6h: 10, change24h: 20, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "flatGain2", poolAddress: "addrFlat2", tokenName: "Gain Two Dog", tokenSymbol: "GAINER2", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 5, change6h: 5, change24h: 5, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "flatZero", poolAddress: "addrFlat3", tokenName: "Flat Dog", tokenSymbol: "FLAT", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "flatLose", poolAddress: "addrFlat4", tokenName: "Lose Dog", tokenSymbol: "LOSER", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -10, change6h: -5, change24h: -10, createdAt: new Date(now - h).toISOString() }),
];
const flatDog = buildNarrativeBoard(flatPools).find((n) => n.name === "Dog");
check("Flat 0%: top gainers are +20% and +5% only, never the 0% token", flatDog.top_gainers.map((g) => g.token).join(",") === "GAINER,GAINER2");
check("Flat 0%: FLAT token is never a top gainer", !flatDog.top_gainers.some((g) => g.token === "FLAT"));
check("Flat 0%: no backfill with the 0% or -10% token to reach 3", flatDog.top_gainers.length === 2);
// All flat or negative: no gainers at all, top_gainer is "none".
const allFlatPools = [
  pool({ tokenAddress: "afZero", poolAddress: "addrAf1", tokenName: "Flat Dog", tokenSymbol: "FLAT", fdvUsd: 50_000, reserveUsd: 5_000, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "afNeg", poolAddress: "addrAf2", tokenName: "Down Dog", tokenSymbol: "DOWN", fdvUsd: 50_000, reserveUsd: 5_000, change1h: -10, change6h: -5, change24h: -10, createdAt: new Date(now - h).toISOString() }),
];
const allFlatDog = buildNarrativeBoard(allFlatPools).find((n) => n.name === "Dog");
check("All flat/negative: top_gainers is empty and top_gainer is none", allFlatDog.top_gainers.length === 0 && allFlatDog.top_gainer === "none");
// Launchpad League: the same >0 rule. A 0% token is not a gainer there either.
const flatLeague = buildLaunchpadLeague(flatPools, now).rows.find((r) => r.id === "pump-fun");
check("Launchpad flat 0%: top gainers are +20% and +5% only", flatLeague.top_gainers.map((g) => g.token).join(",") === "GAINER,GAINER2");

// --- Flat Narrative Board: one row per token, top 20 gainers ---
// HDG +237.3% and TWO +237.3% look identical in the screenshot but
// are different addresses: both are legitimate separate gainers and
// must NOT be merged. A 0.0% Cat token (Pluto) and a dead token
// (-99%) must not appear. Each row carries its narrative, price,
// FDV and liquidity, and the list is sorted hottest first.
const flatBoardPools = [
  pool({ tokenAddress: "87o6QRRW1111111111111111111111111111", poolAddress: "addrHdg", tokenName: "HDG Token", tokenSymbol: "HDG", fdvUsd: 100_000, reserveUsd: 20_000, priceUsd: 0.001, change1h: 237.3, change6h: 100, change24h: 100, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "7jHGjfwe2222222222222222222222222222", poolAddress: "addrTwo", tokenName: "TWO Token", tokenSymbol: "TWO", fdvUsd: 90_000, reserveUsd: 18_000, priceUsd: 0.002, change1h: 237.3, change6h: 100, change24h: 100, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "kitty1111111111111111111111111111111", poolAddress: "addrKitty", tokenName: "kittylick Cat", tokenSymbol: "kittylick", fdvUsd: 80_000, reserveUsd: 16_000, priceUsd: 0.003, change1h: 337.9, change6h: 100, change24h: 100, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "pluto111111111111111111111111111111", poolAddress: "addrPluto", tokenName: "Pluto Cat", tokenSymbol: "Pluto", fdvUsd: 70_000, reserveUsd: 14_000, priceUsd: 0.004, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "dead1111111111111111111111111111111", poolAddress: "addrDeadFlat", tokenName: "Dead Dog", tokenSymbol: "DEAD", fdvUsd: 60_000, reserveUsd: 12_000, priceUsd: 0.005, change1h: -99, change6h: -99, change24h: -99, createdAt: new Date(now - h).toISOString() }),
];
const flatRows = buildNarrativeTokens(flatBoardPools);
check("Flat board: 3 rows, one per positive token", flatRows.length === 3);
check("Flat board: sorted hottest first, kittylick +337.9% first", flatRows[0].token === "kittylick" && flatRows[0].change1h === 337.9);
check("Flat board: HDG and TWO both kept, identical +237.3% but different addresses", flatRows.filter((r) => r.token === "HDG" || r.token === "TWO").length === 2);
check("Flat board: flat Pluto +0.0% is not a row", !flatRows.some((r) => r.token === "Pluto"));
check("Flat board: dead DEAD -99% is not a row", !flatRows.some((r) => r.token === "DEAD"));
check("Flat board: Cat row carries its narrative and its price / FDV / liquidity", flatRows[0].narrative === "Cat" && flatRows[0].price === 0.003 && flatRows[0].fdv === 80_000 && flatRows[0].liquidity === 16_000);
check("Flat board: every row carries a real Age from pool createdAt (1h ago)", flatRows.every((r) => r.age === "1h"));
check("Flat board: every row has a real contract address", flatRows.every((r) => /^[A-Za-z0-9]{32,44}$/.test(r.tokenAddress)));
check("Flat board: at most 20 rows", buildNarrativeTokens([...Array(25)].map((_, i) => pool({ tokenAddress: `t${i}111111111111111111111111111111`, poolAddress: `addrT${i}`, tokenName: `Token Dog ${i}`, tokenSymbol: `TOK${i}`, fdvUsd: 10_000, reserveUsd: 1_000, change1h: 100 - i, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }))).length === 20);

// --- Flat Launchpad League: one row per token, top 20 gainers ---
// Same rules as the flat Narrative Board, with the launchpad as a
// column next to the token. No tokens grouped into one launchpad
// row, no top gainers crunched together in one cell.
const { buildLaunchpadTokens, buildLaunchpadTokensByLaunchpad } = require("./aggregate");
const lpFlatPools = [
  pool({ tokenAddress: "lpPump111111111111111111111111111111", poolAddress: "addrLp1", tokenName: "Pump Dog", tokenSymbol: "PUMPDOG", fdvUsd: 50_000, reserveUsd: 5_000, priceUsd: 0.001, change1h: 120, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "lpLab1111111111111111111111111111111", poolAddress: "addrLp2", tokenName: "Lab Cat", tokenSymbol: "LABCAT", dexId: "raydium-launchlab", fdvUsd: 40_000, reserveUsd: 4_000, priceUsd: 0.002, change1h: 60, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "lpBonk11111111111111111111111111111", poolAddress: "addrLp3", tokenName: "Bonk Food", tokenSymbol: "BONKFOOD", dexId: "letsbonk-fun", fdvUsd: 30_000, reserveUsd: 3_000, priceUsd: 0.003, change1h: 0, change6h: 0, change24h: 0, createdAt: new Date(now - h).toISOString() }),
  pool({ tokenAddress: "lpDead11111111111111111111111111111", poolAddress: "addrLp4", tokenName: "Dead Dog", tokenSymbol: "DEADLP", fdvUsd: 20_000, reserveUsd: 2_000, priceUsd: 0.004, change1h: -99, change6h: -99, change24h: -99, createdAt: new Date(now - h).toISOString() }),
];
const lpRows = buildLaunchpadTokens(lpFlatPools);
check("Flat Launchpad League: 2 rows, one per positive token", lpRows.length === 2);
check("Flat Launchpad League: sorted hottest first, PUMPDOG +120% first", lpRows[0].token === "PUMPDOG" && lpRows[0].change1h === 120);
check("Flat Launchpad League: each row carries its launchpad", lpRows[0].launchpad === "pump-fun" && lpRows[0].launchpad_label === "Pump.fun" && lpRows[1].launchpad === "raydium-launchlab" && lpRows[1].launchpad_label === "Launchlab");
check("Flat Launchpad League: flat 0% and dead tokens are not rows", !lpRows.some((r) => r.token === "BONKFOOD" || r.token === "DEADLP"));
check("Flat Launchpad League: every row has a real contract address", lpRows.every((r) => /^[A-Za-z0-9]{32,44}$/.test(r.tokenAddress)));
check("Flat Launchpad League: at most 20 rows", buildLaunchpadTokens([...Array(25)].map((_, i) => pool({ tokenAddress: `lp${i}11111111111111111111111111111`, poolAddress: `addrLpT${i}`, tokenName: `Token Dog ${i}`, tokenSymbol: `LPT${i}`, fdvUsd: 10_000, reserveUsd: 1_000, change1h: 100 - i, change6h: 10, change24h: 10, createdAt: new Date(now - h).toISOString() }))).length === 20);
const lpByLp = buildLaunchpadTokensByLaunchpad(lpFlatPools);
check("Flat Launchpad League per launchpad: pump-fun has only PUMPDOG", lpByLp["pump-fun"].length === 1 && lpByLp["pump-fun"][0].token === "PUMPDOG");
check("Flat Launchpad League per launchpad: launchlab has only LABCAT", lpByLp["raydium-launchlab"].length === 1 && lpByLp["raydium-launchlab"][0].token === "LABCAT");
check("Flat Launchpad League per launchpad: letsbonk-fun empty, its only token is flat 0%", lpByLp["letsbonk-fun"].length === 0);


console.log(`Stage 7 test: ${failures} failures.`);
if (failures) process.exit(1);

// 2026-12-10 review fixes: capped 1h and missing liquidity flags
// travel from the pool through the boards, so the frontend can show
// ">10,000%" and "—" instead of a fake precise figure / fake $0.00.
const cappedPool = pool({ tokenAddress: "cap1h11111111111111111111111111111111", tokenName: "Cap One", tokenSymbol: "CAP1H", fdvUsd: 50_000, reserveUsd: 1_000, change1h: 4_196_841, change6h: 10, change24h: 10 });
const cappedBonding = buildBondingRadar([cappedPool], now);
check("Bonding row carries unreliable1h for a +4,196,841% 1h move",
  cappedBonding[0]?.unreliable1h === true && cappedBonding[0]?.change_1h === 10_000);
const noReservePool = pool({ tokenAddress: "nores11111111111111111111111111111111", tokenName: "No Reserve", tokenSymbol: "NORES", fdvUsd: 50_000, reserveUsd: 0, reserveKnown: false, change1h: 50, change6h: 10, change24h: 10 });
const noReserveTokens = buildNarrativeTokens([noReservePool], 20, now);
check("Narrative token carries liquidityKnown false when reserve was missing",
  noReserveTokens[0]?.liquidityKnown === false);
const realZeroPool = pool({ tokenAddress: "real011111111111111111111111111111111", tokenName: "Real Zero", tokenSymbol: "REAL0", fdvUsd: 50_000, reserveUsd: 0, reserveKnown: true, change1h: 50, change6h: 10, change24h: 10 });
const realZeroTokens = buildNarrativeTokens([realZeroPool], 20, now);
check("Narrative token carries liquidityKnown true when reserve was a real 0",
  realZeroTokens[0]?.liquidityKnown === true);
