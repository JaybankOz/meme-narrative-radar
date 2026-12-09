// backend/test-tagging.js - Stage 6 test. Run: node backend/test-tagging.js
// At least 20 narrative examples and 5 launchpad examples.
const { tagNarrative, tagLaunchpad } = require("./tagging");

const narrativeCases = [
  ["Dogecoin", "DOGE", [], "Dog"],
  ["Shiba Puppy", "PUP", [], "Dog"],
  ["Bonk", "BONK", [], "Dog"],
  ["Popcat", "POPCAT", [], "Cat"],
  ["Kitty Meow", "MEOW", [], "Cat"],
  ["Pepe Frog", "PEPE", [], "Frog"],
  ["AI Agent Bot", "AIBOT", [], "AI"],
  ["GPT Trader", "GPT", [], "AI"],
  ["Trump Coin", "TRUMP", [], "Political"],
  ["MAGA Vote", "MAGA", [], "Political"],
  ["Taylor Star", "TAYLOR", [], "Celebrity"],
  ["Football League", "FOOT", [], "Sports"],
  ["Pizza Token", "PIZZA", [], "Food"],
  ["Sushi Ramen", "SUSHI", [], "Food"],
  ["Quantum Flux", "QFLUX", [], "Other"],
  ["Zebra", "ZEBRA", [], "Other"],
  ["Said Coin", "SAID", [], "Other"], // "ai" inside "said" must not tag AI
  ["Dog AI", "DOGAI", [], "Dog"], // first rule in list order wins
  ["Mystery", "MYS", ["dog-themed"], "Dog"], // category wins
  ["Mystery", "MYS", ["cat-themed"], "Cat"],
  ["Mystery", "MYS", ["artificial-intelligence"], "AI"],
  ["Husky Inu", "HUSKY", [], "Dog"],
  // Live tokens seen on the site 09 Dec.
  ["Justice For Poppy", "POPPY", [], "Dog"],
  ["Act I", "ACT", [], "AI"],
  ["ALM", "ALM", [], "Other"],
  ["SI", "SI", [], "Other"],
  ["QI", "QI", [], "Other"],
  ["mihao", "MIHAO", [], "Other"],
  ["LIANG", "LIANG", [], "Other"],
  // Expanded rules.
  ["Garfield", "GARFIELD", [], "Cat"],
  ["Hoppy Toad", "HOPPY", [], "Frog"],
  ["Brett Frog", "BRETT", [], "Frog"],
  ["AI Singularity", "SING", [], "AI"],
  ["Action Coin", "ACTION", [], "Other"], // "act" inside "action" must not tag AI
  ["Virtuals Agent", "VIRTUAL", [], "AI"],
  ["Obama Vote", "OBAMA", [], "Political"],
  ["Kardashian Star", "KARDASH", [], "Celebrity"],
  ["World Cup Goal", "GOAL", [], "Sports"],
  ["Donut Cake", "DONUT", [], "Food"],
  ["Chihuahua Pup", "CHIHUAHUA", [], "Dog"],
  ["Nyan Cat", "NYAN", [], "Cat"],
  ["Mystery", "MYS", ["frog-themed"], "Frog"],
  ["Mystery", "MYS", ["political"], "Political"],
  ["Mystery", "MYS", ["food-and-drink"], "Food"],
];

const launchpadCases = [
  ["pump-fun", {}, "Pump.fun", false],
  ["raydium-launchlab", {}, "Launchlab", false],
  ["letsbonk-fun", {}, "LetsBonk (letsbonk-fun)", false],
  ["pumpswap", {}, "Other", false], // graduated pool, out of scope for the League
  ["", { tokenAddress: "h649hRTwuLGWh68BzEq8EZqburVdLoiX8ckRcV3pump" }, "Pump.fun", true], // inferred, mint ends in "pump"
  ["raydium", {}, "Other", false],
];

let failures = 0;
for (const [name, symbol, categories, expected] of narrativeCases) {
  const got = tagNarrative(name, symbol, categories);
  if (got !== expected) { failures += 1; console.log(`FAIL narrative ${name} (${symbol}): got ${got}, expected ${expected}`); }
}
for (const [dexId, pool, expectedLabel, expectedInferred] of launchpadCases) {
  const got = tagLaunchpad(dexId, pool);
  if (got.label !== expectedLabel || got.inferred !== expectedInferred) {
    failures += 1;
    console.log(`FAIL launchpad ${dexId}: got ${JSON.stringify(got)}, expected ${expectedLabel} inferred=${expectedInferred}`);
  }
}
console.log(`Stage 6 test: ${narrativeCases.length} narrative cases, ${launchpadCases.length} launchpad cases, ${failures} failures.`);
if (failures) process.exit(1);
