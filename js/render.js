// render.js - builds table rows from data. No event wiring here.
(() => {
  const F = window.MNR.format;

  // Coin images come from CoinGecko data (image_url on the token),
  // not from CSS. If there is no image, or it fails to load, the
  // <img> is removed and only the token name / initial shows.
  // Never a fake logo, never a broken image icon.
  const escAttr = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const tokenCell = (token, imageUrl, address) => {
    const label = String(token ?? "");
    const initial = label.charAt(0).toUpperCase() || "?";
    const media = imageUrl
      ? `<img class="token-img" src="${escAttr(imageUrl)}" alt="" loading="lazy" onerror="this.remove()">`
      : `<span class="token-initial" aria-hidden="true">${initial}</span>`;
    // data-token is the contract address when we have one (the CA the
    // user can verify), otherwise the token symbol. data-token-address
    // always carries the CA when known.
    const key = address || label;
    const addrAttr = address ? ` data-token-address="${escAttr(address)}"` : "";
    return `<button type="button" class="token-btn" data-token="${escAttr(key)}"${addrAttr}><span class="token-cell-inner">${media}<span>${label}</span></span></button>`;
  };

  // Top gainers / top losers cell: up to 3 distinct tokens, each on
  // its own line, clickable when the backend supplied a real contract
  // address. Falls back to the single top_gainer / top_loser field
  // for rows built without the top_gainers / top_losers arrays.
  // A single-token narrative shows its token as gainer only and "—"
  // as loser, never the same token on both sides.
  const topCell = (row, kind) => {
    const list = kind === "gainer" ? row.top_gainers : row.top_losers;
    if (Array.isArray(list)) {
      if (!list.length) return kind === "loser" && row.top_gainer && row.top_gainer !== "none" ? "—" : "none";
      return list.map((entry) => {
        const label = entry.label ?? `${entry.token ?? ""} ${entry.change1h >= 0 ? "+" : ""}${Number(entry.change1h ?? 0).toFixed(1)}% (1h)`;
        if (!entry.tokenAddress) return escAttr(label);
        return tokenCell(label, entry.imageUrl, entry.tokenAddress);
      }).join("<br>");
    }
    const label = kind === "gainer" ? row.top_gainer : row.top_loser;
    const address = kind === "gainer" ? row.top_gainer_address : row.top_loser_address;
    const imageUrl = kind === "gainer" ? row.top_gainer_image : row.top_loser_image;
    if (!label || label === "none" || !address) return label ?? "none";
    return tokenCell(label, imageUrl, address);
  };

  // Pagination helper, reusable for any board. Returns the page slice
  // plus total / pages / clamped page, so the UI can show "Page X of Y".
  const paginateRows = (rows, page = 1, pageSize = 10) => {
    const size = [10, 20, 50].includes(pageSize) ? pageSize : 10;
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / size));
    const safePage = Math.min(Math.max(1, page || 1), pages);
    const start = (safePage - 1) * size;
    return { pageRows: rows.slice(start, start + size), total, pages, page: safePage, pageSize: size };
  };

  const bondingRows = (data, timeframe, launchpad, sort) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const filtered = (data.bonding ?? []).filter((r) => launchpad === "all" || r.launchpad === launchpad);
    return sortRows(filtered, sort ?? { key, dir: "desc" }, (r, k) => {
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      if (k === "age") return parseAge(r.age);
      return r[k];
    });
  };

  const bondingTotal = (data, launchpad) => (data.bonding ?? []).filter((r) => launchpad === "all" || r.launchpad === launchpad).length;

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

  const renderNarratives = (data, timeframe, sort = { key: "change", dir: "desc" }, launchpad = "all") => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const dollarKey = timeframe === "1h" ? "dollar_1h" : timeframe === "6h" ? "dollar_6h" : "dollar_24h";
    // Per-launchpad board when the backend supplied one; "all" (or a
    // snapshot without the map) falls back to the overall board.
    const list = launchpad !== "all" && data.narrativesByLaunchpad?.[launchpad]
      ? data.narrativesByLaunchpad[launchpad]
      : data.narratives;
    if (!list?.length) return `<tr><td colspan="6">No tokens for this launchpad yet.</td></tr>`;
    const rows = sortRows(list, sort, (r, k) => {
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
        (r) => `<tr><td>${r.name}</td><td>${topCell(r, "gainer")}</td><td>${topCell(r, "loser")}</td>` +
          `<td data-flash-key="narr:${r.name}:change" class="${F.pctClass(r[key])}">${F.fmtPct(r[key])}</td>` +
          `<td data-flash-key="narr:${r.name}:dollar" class="${F.pctClass(r[dollarKey])}">${F.fmtSignedUsd(r[dollarKey])}</td>` +
          `<td>${r.tokens}</td></tr>`
      )
      .join("");
  };

  const renderBonding = (data, timeframe, launchpad, sort, pagination) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const rows = pagination
      ? paginateRows(bondingRows(data, timeframe, launchpad, sort), pagination.page, pagination.pageSize).pageRows
      : bondingRows(data, timeframe, launchpad, sort);
    if (!rows.length) return `<tr><td colspan="11">No tokens for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:price">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:fdv">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:liquidity">${F.fmtUsd(r.liquidity)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:change_1h" class="${F.pctClass(r.change_1h)}${timeframe === "1h" ? " active-col" : ""}">${F.fmtPct(r.change_1h)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:change_6h" class="${F.pctClass(r.change_6h)}${timeframe === "6h" ? " active-col" : ""}">${F.fmtPct(r.change_6h)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:change_24h" class="${F.pctClass(r.change_24h)}${timeframe === "24h" ? " active-col" : ""}">${F.fmtPct(r.change_24h)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:volume_24h" class="col-volume">${F.fmtUsd(r.volume_24h)}</td>` +
          `<td>${r.bonding_progress.toFixed(1)}% to graduation</td>` +
          `<td class="col-age">${r.age}</td></tr>`
      )
      .join("");
  };

  const renderLaunchpads = (data, timeframe, sort = { key: "change", dir: "desc" }) => {
    const key = timeframe === "1h" ? "change_1h" : timeframe === "6h" ? "change_6h" : "change_24h";
    const fdvKey = timeframe === "1h" ? "fdv_change_1h" : timeframe === "6h" ? "fdv_change_6h" : "fdv_change_24h";
    if (!data.launchpads?.length) return `<tr><td colspan="6">No live data yet.</td></tr>`;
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
        (r) => `<tr><td>${r.label}</td><td>${topCell(r, "gainer")}</td><td>${topCell(r, "loser")}</td>` +
          `<td data-flash-key="lp:${r.id}:change" class="${F.pctClass(r[key])}">${F.fmtPct(r[key])}</td>` +
          `<td data-flash-key="lp:${r.id}:fdv_change" class="${F.pctClass(r[fdvKey])}">${F.fmtSignedUsd(r[fdvKey])}</td>` +
          `<td>${r.tokens_7d.toLocaleString("en-US")}</td></tr>`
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
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td class="loss">${F.fmtPct(r[key])}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:value_destroyed">${F.fmtUsd(r.value_destroyed)}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:liquidity_pulled">${F.fmtUsd(r.liquidity_pulled)}</td>` +
          `<td class="loss">${F.fmtPct(r.liquidity_down)}</td>` +
          `<td class="high-risk">${r.risk}${r.history ? ` — ${r.history}` : ""}</td></tr>`
      )
      .join("");
  };

  // Price chart: a simple inline SVG line chart from OHLCV closes.
  // ohlcv rows are [timestamp, open, high, low, close, volume] with
  // the timestamp in seconds. Returns "" when there are fewer than
  // 2 valid closes, so the caller shows "not available yet" instead
  // of a fake line. No external chart library, no invented points.
  const priceChart = (ohlcv) => {
    const closes = (ohlcv ?? [])
      .map((row) => {
        if (!Array.isArray(row) || row.length < 5) return null;
        const ts = Number(row[0]);
        const close = Number(row[4]);
        if (!Number.isFinite(ts) || !Number.isFinite(close)) return null;
        return { ts: ts < 1e12 ? ts * 1000 : ts, close };
      })
      .filter(Boolean)
      .sort((a, b) => a.ts - b.ts);
    if (closes.length < 2) return "";
    const width = 600;
    const height = 180;
    const padX = 8;
    const padTop = 14;
    const padBottom = 26;
    const min = Math.min(...closes.map((c) => c.close));
    const max = Math.max(...closes.map((c) => c.close));
    const span = max - min || Math.abs(max) || 1;
    const x = (i) => padX + (i * (width - padX * 2)) / (closes.length - 1);
    const y = (v) => padTop + ((max - v) / span) * (height - padTop - padBottom);
    const points = closes.map((c, i) => `${x(i).toFixed(1)},${y(c.close).toFixed(1)}`).join(" ");
    const up = closes[closes.length - 1].close >= closes[0].close;
    const fmtDate = (ts) => new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const first = fmtDate(closes[0].ts);
    const last = fmtDate(closes[closes.length - 1].ts);
    const latest = F.fmtPrice(closes[closes.length - 1].close);
    return `<svg class="price-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Price chart, ${closes.length} daily candles, latest close ${latest}">` +
      `<polyline points="${points}" fill="none" stroke="${up ? "#176b3a" : "#a52b2b"}" stroke-width="2" />` +
      `<circle cx="${x(closes.length - 1).toFixed(1)}" cy="${y(closes[closes.length - 1].close).toFixed(1)}" r="3.5" fill="${up ? "#176b3a" : "#a52b2b"}" />` +
      `<text x="${padX}" y="${height - 8}" font-size="12" fill="currentColor">${first}</text>` +
      `<text x="${width - padX}" y="${height - 8}" font-size="12" text-anchor="end" fill="currentColor">${last}</text>` +
      `<text x="${padX}" y="12" font-size="12" fill="currentColor">Latest close ${latest} (${closes.length} daily candles)</text>` +
      `</svg>`;
  };

  window.MNR.render = {
    narratives: renderNarratives,
    bonding: renderBonding,
    bondingTotal,
    paginateRows,
    launchpads: renderLaunchpads,
    rugs: renderRugs,
    tokenCell,
    priceChart,
  };
})();
