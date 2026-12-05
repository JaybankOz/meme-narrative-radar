// format.js - small helpers only, no DOM work here.
(() => {
  const fmtUsd = (n) => {
    if (n === null || n === undefined) return "$0";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
    return `${sign}$${abs.toFixed(2)}`;
  };

  const fmtSignedUsd = (n) => {
    if (n === null || n === undefined) return "$0";
    return `${n >= 0 ? "+" : "-"}${fmtUsd(Math.abs(n)).slice(1)}`;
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

  const pctClass = (n) => (n >= 0 ? "gain" : "loss");

  window.MNR ??= {};
  window.MNR.format = { fmtUsd, fmtSignedUsd, fmtPct, fmtPrice, pctClass };
})();
