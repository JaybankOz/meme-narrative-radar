// tagging.js - Stage 6. Narrative and launchpad tagging, tested on its own.
// No CoinGecko calls here, no rendering, no maths. Pure functions.
//
// Narrative rule: CoinGecko categories first, then keyword rules on
// name + symbol, first match in the list order below wins. No match
// returns "Other", never a guess.
// Launchpad rule: dex id only, from CoinGecko. LetsBonk is its own
// row and is NEVER merged into Launchlab. Anything else is "Other"
// and is out of scope for the Launchpad League.
// Expanded 09 Dec: more animal breeds, meme names and category words, so
// fewer real meme tokens fall into Other. Short keywords (<=3 letters)
// are matched on word boundaries only, so "ai" never matches "said"
// and "act" never matches "action". "Other" is still allowed: a token
// with no narrative keyword is Other, never a guess.
const NARRATIVE_RULES = [
  { name: "Dog", keywords: ["dog", "doge", "doggo", "shib", "inu", "pup", "puppy", "woof", "akita", "husky", "corgi", "bonk", "wif", "poppy", "chihuahua", "poodle", "pug", "beagle", "bulldog", "labrador", "retriever", "shepherd", "rottweiler", "doberman", "dachshund", "terrier", "spaniel", "mastiff", "wolf"] },
  { name: "Cat", keywords: ["cat", "kitty", "kitten", "meow", "purr", "neko", "popcat", "mew", "garfield", "tabby", "siamese", "persian", "whisker", "miao", "nyan", "tomcat", "felix"] },
  { name: "Frog", keywords: ["frog", "pepe", "toad", "ribbit", "kek", "brett", "hoppy"] },
  { name: "AI", keywords: ["ai", "gpt", "bot", "robot", "neural", "agent", "llm", "machine", "chat", "act", "compute", "singularity", "virtual", "cyber", "aixbt", "goat"] },
  { name: "Political", keywords: ["trump", "biden", "maga", "president", "election", "vote", "senate", "congress", "politic", "kamala", "elon", "obama", "putin", "democrat", "republican", "senator", "governor", "parliament", "minister"] },
  { name: "Celebrity", keywords: ["celebrity", "star", "famous", "influencer", "taylor", "kanye", "bieber", "ronaldo", "messi", "kardashian", "swift", "drake", "eminem", "beyonce", "rihanna", "cristiano", "neymar", "lebron"] },
  { name: "Sports", keywords: ["sport", "football", "soccer", "basket", "baseball", "tennis", "golf", "champion", "league", "nfl", "nba", "goal", "match", "tournament", "olympic", "marathon", "boxing", "ufc", "fifa"] },
  { name: "Food", keywords: ["food", "pizza", "burger", "taco", "sushi", "ramen", "coffee", "beer", "cake", "banana", "cheese", "donut", "pancake", "waffle", "noodle", "pasta", "steak", "chicken", "honey", "candy", "chocolate", "popcorn", "bacon"] },
];

const CATEGORY_MAP = {
  "dog-themed": "Dog",
  "dog": "Dog",
  "cat-themed": "Cat",
  "cat": "Cat",
  "frog-themed": "Frog",
  "frog": "Frog",
  "artificial-intelligence": "AI",
  "ai": "AI",
  "political": "Political",
  "politics": "Political",
  "celebrity": "Celebrity",
  "sports": "Sports",
  "sport": "Sports",
  "food": "Food",
  "food-and-drink": "Food",
};

const LAUNCHPADS = {
  "pump-fun": { id: "pump-fun", label: "Pump.fun" },
  "raydium-launchlab": { id: "raydium-launchlab", label: "Launchlab" },
  "letsbonk-fun": { id: "letsbonk-fun", label: "LetsBonk (letsbonk-fun)" },
};

const tagNarrative = (name = "", symbol = "", categories = []) => {
  for (const category of categories ?? []) {
    const mapped = CATEGORY_MAP[String(category).toLowerCase()];
    if (mapped) return mapped;
  }
  const text = `${name} ${symbol}`.toLowerCase();
  // Word-ish match: "ai" must match as a word or token, not inside "said".
  // Keywords are matched on the combined text with boundaries where
  // the keyword is short (2-3 letters), otherwise substring is fine.
  for (const { name: narrative, keywords } of NARRATIVE_RULES) {
    for (const keyword of keywords) {
      const pattern = keyword.length <= 3
        ? new RegExp(`(^|[^a-z])${keyword}([^a-z]|$)`)
        : new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (pattern.test(text)) return narrative;
    }
  }
  return "Other";
};

const tagLaunchpad = (dexId = "", pool = {}) => {
  const id = String(dexId ?? "").toLowerCase();
  if (LAUNCHPADS[id]) return { ...LAUNCHPADS[id], inferred: false };
  // Inference: Pump.fun mint addresses end in "pump". Mark it inferred.
  const tokenAddress = pool.tokenAddress ?? pool.token_address ?? "";
  if (String(tokenAddress).toLowerCase().endsWith("pump")) {
    return { ...LAUNCHPADS["pump-fun"], inferred: true };
  }
  return { id: "other", label: "Other", inferred: false };
};

module.exports = { NARRATIVE_RULES, LAUNCHPADS, tagNarrative, tagLaunchpad };
