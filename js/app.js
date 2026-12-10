// app.js - state + clicks. This is what makes the buttons work.
// Token names are real <button class="token-btn"> elements that open Token Detail.
// Every table header is a <button class="sort-btn"> that sorts that column.
// The old board-controls 1h/6h/24h buttons above the tables are removed.
// Timeframe is fixed at 24h now. Bonding 1h change sorting still
// works through the 1h change header in the table itself; 6h / 24h
// change are no longer Bonding columns, so they are no longer
// sort keys there either.
// No hard-coded data lives in this file. All numbers come from
// /api/snapshot (live CoinGecko data). If live data fails, the page
// shows an empty state with a clear error, never invented tokens.

(() => {
  // The three launchpads in scope, with no data yet. Used only as the
  // empty state, so the Launchpad League still lists its rows.
  const emptyLaunchpads = () => [
    { id: "pump-fun", label: "Pump.fun", tokens_total: 0, change_1h: 0, change_6h: 0, change_24h: 0, fdv_change_1h: 0, fdv_change_6h: 0, fdv_change_24h: 0, tokens_7d: 0, top_gainer: "none", top_loser: "none", top_gainers: [], top_losers: [], top_gainer_token: "", top_gainer_address: "", top_gainer_pool: "", top_gainer_image: "", top_loser_token: "", top_loser_address: "", top_loser_pool: "", top_loser_image: "" },
    { id: "raydium-launchlab", label: "Launchlab", tokens_total: 0, change_1h: 0, change_6h: 0, change_24h: 0, fdv_change_1h: 0, fdv_change_6h: 0, fdv_change_24h: 0, tokens_7d: 0, top_gainer: "none", top_loser: "none", top_gainers: [], top_losers: [], top_gainer_token: "", top_gainer_address: "", top_gainer_pool: "", top_gainer_image: "", top_loser_token: "", top_loser_address: "", top_loser_pool: "", top_loser_image: "" },
    { id: "letsbonk-fun", label: "LetsBonk (letsbonk-fun)", tokens_total: 0, change_1h: 0, change_6h: 0, change_24h: 0, fdv_change_1h: 0, fdv_change_6h: 0, fdv_change_24h: 0, tokens_7d: 0, top_gainer: "none", top_loser: "none", top_gainers: [], top_losers: [], top_gainer_token: "", top_gainer_address: "", top_gainer_pool: "", top_gainer_image: "", top_loser_token: "", top_loser_address: "", top_loser_pool: "", top_loser_image: "" },
  ];

  const emptySnapshot = (error) => ({
    updated: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    source: "error",
    narratives: [],
    narrativesByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
    narratives_tokens: [],
    narrativesTokensByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
    bonding: [],
    launchpads: emptyLaunchpads(),
    launchpad_tokens: [],
    launchpadTokensByLaunchpad: { all: [], "pump-fun": [], "raydium-launchlab": [], "letsbonk-fun": [] },
    rugs: [],
    biggestLoser: null,
    ...(error ? { error } : {}),
  });

  const state = {
    launchpad: "all",
    // Bonding Radar pagination: 10 / 20 / 50 per page, default 10.
    bondingPage: 1,
    bondingPageSize: 10,
    timeframes: { "narrative-board": "24h", "bonding-radar": "24h", "launchpad-league": "24h", "rug-board": "24h" },
    sorts: {
      "narrative-board": { key: "change1h", dir: "desc" },
      "bonding-radar": { key: "change_1h", dir: "desc" },
      "launchpad-league": { key: "change1h", dir: "desc" },
      "rug-board": { key: "down", dir: "asc" },
    },
  };

  let data = emptySnapshot();
  let currentCa = "";
  // Token Detail selection: the CA of the token whose detail is open,
  // so renderAll can re-highlight its row after each 60s refresh.
  let selectedTokenAddress = "";
  const markSelectedRow = () => {
    $$("tbody tr.selected-row").forEach((tr) => tr.classList.remove("selected-row"));
    if (!selectedTokenAddress) return;
    const btn = document.querySelector(`button.token-btn[data-token-address="${CSS.escape(selectedTokenAddress)}"]`);
    btn?.closest("tr")?.classList.add("selected-row");
  };
  const closeTokenDetail = () => {
    selectedTokenAddress = "";
    const detail = $("#token-detail");
    if (detail) detail.hidden = true;
    markSelectedRow();
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  // Last updated shows seconds and a ticking "Xs ago" counter, so the
  // page visibly moves every second even between 60s data refreshes.
  let lastUpdatedAt = 0;
  let lastUpdatedSnapshot = null;
  const updateLastUpdated = (snapshot) => {
    lastUpdatedSnapshot = snapshot;
    const el = $("#last-updated");
    if (!el) return;
    const when = snapshot.updated ?? snapshot.updatedAt;
    if (!when) {
      el.textContent = "Last updated: not yet loaded";
      lastUpdatedAt = 0;
    } else {
      lastUpdatedAt = new Date(when).getTime();
      const d = new Date(when);
      const ago = Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000));
      // Clear date format, not US MM/DD/YYYY: "10 Dec 2026, 11:11:56 AM".
      const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      el.textContent = `Last updated: ${date}, ${time} (${snapshot.source ?? "error"}, ${ago}s ago)`;
    }
    const status = $("#data-status");
    // The "Xs ago" counter is honest: a refresh takes seconds to build
    // (19 CoinGecko calls) and pauses while the tab is hidden, so the
    // counter can legitimately pass 60s. Past 120s it is overdue, so
    // say so instead of letting "live" and a stale time sit together.
    if (status) {
      const ago = lastUpdatedAt ? Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000)) : 0;
      status.textContent = ago > 120
        ? "Live update overdue, retrying, showing last good data."
        : snapshot.error ?? "";
    }
  };
  const tickAgo = () => { if (lastUpdatedSnapshot) updateLastUpdated(lastUpdatedSnapshot); };

  // Flash changed cells after a refresh: capture the old cell text
  // (keyed by data-flash-key, set in render.js) before re-rendering,
  // then highlight cells whose text changed, green if the number went
  // up, red if it went down, fading after ~1.5s. No flash on first load.
  let prevFlash = new Map();
  const captureFlash = () => {
    prevFlash = new Map([...document.querySelectorAll("[data-flash-key]")].map((el) => [el.dataset.flashKey, el.textContent.trim()]));
  };
  const numOf = (s) => {
    const m = String(s ?? "").replace(/[^0-9.\-]/g, "");
    const n = parseFloat(m);
    return Number.isFinite(n) ? n : null;
  };
  const applyFlash = () => {
    document.querySelectorAll("[data-flash-key]").forEach((el) => {
      const oldText = prevFlash.get(el.dataset.flashKey);
      const newText = el.textContent.trim();
      if (oldText === undefined || oldText === newText) return;
      const oldNum = numOf(oldText);
      const newNum = numOf(newText);
      const cls = oldNum !== null && newNum !== null
        ? (newNum > oldNum ? "flash-up" : newNum < oldNum ? "flash-down" : null)
        : "flash-up";
      if (!cls) return;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 1500);
    });
    prevFlash = new Map();
  };

  // Daily Recap is always rendered from the live snapshot, even when
  // a board is empty. A missing value shows "none yet", never a
  // made-up name or a 0.0% / $0 value presented as real. Biggest loser
  // comes only from data.biggestLoser, which the backend sets to null
  // when no launchpad actually lost money with real tokens.
  const updateRecap = () => {
    const fmt = window.MNR.format;
    const narratives = data.narratives ?? [];
    const launchpads = data.launchpads ?? [];
    const withTokens = launchpads.filter((r) => (r.tokens_total ?? r.tokens_7d ?? 0) > 0);
    const narrative = narratives[0] ?? null;
    const launchpad = [...withTokens].sort((a, b) => b.change_24h - a.change_24h)[0] ?? null;
    const loser = data.biggestLoser ?? null;
    const fastest = [...(data.bonding ?? [])].sort((a, b) => b.change_1h - a.change_1h)[0] ?? null;
    const rug = data.rugs?.[0] ?? null;
    // Winning narrative / launchpad are 24h grouped changes, while the
    // boards show 1h top gainers, so label them "(24h)": Frog +1013.8%
    // over 24h does not contradict a Frog token at +16.2% in 1h.
    const items = [
      narrative ? `Winning narrative today: ${narrative.name}, ${fmt.fmtPct(narrative.change_24h)} (24h)` : "Winning narrative today: none yet",
      launchpad ? `Winning launchpad today: ${launchpad.label}, ${fmt.fmtPct(launchpad.change_24h)} (24h), ${fmt.fmtSignedUsd(launchpad.fdv_change_24h)}` : "Winning launchpad today: none yet",
      loser ? `Biggest loser launchpad today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}` : "Biggest loser launchpad today: none yet",
      fastest ? `Fastest bonding token today: ${fastest.token}, ${fmt.fmtCappedPct(fastest.change_1h, fastest.unreliable1h)} in 1 hour` : "Fastest bonding token today: none yet",
      rug ? `Biggest suspected rug today: ${rug.token}, ${fmt.fmtUsd(rug.value_destroyed)} value destroyed` : "Biggest suspected rug today: none yet",
    ];
    const list = $("#recap-list");
    // Each recap line is a label + value row (see .recap-label /
    // .recap-value in styles.css). Split at the first ": " so the
    // text stays exactly the same for Copy daily recap, which
    // reads li.textContent.
    if (list) [...list.querySelectorAll("li")].forEach((li, i) => {
      if (!items[i]) return;
      // Winner rows green, loser / rug rows red, so the recap reads
      // as a summary, not a plain list. Lines: 0 narrative win,
      // 1 launchpad win, 2 biggest loser, 3 fastest bonding win,
      // 4 biggest rug.
      li.classList.toggle("recap-win", i === 0 || i === 1 || i === 3);
      li.classList.toggle("recap-loss", i === 2 || i === 4);
      const split = items[i].indexOf(": ");
      const label = li.querySelector(".recap-label");
      const value = li.querySelector(".recap-value");
      if (split < 0 || !label || !value) { li.textContent = items[i]; return; }
      label.textContent = items[i].slice(0, split + 1);
      value.textContent = items[i].slice(split + 2);
    });
    const line = $("#biggest-loser-line");
    if (line) {
      line.textContent = loser && loser.top_loser && loser.top_loser !== "none" && loser.top_loser !== "—"
        ? `Biggest loser launchpad in dollars today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}. Top losing token from that launchpad: ${loser.top_loser}.`
        : loser
          ? `Biggest loser launchpad in dollars today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}.`
          : "Biggest loser launchpad in dollars today: none yet.";
    }
  };

  const renderAll = () => {
    // League summary above the Launchpad League table, so it reads as
    // a league, not just a repeat of the Top Narratives list: per
    // launchpad token counts from the live snapshot.
    const summary = $("#launchpad-summary");
    if (summary) {
      const rows = data.launchpads ?? [];
      summary.textContent = rows.length
        ? `League summary: ${rows.map((r) => `${r.label}: ${r.tokens_total ?? 0} tokens`).join(" · ")}`
        : "League summary: no data yet";
    }
    $("#narrative-board tbody").innerHTML = window.MNR.render.narratives(data, state.timeframes["narrative-board"], state.sorts["narrative-board"], state.launchpad);
    // Bonding pagination: clamp to the filtered total, so a filter or
    // sort that shrinks the list never leaves an empty page.
    const bondingTotal = window.MNR.render.bondingTotal(data, state.launchpad);
    const bondingPages = Math.max(1, Math.ceil(bondingTotal / state.bondingPageSize));
    state.bondingPage = Math.min(Math.max(1, state.bondingPage), bondingPages);
    $("#bonding-radar tbody").innerHTML = window.MNR.render.bonding(data, state.timeframes["bonding-radar"], state.launchpad, state.sorts["bonding-radar"], { page: state.bondingPage, pageSize: state.bondingPageSize });
    const label = $("#bonding-page-label");
    if (label) {
      const start = bondingTotal ? (state.bondingPage - 1) * state.bondingPageSize + 1 : 0;
      const end = Math.min(bondingTotal, state.bondingPage * state.bondingPageSize);
      label.textContent = bondingTotal
        ? `Page ${state.bondingPage} of ${bondingPages} (${start}-${end} of ${bondingTotal})`
        : "Page 1 of 1";
    }
    const prev = $("#bonding-prev");
    if (prev) prev.disabled = state.bondingPage <= 1;
    const next = $("#bonding-next");
    if (next) next.disabled = state.bondingPage >= bondingPages;
    $("#launchpad-league tbody").innerHTML = window.MNR.render.launchpads(data, state.timeframes["launchpad-league"], state.sorts["launchpad-league"], state.launchpad);
    $("#rug-board tbody").innerHTML = window.MNR.render.rugs(data, state.timeframes["rug-board"], state.launchpad, state.sorts["rug-board"]);
    // Re-highlight the selected token row after re-rendering, so the
    // highlight survives the 60s refresh.
    markSelectedRow();
    markActiveTimeColumns();
    markSortArrows();
    updateRecap();
  };

  const markSortArrows = () => {
    $$("button.sort-btn").forEach((btn) => {
      const sort = state.sorts[btn.dataset.board];
      if (sort?.key === btn.dataset.sort) btn.dataset.sortDir = sort.dir;
      else delete btn.dataset.sortDir;
    });
  };

  const markActiveTimeColumns = () => {
    $$("#bonding-radar th[data-change-col]").forEach((th) => {
      th.classList.toggle("active-col", th.dataset.timeframe === state.timeframes["bonding-radar"]);
    });
    // Do not rewrite header text here. The headers now contain sort
    // buttons, and rewriting textContent would delete them. The
    // timeframe is already shown in the board-controls above the table.
  };

  const setPressed = (groupSel, btn) => {
    $$(groupSel).forEach((b) => b.setAttribute("aria-pressed", "false"));
    btn.setAttribute("aria-pressed", "true");
  };

  const fillDetail = (row, name) => {
    const detailToken = $("#detail-token");
    detailToken.textContent = row.token;
    if (row.imageUrl) {
      const img = document.createElement("img");
      img.className = "token-img";
      img.src = row.imageUrl;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => img.remove();
      detailToken.prepend(img);
    }
    // Contract address (CA) proof: full mint address from CoinGecko,
    // with a copy button and links to verify it elsewhere. Never invented.
    currentCa = row.tokenAddress ?? "";
    const caEl = $("#detail-ca");
    if (caEl) caEl.textContent = currentCa || "none yet";
    const copyCa = $("#copy-ca");
    if (copyCa) copyCa.disabled = !currentCa;
    const linksEl = $("#detail-links");
    if (linksEl) {
      const links = [];
      if (currentCa) links.push(`<a href="https://solscan.io/token/${encodeURIComponent(currentCa)}" target="_blank" rel="noopener">Solscan</a>`);
      if (row.poolAddress) links.push(`<a href="https://www.geckoterminal.com/solana/pools/${encodeURIComponent(row.poolAddress)}" target="_blank" rel="noopener">GeckoTerminal pool</a>`);
      if (currentCa) links.push(`<a href="https://www.coingecko.com/en/coins/solana" target="_blank" rel="noopener">CoinGecko</a>`);
      linksEl.innerHTML = links.join("");
    }
    // Extra detail rows, plain text, not pills: data already in the
    // snapshot that the table row does not show (1h change, Age,
    // Narrative, Launchpad, Volume 24h). No chart.
    const fmt = window.MNR.format;
    const changeEl = $("#detail-change");
    if (changeEl) {
      const ch = row.change1h ?? row.change_1h ?? null;
      changeEl.textContent = ch === null || ch === undefined ? "—" : fmt.fmtCappedPct(ch, row.unreliable1h);
      changeEl.className = ch === null ? "" : fmt.pctClass(ch);
    }
    const setText = (id, v) => { const el = $(id); if (el) el.textContent = v ?? "—"; };
    setText("#detail-age", row.age);
    setText("#detail-narrative", row.narrative);
    setText("#detail-launchpad", row.launchpad_label ?? row.launchpad);
    setText("#detail-volume", row.volume_24h === undefined || row.volume_24h === null ? "—" : fmt.fmtUsd(row.volume_24h));
    // Stat tiles, not a plain table: price is the headline stat,
    // larger than the FDV and Liquidity values.
    $("#detail-stat-price").textContent = window.MNR.format.fmtPrice(row.price);
    $("#detail-fdv").textContent = window.MNR.format.fmtUsd(row.fdv);
    $("#detail-liquidity").textContent = window.MNR.format.fmtUsd(row.liquidity);
  };

  // Find a top gainer / top loser token (Narrative / Launchpad boards)
  // by its contract address or symbol. Returns a minimal row the
  // detail view can show, then /api/token/<address> fills in the rest.
  const findTopToken = (name) => {
    const needle = String(name).toUpperCase();
    const rows = [];
    // Flat Narrative Board tokens first: one row per token, with
    // its narrative, launchpad, price / FDV / liquidity.
    const flatTokens = [
      ...(data.narratives_tokens ?? []),
      ...Object.values(data.narrativesTokensByLaunchpad ?? {}).flat(),
      ...(data.launchpad_tokens ?? []),
      ...Object.values(data.launchpadTokensByLaunchpad ?? {}).flat(),
    ];
    for (const t of flatTokens) {
      if (!t.tokenAddress) continue;
      if (t.tokenAddress.toUpperCase() === needle || String(t.token).toUpperCase() === needle) {
        rows.push({ token: t.token, tokenName: t.tokenName || t.token, tokenAddress: t.tokenAddress, poolAddress: t.poolAddress, imageUrl: t.imageUrl, narrative: t.narrative ?? "none yet", launchpad: t.launchpad ?? "none yet", launchpad_label: t.launchpad_label ?? "none yet", price: t.price, fdv: t.fdv, liquidity: t.liquidity, age: t.age });
      }
    }
    const allNarratives = [
      ...(data.narratives ?? []),
      ...Object.values(data.narrativesByLaunchpad ?? {}).flat(),
    ];
    for (const n of allNarratives) {
      const tops = [
        ...(Array.isArray(n.top_gainers) ? n.top_gainers : []),
        ...(Array.isArray(n.top_losers) ? n.top_losers : []),
      ];
      for (const entry of tops) {
        if (!entry.tokenAddress) continue;
        if (entry.tokenAddress.toUpperCase() === needle || String(entry.token).toUpperCase() === needle) {
          rows.push({ token: entry.token, tokenName: entry.tokenName || entry.token, tokenAddress: entry.tokenAddress, poolAddress: entry.poolAddress, imageUrl: entry.imageUrl, narrative: n.name, launchpad: "none yet", launchpad_label: "none yet" });
        }
      }
      for (const kind of ["gainer", "loser"]) {
        const addr = kind === "gainer" ? n.top_gainer_address : n.top_loser_address;
        const token = kind === "gainer" ? n.top_gainer_token : n.top_loser_token;
        const tokenName = kind === "gainer" ? n.top_gainer_token_name : n.top_loser_token_name;
        if (!addr) continue;
        if (addr.toUpperCase() === needle || String(token).toUpperCase() === needle) {
          rows.push({ token, tokenName: tokenName || token, tokenAddress: addr, poolAddress: kind === "gainer" ? n.top_gainer_pool : n.top_loser_pool, imageUrl: kind === "gainer" ? n.top_gainer_image : n.top_loser_image, narrative: n.name, launchpad: "none yet", launchpad_label: "none yet" });
        }
      }
    }
    for (const r of data.launchpads ?? []) {
      const tops = [
        ...(Array.isArray(r.top_gainers) ? r.top_gainers : []),
        ...(Array.isArray(r.top_losers) ? r.top_losers : []),
      ];
      for (const entry of tops) {
        if (!entry.tokenAddress) continue;
        if (entry.tokenAddress.toUpperCase() === needle || String(entry.token).toUpperCase() === needle) {
          rows.push({ token: entry.token, tokenName: entry.tokenName || entry.token, tokenAddress: entry.tokenAddress, poolAddress: entry.poolAddress, imageUrl: entry.imageUrl, narrative: "none yet", launchpad: r.id, launchpad_label: r.label });
        }
      }
      for (const kind of ["gainer", "loser"]) {
        const addr = kind === "gainer" ? r.top_gainer_address : r.top_loser_address;
        const token = kind === "gainer" ? r.top_gainer_token : r.top_loser_token;
        const tokenName = kind === "gainer" ? r.top_gainer_token_name : r.top_loser_token_name;
        if (!addr) continue;
        if (addr.toUpperCase() === needle || String(token).toUpperCase() === needle) {
          rows.push({ token, tokenName: tokenName || token, tokenAddress: addr, poolAddress: kind === "gainer" ? r.top_gainer_pool : r.top_loser_pool, imageUrl: kind === "gainer" ? r.top_gainer_image : r.top_loser_image, narrative: "none yet", launchpad: r.id, launchpad_label: r.label });
        }
      }
    }
    return rows[0] ?? null;
  };

  const openTokenDetail = async (name, tokenBtn) => {
    const needle = String(name).toUpperCase();
    selectedTokenAddress = tokenBtn?.dataset?.tokenAddress ?? String(name).toUpperCase();
    const t = [...(data.bonding ?? []), ...(data.rugs ?? [])].find((x) => String(x.token).toUpperCase() === needle
      || String(x.tokenAddress ?? "").toUpperCase() === needle
      || String(x.poolAddress ?? "").toUpperCase() === needle)
      ?? findTopToken(name);
    const detail = $("#token-detail");
    detail.hidden = false;
    detail.scrollIntoView({ behavior: "smooth", block: "start" });
    markSelectedRow();
    // Snapshot rows already carry the live numbers (the snapshot
    // refreshes every 60 seconds), so show them at once. No chart:
    // Token Detail has no chart any more, so no extra fetch is needed.
    if (t) {
      selectedTokenAddress = t.tokenAddress ?? selectedTokenAddress;
      fillDetail(t, name);
      markSelectedRow();
      return;
    }
    // Token not in the snapshot: ask the API by address (or symbol,
    // which returns 404 and falls through to the not-found state).
    const live = window.location.protocol !== "file:"
      ? await fetch(`/api/token/${encodeURIComponent(name)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : null;
    if (!live) {
      currentCa = "";
      const caEl = $("#detail-ca");
      if (caEl) caEl.textContent = "none yet";
      const copyCa = $("#copy-ca");
      if (copyCa) copyCa.disabled = true;
      const linksEl = $("#detail-links");
      if (linksEl) linksEl.innerHTML = "";
      $("#detail-token").textContent = `${name} (not found)`;
      $("#detail-stat-price").textContent = "—";
      $("#detail-fdv").textContent = "—";
      $("#detail-liquidity").textContent = "—";
      for (const id of ["#detail-change", "#detail-age", "#detail-narrative", "#detail-launchpad", "#detail-volume"]) {
        const el = $(id);
        if (el) el.textContent = "—";
      }
      return;
    }
    selectedTokenAddress = live.tokenAddress ?? selectedTokenAddress;
    fillDetail(live, name);
    markSelectedRow();
  };

  const NUMERIC_SORTS = new Set([
    "change", "dollar", "tokens", "price", "fdv", "liquidity",
    "change1h", "change_1h", "volume_24h", "bonding_progress", "age",
    "fdv_change", "tokens_7d", "top_gainer",
    "value_destroyed", "liquidity_pulled", "liquidity_down",
  ]);

  document.addEventListener("click", (e) => {
    const sortBtn = e.target.closest("button.sort-btn");
    if (sortBtn) {
      const { board, sort: key } = sortBtn.dataset;
      if (board === "bonding-radar") state.bondingPage = 1;
      const current = state.sorts[board];
      if (current?.key === key) {
        current.dir = current.dir === "asc" ? "desc" : "asc";
      } else {
        state.sorts[board] = {
          key,
          dir: board === "rug-board" && key === "down" ? "asc" : NUMERIC_SORTS.has(key) ? "desc" : "asc",
        };
      }
      renderAll();
      return;
    }

    const prevBtn = e.target.closest("#bonding-prev");
    if (prevBtn && !prevBtn.disabled) {
      state.bondingPage = Math.max(1, state.bondingPage - 1);
      renderAll();
      return;
    }
    const nextBtn = e.target.closest("#bonding-next");
    if (nextBtn && !nextBtn.disabled) {
      state.bondingPage += 1;
      renderAll();
      return;
    }

    const lpBtn = e.target.closest("button[data-launchpad]");
    if (lpBtn) {
      state.launchpad = lpBtn.dataset.launchpad;
      state.bondingPage = 1;
      setPressed("button[data-launchpad]", lpBtn);
      renderAll();
      return;
    }

    const closeBtn = e.target.closest("#detail-close");
    if (closeBtn) {
      closeTokenDetail();
      return;
    }

    const backBtn = e.target.closest("#detail-back");
    if (backBtn) {
      closeTokenDetail();
      document.querySelector("#narrative-board")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const tokenBtn = e.target.closest("button.token-btn");
    if (tokenBtn) {
      openTokenDetail(tokenBtn.dataset.tokenAddress || tokenBtn.dataset.token, tokenBtn);
      return;
    }

    const copyCaBtn = e.target.closest("#copy-ca");
    if (copyCaBtn && currentCa) {
      navigator.clipboard?.writeText(currentCa).catch(() => {});
      copyCaBtn.textContent = "Copied";
      setTimeout(() => { copyCaBtn.textContent = "Copy CA"; }, 1500);
      return;
    }

    const copyBtn = e.target.closest("#copy-recap");
    if (copyBtn) {
      const text = $$("#recap-list li").map((li) => li.textContent).join("\n");
      navigator.clipboard?.writeText(text).catch(() => {});
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy daily recap"; }, 1500);
    }
  });

  // Page-size change resets to page 1, so the user never lands
  // on a page that no longer exists at the new size.
  document.addEventListener("change", (e) => {
    if (e.target?.id === "bonding-page-size") {
      const size = Number(e.target.value);
      if ([10, 20, 50].includes(size)) state.bondingPageSize = size;
      state.bondingPage = 1;
      renderAll();
    }
  });

  // Live updates: re-fetch /api/snapshot every 60 seconds, the same
  // as the backend cache TTL (CACHE_TTL_SECONDS=60), so the page
  // shows what is hot now, not a stale snapshot. 60s is the Pro
  // update frequency (~45s) rounded up; polling faster would not
  // give new data. The refresh keeps the user's launchpad filter,
  // sort, bonding page and page size: renderAll() reads them from
  // `state` and only clamps the page. It pauses while the tab is
  // hidden, and resumes when visible.
  const REFRESH_MS = 60_000;
  let lastFetchAt = 0;
  let refreshInFlight = false;
  const loadSnapshot = ({ initial = false } = {}) => {
    if (refreshInFlight || (typeof document !== "undefined" && document.hidden)) return Promise.resolve(false);
    refreshInFlight = true;
    return fetch("/api/snapshot")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`snapshot failed with status ${r.status}`))))
      .then((json) => {
        lastFetchAt = Date.now();
        captureFlash();
        data = json;
        renderAll();
        applyFlash();
        updateLastUpdated(json);
        return true;
      })
      .catch((err) => {
        // On a refresh failure keep the last good data on screen;
        // only the very first load falls back to the empty state.
        if (initial) {
          data = emptySnapshot(`Live data unavailable (${err.message}), no data to show.`);
          renderAll();
          updateLastUpdated(data);
        } else {
          const status = $("#data-status");
          if (status) status.textContent = `Live update failed (${err.message}), showing last good data.`;
        }
        return false;
      })
      .finally(() => { refreshInFlight = false; });
  };

  // Show loading first, then live data from /api/snapshot only.
  // If live data fails, show the empty state with a clear error.
  // No fallback data, no invented tokens.
  const showLoading = () => {
    const loading = (sel, colspan) => {
      const tbody = document.querySelector(sel);
      if (tbody) tbody.innerHTML = `<tr><td colspan="${colspan}">Loading live data…</td></tr>`;
    };
    loading("#narrative-board tbody", 6);
    loading("#bonding-radar tbody", 9);
    loading("#launchpad-league tbody", 6);
    loading("#rug-board tbody", 7);
  };

  if (window.location.protocol === "file:") {
    data = emptySnapshot("Live data unavailable, open the site from a server, not as a file.");
    renderAll();
    updateLastUpdated(data);
  } else {
    showLoading();
    loadSnapshot({ initial: true });
    setInterval(() => { loadSnapshot(); }, REFRESH_MS);
    setInterval(tickAgo, 1000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - lastFetchAt >= REFRESH_MS) loadSnapshot();
    });
  }
})();
