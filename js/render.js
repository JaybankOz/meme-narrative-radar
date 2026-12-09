// render.js - builds table rows from data. No event wiring here.
(() => {
  const F = window.MNR.format;

  const tokenCell = (token) =>
    `<button type="button" class="token-btn" data-token="${token}">${token}</button>`;

  const parsePct = (s) => {
    const m = String(s ?? "").match(/([+-]?\d+(?:\.\d+)?)%/);
    return m ? parseFloat(m[1]) : 0;
  };

  const parseAge = (s) => {
    const m = String(s ?? "").match(/^(\d+(?:\.\d+)?)\s*(m|h|d)$/);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    return m[2] === "m" ? n : m[2] === "h" ? n * 60 : n * 1440;
  };

  const sortRows = (rows, sort, valueFn) => {
    if (!sort?.key) return rows;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = valueFn(a, sort.key);
      const vb = valueFn(b, sort.key);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  };

  const renderNarratives = (data, timeframe, sort = { key: "change", dir: "desc" }) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const dollarKey = timeframe === "1h" ? "dollar_1h" : timeframe === "6h" ? "dollar_6h" : "dollar_24h";
    const rows = sortRows(data.narratives, sort, (r, k) => {
      if (k === "change") return r[key];
      if (k === "dollar") return r[dollarKey];
      if (k === "name") return r.name;
      if (k === "tokens") return r.tokens;
      if (k === "top_gainer") return parsePct(r.top_gainer);
      if (k === "top_loser") return parsePct(r.top_loser);
      return r[k];
    });
    return rows
      .map(
        (r) => `<tr><td>${r.name}</td>` +
          `<td class="${F.pctClass(r[key])}">${F.fmtPct(r[key])}</td>` +
          `<td class="${F.pctClass(r[dollarKey])}">${F.fmtSignedUsd(r[dollarKey])}</td>` +
          `<td>${r.tokens}</td><td>${r.top_gainer}</td><td>${r.top_loser}</td></tr>`
      )
      .join("");
  };

  const renderBonding = (data, timeframe, launchpad, sort) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const filtered = data.bonding.filter((r) => launchpad === "all" || r.launchpad === launchpad);
    const rows = sortRows(filtered, sort ?? { key, dir: "desc" }, (r, k) => {
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      if (k === "age") return parseAge(r.age);
      return r[k];
    });
    if (!rows.length) return `<tr><td colspan="11">No tokens for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td>${F.fmtPrice(r.price)}</td>` +
          `<td>${F.fmtUsd(r.fdv)}</td>` +
          `<td>${F.fmtUsd(r.liquidity)}</td>` +
          `<td class="${F.pctClass(r.change_1h)}${timeframe === "1h" ? " active-col" : ""}">${F.fmtPct(r.change_1h)}</td>` +
          `<td class="${F.pctClass(r.change_6h)}${timeframe === "6h" ? " active-col" : ""}">${F.fmtPct(r.change_6h)}</td>` +
          `<td class="${F.pctClass(r.change_24h)}${timeframe === "24h" ? " active-col" : ""}">${F.fmtPct(r.change_24h)}</td>` +
          `<td>${F.fmtUsd(r.volume_24h)}</td>` +
          `<td>${r.bonding_progress.toFixed(1)}% to graduation</td>` +
          `<td>${r.age}</td></tr>`
      )
      .join("");
  };

  const renderLaunchpads = (data, timeframe, sort = { key: "change", dir: "desc" }) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const fdvKey = timeframe === "1h" ? "fdv_change_1h" : timeframe === "6h" ? "fdv_change_6h" : "fdv_change_24h";
    const rows = sortRows(data.launchpads, sort, (r, k) => {
      if (k === "change") return r[key];
      if (k === "fdv_change") return r[fdvKey];
      if (k === "label") return r.label;
      if (k === "tokens_7d") return r.tokens_7d;
      if (k === "top_gainer") return parsePct(r.top_gainer);
      if (k === "top_loser") return parsePct(r.top_loser);
      return r[k];
    });
    return rows
      .map(
        (r) => `<tr><td>${r.label}</td>` +
          `<td class="${F.pctClass(r[key])}">${F.fmtPct(r[key])}</td>` +
          `<td class="${F.pctClass(r[fdvKey])}">${F.fmtSignedUsd(r[fdvKey])}</td>` +
          `<td>${r.tokens_7d.toLocaleString("en-US")}</td><td>${r.top_gainer}</td><td>${r.top_loser}</td></tr>`
      )
      .join("");
  };

  const renderRugs = (data, timeframe, launchpad, sort = { key: "down", dir: "asc" }) => {
    const key = timeframe === "1h" ? "down_1h" : timeframe === "6h" ? "down_6h" : "down_24h";
    const filtered = data.rugs.filter((r) => launchpad === "all" || r.launchpad === launchpad);
    const rows = sortRows(filtered, sort, (r, k) => {
      if (k === "down") return r[key];
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      return r[k];
    });
    if (!rows.length) return `<tr><td colspan="7">No suspected rugs for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td class="loss">${F.fmtPct(r[key])}</td>` +
          `<td>${F.fmtUsd(r.value_destroyed)}</td>` +
          `<td>${F.fmtUsd(r.liquidity_pulled)}</td>` +
          `<td class="loss">${F.fmtPct(r.liquidity_down)}</td>` +
          `<td class="high-risk">${r.risk}${r.history ? ` — ${r.history}` : ""}</td></tr>`
      )
      .join("");
  };

  window.MNR.render = {
    narratives: renderNarratives,
    bonding: renderBonding,
    launchpads: renderLaunchpads,
    rugs: renderRugs,
    tokenCell,
  };
})();
