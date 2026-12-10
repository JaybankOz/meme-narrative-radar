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
    // Bonding Radar sorts by 1h change by default, hottest first.
    // 6h / 24h change are no longer columns, so they are no longer
    // a default sort either (an explicit sort key still works on
    // the data, which still carries change_6h / change_24h).
    const filtered = (data.bonding ?? []).filter((r) => launchpad === "all" || r.launchpad === launchpad);
    return sortRows(filtered, sort ?? { key: "change_1h", dir: "desc" }, (r, k) => {
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      if (k === "age") return parseAge(r.age);
      return r[k];
    });
  };

  const bondingTotal = (data, launchpad) => (data.bonding ?? []).filter((r) => launchpad === "all" || r.launchpad === launchpad).length;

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

  // Flat Narrative Board: one row per token, top gainers only.
  // Tokens are NOT grouped by narrative into one row: each token
  // is a standalone row, and its narrative is a column next to it.
  // Rows come from data.narratives_tokens (top 20 positive 1h
  // gainers, hottest first), or the per-launchpad list when the
  // launchpad filter is on. No 0.0% tokens, no dead tokens: the
  // backend only puts change1h > 0 tokens in this list.
  const renderNarratives = (data, timeframe, sort = { key: "change1h", dir: "desc" }, launchpad = "all") => {
    const list = launchpad !== "all" && data.narrativesTokensByLaunchpad?.[launchpad]
      ? data.narrativesTokensByLaunchpad[launchpad]
      : data.narratives_tokens;
    if (!list?.length) return `<tr><td colspan="7">No gainers yet.</td></tr>`;
    const rows = sortRows(list, sort, (r, k) => {
      if (k === "change1h") return r.change1h ?? r.change_1h;
      if (k === "token") return r.token;
      if (k === "narrative") return r.narrative;
      if (k === "age") return parseAge(r.age);
      return r[k];
    });
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td><td>${r.narrative}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:change1h" class="${F.pctClass(r.change1h)}">${F.fmtPct(r.change1h)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:price">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:fdv">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:liquidity">${F.fmtUsd(r.liquidity)}</td>` +
          `<td>${r.age ?? "unknown"}</td></tr>`
      )
      .join("");
  };

  const renderBonding = (data, timeframe, launchpad, sort, pagination) => {
    // Bonding Radar shows 1h change only: 6h and 24h change are
    // identical for most new tokens (launched minutes ago), so they
    // add no information, they only take width and make the table
    // wrap. Columns: Token | Launchpad | Price | FDV | Liquidity |
    // 1h change | Volume 24h | Bonding progress | Age (9 columns).
    const rows = pagination
      ? paginateRows(bondingRows(data, timeframe, launchpad, sort), pagination.page, pagination.pageSize).pageRows
      : bondingRows(data, timeframe, launchpad, sort);
    if (!rows.length) return `<tr><td colspan="9">No tokens for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:price">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:fdv">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:liquidity">${F.fmtUsd(r.liquidity)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:change_1h" class="${F.pctClass(r.change_1h)}${timeframe === "1h" ? " active-col" : ""}">${F.fmtPct(r.change_1h)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:volume_24h" class="col-volume">${F.fmtUsd(r.volume_24h)}</td>` +
          // Bonding progress is capped at 99% in the backend
          // (min(99, fdv / 100000 * 100)), and clamped again here,
          // so the cell can never show over 100% even if a snapshot
          // carries a bad value. The "to graduation" text stays on
          // one line (see .bonding-progress in styles.css), so a
          // narrow column cannot wrap it into a misread like
          // "223.49% to graduation".
          `<td class="bonding-progress">${Math.min(99, Math.max(0, Number(r.bonding_progress) || 0)).toFixed(1)}% to graduation</td>` +
          `<td class="col-age">${r.age}</td></tr>`
      )
      .join("");
  };

  // Flat Launchpad League: one row per token, top gainers only,
  // exactly like the flat Narrative Board. Tokens are NOT grouped
  // by launchpad into one row with top gainers crunched together
  // in one cell: each token is a standalone row, and its launchpad
  // is a column next to it. Rows come from data.launchpad_tokens
  // (top 20 positive 1h gainers, hottest first), or the
  // per-launchpad list when the launchpad filter is on. No 0.0%
  // tokens, no dead tokens: the backend only puts change1h > 0
  // tokens in this list.
  const renderLaunchpads = (data, timeframe, sort = { key: "change1h", dir: "desc" }, launchpad = "all") => {
    const list = launchpad !== "all" && data.launchpadTokensByLaunchpad?.[launchpad]
      ? data.launchpadTokensByLaunchpad[launchpad]
      : data.launchpad_tokens;
    if (!list?.length) return `<tr><td colspan="7">No gainers yet.</td></tr>`;
    const rows = sortRows(list, sort, (r, k) => {
      if (k === "change1h") return r.change1h ?? r.change_1h;
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      if (k === "age") return parseAge(r.age);
      return r[k];
    });
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td><td>${r.launchpad_label}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:change1h" class="${F.pctClass(r.change1h)}">${F.fmtPct(r.change1h)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:price">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:fdv">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:liquidity">${F.fmtUsd(r.liquidity)}</td>` +
          `<td>${r.age ?? "unknown"}</td></tr>`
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
    if (!rows.length) return `<tr><td colspan="7">No rugs for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress)}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td class="loss">${F.fmtPct(r[key])}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:value_destroyed">${F.fmtUsd(r.value_destroyed)}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:liquidity_pulled">${F.fmtUsd(r.liquidity_pulled)}</td>` +
          `<td class="loss">${F.fmtPct(r.liquidity_down)}</td>` +
          `<td class="high-risk">${r.risk}</td></tr>`
      )
      .join("");
  };

  // Price chart: a real candlestick chart from OHLCV data.
  // ohlcv rows are [timestamp, open, high, low, close, volume] with
  // the timestamp in seconds. Each candle is drawn from its real
  // open / high / low / close: a wick from low to high and a body
  // from open to close, green when close >= open, red when
  // close < open. Returns "" when there are fewer than 2 valid
  // candles, so the caller shows "not available yet" instead of a
  // fake chart. No external chart library, no invented points.
  // label says which timeframe the candles are, e.g. "5-minute
  // candles" or "1-minute candles" (minute OHLCV, for tokens
  // launched minutes ago that have only 1 daily candle), and
  // defaults to "daily candles" for older callers / tests.
  const priceChart = (ohlcv, label = "daily candles") => {
    const candles = (ohlcv ?? [])
      .map((row) => {
        if (!Array.isArray(row) || row.length < 5) return null;
        const ts = Number(row[0]);
        const open = Number(row[1]);
        const high = Number(row[2]);
        const low = Number(row[3]);
        const close = Number(row[4]);
        if (![ts, open, high, low, close].every(Number.isFinite)) return null;
        return { ts: ts < 1e12 ? ts * 1000 : ts, open, high, low, close };
      })
      .filter(Boolean)
      .sort((a, b) => a.ts - b.ts);
    if (candles.length < 2) return "";
    const width = 560;
    const height = 200;
    const padX = 8;
    const padTop = 14;
    const padBottom = 26;
    const min = Math.min(...candles.map((c) => c.low));
    const max = Math.max(...candles.map((c) => c.high));
    const span = max - min || Math.abs(max) || 1;
    const slot = (width - padX * 2) / candles.length;
    const bodyW = Math.max(2, Math.min(18, slot * 0.6));
    const x = (i) => padX + slot * (i + 0.5);
    const y = (v) => padTop + ((max - v) / span) * (height - padTop - padBottom);
    // Minute / hourly charts span hours, so the first / last labels
    // show the time as well as the date; daily charts show the date.
    const showTime = /minute|hourly/.test(label);
    const fmtDate = (ts) => new Date(ts).toLocaleDateString("en-US", {
      month: "short", day: "numeric",
      ...(showTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    });
    const first = fmtDate(candles[0].ts);
    const last = fmtDate(candles[candles.length - 1].ts);
    const latest = F.fmtPrice(candles[candles.length - 1].close);
    const body = candles.map((c, i) => {
      const up = c.close >= c.open;
      const color = up ? "#176b3a" : "#a52b2b";
      const cx = x(i);
      const top = Math.min(y(c.open), y(c.close));
      const h = Math.max(1, Math.abs(y(c.close) - y(c.open)));
      return `<line x1="${cx.toFixed(1)}" y1="${y(c.high).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${y(c.low).toFixed(1)}" stroke="${color}" stroke-width="1" />` +
        `<rect class="candle" x="${(cx - bodyW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bodyW.toFixed(1)}" height="${h.toFixed(1)}" fill="${color}" />`;
    }).join("");
    const lastC = candles[candles.length - 1];
    const lastColor = lastC.close >= lastC.open ? "#176b3a" : "#a52b2b";
    return `<svg class="price-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Candlestick chart, ${candles.length} ${label}, latest close ${latest}">` +
      body +
      `<circle cx="${x(candles.length - 1).toFixed(1)}" cy="${y(lastC.close).toFixed(1)}" r="3.5" fill="${lastColor}" />` +
      `<text x="${padX}" y="${height - 8}" font-size="12" fill="currentColor">${first}</text>` +
      `<text x="${width - padX}" y="${height - 8}" font-size="12" text-anchor="end" fill="currentColor">${last}</text>` +
      `<text x="${padX}" y="12" font-size="12" fill="currentColor">Latest close ${latest} (${candles.length} ${label})</text>` +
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
