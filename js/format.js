// format.js - small helpers only, no DOM work here.
(() => {
  // Missing is "—", never a fake $0.00: a null / undefined value means
  // CoinGecko did not report it, a real 0 stays $0.00.
  const fmtUsd = (n) => {
    if (n === null || n === undefined) return "—";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
    return `${sign}$${abs.toFixed(2)}`;
  };

  // Signed dollars keep the $ sign: "-$9,420", not "-9,420".
  const fmtSignedUsd = (n) => {
    if (n === null || n === undefined) return "—";
    return `${n >= 0 ? "+" : "-"}${fmtUsd(Math.abs(n))}`;
  };

  const fmtPct = (n) => {
    if (n === null || n === undefined) return "0.0%";
    return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
  };

  const fmtPrice = (n) => {
    if (n === null || n === undefined) return "$0";
    if (n < 0.001) return `$${n.toFixed(8)}`;
    return `$${n.toFixed(4)}`;
  };

  // A 1h change capped at +10,000% is not a precise figure: the real
  // CoinGecko value was over +10,000%, so show ">10,000%", never
  // exactly "+10000.0%" presented as a real move.
  const fmtCappedPct = (n, unreliable) => (unreliable ? ">10,000%" : fmtPct(n));

  const pctClass = (n) => (n >= 0 ? "gain" : "loss");

  window.MNR ??= {};
  window.MNR.format = { fmtUsd, fmtSignedUsd, fmtPct, fmtCappedPct, fmtPrice, pctClass };
})();
