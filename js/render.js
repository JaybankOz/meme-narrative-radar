// render.js - builds table rows from data. No event wiring here.
(() => {
  const F = window.MNR.format;

  // Coin images come from CoinGecko data (image_url on the token),
  // not from CSS. If there is no image, or it fails to load, the
  // <img> is removed and only the token name / initial shows.
  // Never a fake logo, never a broken image icon.
  const escAttr = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // display: optional label shown in the cell, e.g. a duplicate symbol
  // with a short-CA suffix ("THREE · 8mie"). The real token / address
  // underneath never changes, so clicking still opens the right token.
  const tokenCell = (token, imageUrl, address, display) => {
    const label = String(display ?? token ?? "");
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

  // Duplicate symbols: two different mints can share one symbol
  // (live: THREE twice, 100⁹ twice). Never merge them: when a symbol
  // appears more than once in a table, show a short-CA suffix on
  // each of them, e.g. "THREE · 8mie", so the rows can be told apart.
  const dupSuffixes = (rows) => {
    const counts = {};
    for (const r of rows ?? []) {
      const k = String(r.token ?? "").toLowerCase();
      counts[k] = (counts[k] ?? 0) + 1;
    }
    const out = new Map();
    for (const r of rows ?? []) {
      const k = String(r.token ?? "").toLowerCase();
      if (counts[k] > 1 && r.tokenAddress) out.set(r.tokenAddress, ` · ${String(r.tokenAddress).slice(0, 4)}`);
    }
    return out;
  };
  const dupLabel = (r, suffixes) => `${r.token}${suffixes.get(r.tokenAddress) ?? ""}`;
  // Liquidity: a missing value is "—", a real 0 is $0.00.
  const fmtLiquidity = (r) => (r.liquidityKnown === false ? "—" : F.fmtUsd(r.liquidity));
  // Capped 1h change, with a fallback if format.js is stale.
  const fmtChange = (n, unreliable) => (typeof F.fmtCappedPct === "function" ? F.fmtCappedPct(n, unreliable) : F.fmtPct(n));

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

  // Page-wide duplicate symbols: the per-table dupSuffixes below
  // only catches a symbol that repeats inside one table, but a
  // symbol can appear once in Top Narratives, once in Bonding Radar
  // and once in Rug Board (live: MOOTS) and still be indistinguishable
  // in three of the four tables. Count distinct contract addresses
  // per symbol (case-insensitive) across ALL displayed rows on the
  // page — the flat top-20 lists, all Bonding rows, and Rug Board —
  // and suffix every address of a symbol with more than one distinct
  // address. The same address in several tables is the same token,
  // so it counts once and gets no suffix. Different addresses are
  // never merged; the suffix is display only, clicking still opens
  // the right token by CA.
  const dupSuffixesForAll = (data, launchpad = "all") => {
    const narrList = launchpad !== "all" && data.narrativesTokensByLaunchpad?.[launchpad]
      ? data.narrativesTokensByLaunchpad[launchpad]
      : data.narratives_tokens ?? [];
    const lpList = launchpad !== "all" && data.launchpadTokensByLaunchpad?.[launchpad]
      ? data.launchpadTokensByLaunchpad[launchpad]
      : data.launchpad_tokens ?? [];
    const allRows = [
      ...(narrList ?? []),
      ...(lpList ?? []),
      ...bondingRows(data, "24h", launchpad, null),
      ...(data.rugs ?? []).filter((r) => launchpad === "all" || r.launchpad === launchpad),
    ];
    const bySymbol = new Map();
    for (const r of allRows) {
      const k = String(r.token ?? "").toLowerCase();
      if (!k || !r.tokenAddress) continue;
      if (!bySymbol.has(k)) bySymbol.set(k, new Set());
      bySymbol.get(k).add(r.tokenAddress);
    }
    const out = new Map();
    for (const [k, addrs] of bySymbol) {
      if (addrs.size > 1) for (const a of addrs) out.set(a, ` · ${String(a).slice(0, 4)}`);
    }
    return out;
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

  // Flat Narrative Board: one row per token, top gainers only.
  // Tokens are NOT grouped by narrative into one row: each token
  // is a standalone row, and its narrative is a column next to it.
  // Rows come from data.narratives_tokens (top 20 positive 1h
  // gainers, hottest first), or the per-launchpad list when the
  // launchpad filter is on. No 0.0% tokens, no dead tokens: the
  // backend only puts change1h > 0 tokens in this list.
  const renderNarratives = (data, timeframe, sort = { key: "change1h", dir: "desc" }, launchpad = "all", suffixes) => {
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
    const suffixMap = suffixes ?? dupSuffixes(rows);
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress, dupLabel(r, suffixMap))}</td><td${r.narrative === "Other" ? ' class="narrative-other"' : ""}>${r.narrative}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:change1h" class="num ${F.pctClass(r.change1h)}">${fmtChange(r.change1h, r.unreliable1h)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:price" class="num">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:fdv" class="num">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="narr:${r.tokenAddress}:liquidity" class="num">${fmtLiquidity(r)}</td>` +
          `<td>${r.age ?? "unknown"}</td></tr>`
      )
      .join("");
  };

  const renderBonding = (data, timeframe, launchpad, sort, pagination, globalSuffixes) => {
    // Bonding Radar shows 1h change only: 6h and 24h change are
    // identical for most new tokens (launched minutes ago), so they
    // add no information, they only take width and make the table
    // wrap. Columns: Token | Launchpad | Price | FDV | Liquidity |
    // 1h change | Volume 24h | Bonding progress | Age (9 columns).
    const allRows = bondingRows(data, timeframe, launchpad, sort);
    const suffixes = globalSuffixes ?? dupSuffixes(allRows);
    const rows = pagination
      ? paginateRows(allRows, pagination.page, pagination.pageSize).pageRows
      : allRows;
    if (!rows.length) return `<tr><td colspan="9">No tokens for this launchpad yet.</td></tr>`;
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress, dupLabel(r, suffixes))}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:price" class="num">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:fdv" class="num">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:liquidity" class="num">${fmtLiquidity(r)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:change_1h" class="num ${F.pctClass(r.change_1h)}${timeframe === "1h" ? " active-col" : ""}">${fmtChange(r.change_1h, r.unreliable1h)}</td>` +
          `<td data-flash-key="bond:${r.tokenAddress}:volume_24h" class="col-volume num">${F.fmtUsd(r.volume_24h)}</td>` +
          // Bonding progress is capped at 99% in the backend
          // (min(99, fdv / 100000 * 100)), and clamped again here,
          // so the cell can never show over 100% even if a snapshot
          // carries a bad value. The "to graduation" text stays on
          // one line (see .bonding-progress in styles.css), so a
          // narrow column cannot wrap it into a misread like
          // "223.49% to graduation".
          `<td class="bonding-progress num">${Math.min(99, Math.max(0, Number(r.bonding_progress) || 0)).toFixed(1)}% to graduation</td>` +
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
  const renderLaunchpads = (data, timeframe, sort = { key: "change1h", dir: "desc" }, launchpad = "all", suffixes) => {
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
    const suffixMap = suffixes ?? dupSuffixes(rows);
    return rows
      .map(
        (r) => `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress, dupLabel(r, suffixMap))}</td><td>${r.launchpad_label}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:change1h" class="num ${F.pctClass(r.change1h)}">${fmtChange(r.change1h, r.unreliable1h)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:price" class="num">${F.fmtPrice(r.price)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:fdv" class="num">${F.fmtUsd(r.fdv)}</td>` +
          `<td data-flash-key="lp:${r.tokenAddress}:liquidity" class="num">${fmtLiquidity(r)}</td>` +
          `<td>${r.age ?? "unknown"}</td></tr>`
      )
      .join("");
  };

  const renderRugs = (data, timeframe, launchpad, sort = { key: "down", dir: "asc" }, globalSuffixes) => {
    const key = timeframe === "1h" ? "down_1h" : timeframe === "6h" ? "down_6h" : "down_24h";
    const filtered = data.rugs.filter((r) => launchpad === "all" || r.launchpad === launchpad);
    const rows = sortRows(filtered, sort, (r, k) => {
      if (k === "down") return r[key];
      if (k === "token") return r.token;
      if (k === "launchpad") return r.launchpad_label;
      return r[k];
    });
    if (!rows.length) return `<tr><td colspan="7">No rugs for this launchpad yet.</td></tr>`;
    const suffixes = globalSuffixes ?? dupSuffixes(rows);
    return rows
      .map((r) => {
        // Liquidity down is a "down" heading: a 0 or positive value is
        // not a drop, so show plain "0.0%" in neutral colour, never
        // "+0.0%" in red. Only a real negative drop is red.
        const down = Number(r.liquidity_down) || 0;
        const downCell = down < 0
          ? `<td class="num loss">${F.fmtPct(down)}</td>`
          : `<td class="num neutral">0.0%</td>`;
        // Liquidity pulled of $0.00 is not a rug with nothing pulled:
        // it means no peak was seen yet, so show "—", not $0.00.
        // Same for value destroyed of $0.
        const pulled = (r.liquidityKnown === false || !(r.liquidity_pulled > 0)) ? "—" : F.fmtUsd(r.liquidity_pulled);
        const destroyed = r.value_destroyed > 0 ? F.fmtUsd(r.value_destroyed) : "—";
        return `<tr><td>${tokenCell(r.token, r.imageUrl, r.tokenAddress, dupLabel(r, suffixes))}</td>` +
          `<td>${r.launchpad_label}</td>` +
          `<td class="num loss">${F.fmtPct(r[key])}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:value_destroyed" class="num">${destroyed}</td>` +
          `<td data-flash-key="rug:${r.tokenAddress}:liquidity_pulled" class="num">${pulled}</td>` +
          downCell +
          `<td class="high-risk">${r.risk}</td></tr>`;
      })
      .join("");
  };

  window.MNR.render = {
    narratives: renderNarratives,
    bonding: renderBonding,
    bondingTotal,
    paginateRows,
    launchpads: renderLaunchpads,
    rugs: renderRugs,
    dupSuffixesForAll,
    tokenCell,
  };
})();
