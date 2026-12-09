// backend/test-empty-snapshot.js - No hard-coded data test.
// The empty error snapshot must have empty boards, the three
// launchpads listed with 0 tokens, biggest loser null, and no
// invented token names or numbers. Run: node backend/test-empty-snapshot.js
const { buildEmptySnapshot } = require("./snapshot");

let failures = 0;
const check = (label, ok) => { if (!ok) { failures += 1; console.log(`FAIL ${label}`); } };

const snap = buildEmptySnapshot("Live data unavailable (test), no data to show.");
check("source is error", snap.source === "error");
check("narratives empty", Array.isArray(snap.narratives) && snap.narratives.length === 0);
check("flat narratives_tokens empty", Array.isArray(snap.narratives_tokens) && snap.narratives_tokens.length === 0);
check("flat narrativesTokensByLaunchpad empty", snap.narrativesTokensByLaunchpad && Object.values(snap.narrativesTokensByLaunchpad).every((list) => Array.isArray(list) && list.length === 0));
check("flat launchpad_tokens empty", Array.isArray(snap.launchpad_tokens) && snap.launchpad_tokens.length === 0);
check("flat launchpadTokensByLaunchpad empty", snap.launchpadTokensByLaunchpad && Object.values(snap.launchpadTokensByLaunchpad).every((list) => Array.isArray(list) && list.length === 0));
check("bonding empty", Array.isArray(snap.bonding) && snap.bonding.length === 0);
check("rugs empty", Array.isArray(snap.rugs) && snap.rugs.length === 0);
check("launchpads are the 3 in scope, 0 tokens each",
  snap.launchpads.length === 3
  && snap.launchpads.map((r) => r.id).join(",") === "pump-fun,raydium-launchlab,letsbonk-fun"
  && snap.launchpads.every((r) => r.tokens_7d === 0 && r.tokens_total === 0 && r.top_gainer === "none" && r.top_loser === "none"));
check("biggest loser null", snap.biggestLoser === null);
check("poolCount 0", snap.poolCount === 0);
check("error message present", typeof snap.error === "string" && snap.error.length > 0);
check("no invented token in JSON", !/FAKEDOG|FAKECAT|FAKEPUP|FAKERUG|FAKEFADE|PLACEHOLDER/i.test(JSON.stringify(snap)));

console.log(`Empty snapshot test: ${failures} failures.`);
if (failures) process.exit(1);
