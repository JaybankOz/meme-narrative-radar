// app.js - state + clicks. This is what makes the buttons work.
// Time buttons live in .board-controls above each table, not inside a <th>.
// Token names are real <button class="token-btn"> elements that open Token Detail.
// Every table header is a <button class="sort-btn"> that sorts that column.
// The old board-controls 1h/6h/24h buttons above the tables are removed.
// Timeframe is fixed at 24h now. Bonding 1h/6h/24h sorting still works
// through the 1h change, 6h change and 24h change headers in the table itself.

(() => {
  // Same data as data/sample.json, embedded so the page works when
  // opened directly from VS Code as a file, where fetch() is blocked.
  const SAMPLE = {
    narratives: [
      { name: "Dog", change_1h: 2.1, change_6h: 6.4, change_24h: 12.4, dollar_1h: 720_000, dollar_6h: 2_100_000, dollar_24h: 4_200_000, tokens: 48, top_gainer: "FAKEDOG +86.2%", top_loser: "FAKEPUP -42.1%" },
      { name: "Cat", change_1h: 1.2, change_6h: 3.8, change_24h: 8.1, dollar_1h: 280_000, dollar_6h: 940_000, dollar_24h: 1_850_000, tokens: 36, top_gainer: "FAKEKIT +54.3%", top_loser: "FAKEMEOW -28.7%" },
      { name: "AI", change_1h: -1.4, change_6h: -3.1, change_24h: -6.3, dollar_1h: -420_000, dollar_6h: -1_100_000, dollar_24h: -2_100_000, tokens: 29, top_gainer: "FAKEBOT +21.5%", top_loser: "FAKEMIND -61.4%" },
    ],
    bonding: [
      { token: "FAKEDOG", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.000012, fdv: 12_400, liquidity: 9_800, change_1h: 80.2, change_6h: 210.5, change_24h: 340.0, volume_24h: 48_000, bonding_progress: 62, age: "35m", narrative: "Dog" },
      { token: "FAKECAT", launchpad: "raydium-launchlab", launchpad_label: "Launchlab", price: 0.000008, fdv: 8_100, liquidity: 6_200, change_1h: 45.7, change_6h: 120.3, change_24h: 180.4, volume_24h: 21_500, bonding_progress: 41, age: "2h", narrative: "Cat" },
      { token: "FAKEPUP", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.000004, fdv: 4_200, liquidity: 3_100, change_1h: 22.1, change_6h: 68.9, change_24h: 95.2, volume_24h: 9_800, bonding_progress: 18, age: "1h", narrative: "Dog" },
    ],
    launchpads: [
      { id: "pump-fun", label: "Pump.fun", change_1h: 2.4, change_6h: 5.1, change_24h: 9.8, fdv_change_1h: 1_500_000, fdv_change_6h: 3_200_000, fdv_change_24h: 6_400_000, tokens_7d: 1_240, top_gainer: "FAKEDOG +86.2%", top_loser: "FAKEPUP -42.1%" },
      { id: "raydium-launchlab", label: "Launchlab", change_1h: -1.1, change_6h: -2.6, change_24h: -4.2, fdv_change_1h: -240_000, fdv_change_6h: -560_000, fdv_change_24h: -980_000, tokens_7d: 320, top_gainer: "FAKECAT +45.7%", top_loser: "FAKEFALL -58.3%" },
      { id: "letsbonk-fun", label: "LetsBonk (letsbonk-fun)", change_1h: 0.8, change_6h: 1.9, change_24h: 3.1, fdv_change_1h: 110_000, fdv_change_6h: 260_000, fdv_change_24h: 420_000, tokens_7d: 180, top_gainer: "FAKEBONK +38.4%", top_loser: "FAKEDIP -31.2%" },
    ],
    rugs: [
      { token: "FAKERUG", launchpad: "pump-fun", launchpad_label: "Pump.fun", price: 0.000001, fdv: 800, liquidity: 1_200, down_1h: -42.0, down_6h: -81.5, down_24h: -96.2, value_destroyed: 420_000, liquidity_pulled: 85_000, liquidity_down: -91.4, risk: "Suspected rug, high risk", narrative: "Dog" },
      { token: "FAKEFADE", launchpad: "letsbonk-fun", launchpad_label: "LetsBonk (letsbonk-fun)", price: 0.000002, fdv: 1_500, liquidity: 2_100, down_1h: -31.2, down_6h: -74.0, down_24h: -93.5, value_destroyed: 180_000, liquidity_pulled: 42_000, liquidity_down: -88.1, risk: "Suspected rug, high risk", narrative: "Cat" },
    ],
  };

  const state = {
    launchpad: "all",
    timeframes: { "narrative-board": "24h", "bonding-radar": "24h", "launchpad-league": "24h", "rug-board": "24h" },
    sorts: {
      "narrative-board": { key: "change", dir: "desc" },
      "bonding-radar": { key: "change_24h", dir: "desc" },
      "launchpad-league": { key: "change", dir: "desc" },
      "rug-board": { key: "down", dir: "asc" },
    },
  };

  let data = SAMPLE;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  const updateLastUpdated = (snapshot) => {
    const el = $("#last-updated");
    if (!el) return;
    const when = snapshot.updated ?? snapshot.updatedAt;
    el.textContent = when
      ? `Last updated: ${new Date(when).toLocaleString()} (${snapshot.source ?? "sample"})`
      : "Last updated: not yet loaded";
    const status = $("#data-status");
    if (status) status.textContent = snapshot.error ?? "";
  };

  // Daily Recap is always rendered from the live snapshot, even when
  // a board is empty. A missing value shows "none yet", never a
  // fake name or a fake 0.0% / $0. Biggest loser comes only
  // from data.biggestLoser, which the backend sets to null when no
  // launchpad actually lost money with real tokens.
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
    const items = [
      narrative ? `Winning narrative today: ${narrative.name}, ${fmt.fmtPct(narrative.change_24h)}` : "Winning narrative today: none yet",
      launchpad ? `Winning launchpad today: ${launchpad.label}, ${fmt.fmtPct(launchpad.change_24h)}, ${fmt.fmtSignedUsd(launchpad.fdv_change_24h)}` : "Winning launchpad today: none yet",
      loser ? `Biggest loser launchpad today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}` : "Biggest loser launchpad today: none yet",
      fastest ? `Fastest bonding token today: ${fastest.token}, ${fmt.fmtPct(fastest.change_1h)} in 1 hour` : "Fastest bonding token today: none yet",
      rug ? `Biggest suspected rug today: ${rug.token}, ${fmt.fmtUsd(rug.value_destroyed)} value destroyed` : "Biggest suspected rug today: none yet",
    ];
    const list = $("#recap-list");
    if (list) [...list.querySelectorAll("li")].forEach((li, i) => { if (items[i]) li.textContent = items[i]; });
    const line = $("#biggest-loser-line");
    if (line) {
      line.textContent = loser && loser.top_loser && loser.top_loser !== "none"
        ? `Biggest loser launchpad in dollars today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}. Top losing token from that launchpad: ${loser.top_loser}.`
        : loser
          ? `Biggest loser launchpad in dollars today: ${loser.label}, ${fmt.fmtSignedUsd(loser.fdv_change_24h)}.`
          : "Biggest loser launchpad in dollars today: none yet.";
    }
  };

  const renderAll = () => {
    $("#narrative-board tbody").innerHTML = window.MNR.render.narratives(data, state.timeframes["narrative-board"], state.sorts["narrative-board"]);
    $("#bonding-radar tbody").innerHTML = window.MNR.render.bonding(data, state.timeframes["bonding-radar"], state.launchpad, state.sorts["bonding-radar"]);
    $("#launchpad-league tbody").innerHTML = window.MNR.render.launchpads(data, state.timeframes["launchpad-league"], state.sorts["launchpad-league"]);
    $("#rug-board tbody").innerHTML = window.MNR.render.rugs(data, state.timeframes["rug-board"], state.launchpad, state.sorts["rug-board"]);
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

  const openTokenDetail = async (name) => {
    const t = [...data.bonding, ...data.rugs].find((x) => x.token === name);
    const detail = $("#token-detail");
    detail.hidden = false;
    // Live detail for a real address not in the snapshot: ask the API.
    const live = !t && window.location.protocol !== "file:" ? await fetch(`/api/token/${encodeURIComponent(name)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    const row = t ?? live;
    if (!row) {
      $("#detail-token").textContent = `Token: ${name} (not found)`;
      detail.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    $("#detail-token").textContent = `Token: ${row.token}`;
    $("#detail-narrative").textContent = `Narrative: ${row.narrative ?? "none yet"}`;
    $("#detail-launchpad").textContent = `Launchpad: ${row.launchpad_label ?? row.launchpad ?? "none yet"}`;
    $("#detail-body").innerHTML = `<tr><td>${window.MNR.format.fmtPrice(row.price)}</td><td>` +
      `${window.MNR.format.fmtUsd(row.fdv)}</td><td>${window.MNR.format.fmtUsd(row.liquidity)}</td>` +
      `<td>${(row.securityFlags ?? ["No security data available yet"]).join("; ")}</td></tr>`;
    const chart = $("#detail-chart");
    if (chart) chart.textContent = row.ohlcv?.length
      ? `Price chart: ${row.ohlcv.length} daily candles loaded.`
      : "Price chart: not available yet.";
    detail.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const NUMERIC_SORTS = new Set([
    "change", "dollar", "tokens", "price", "fdv", "liquidity",
    "change_1h", "change_6h", "change_24h", "volume_24h", "bonding_progress", "age",
    "fdv_change", "tokens_7d", "top_gainer", "top_loser",
    "value_destroyed", "liquidity_pulled", "liquidity_down",
  ]);

  document.addEventListener("click", (e) => {
    const sortBtn = e.target.closest("button.sort-btn");
    if (sortBtn) {
      const { board, sort: key } = sortBtn.dataset;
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

    const lpBtn = e.target.closest("button[data-launchpad]");
    if (lpBtn) {
      state.launchpad = lpBtn.dataset.launchpad;
      setPressed("button[data-launchpad]", lpBtn);
      renderAll();
      return;
    }

    const tokenBtn = e.target.closest("button.token-btn");
    if (tokenBtn) {
      openTokenDetail(tokenBtn.dataset.token);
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

  // Stage 8: show loading first, then live data from /api/snapshot.
  // If live data fails, fall back to data/sample.json, then to the
  // embedded SAMPLE, and say so in #data-status. Never a blank page.
  const showLoading = () => {
    const loading = (sel, colspan) => {
      const tbody = document.querySelector(sel);
      if (tbody) tbody.innerHTML = `<tr><td colspan="${colspan}">Loading live data…</td></tr>`;
    };
    loading("#narrative-board tbody", 6);
    loading("#bonding-radar tbody", 11);
    loading("#launchpad-league tbody", 6);
    loading("#rug-board tbody", 7);
  };

  if (window.location.protocol === "file:") {
    renderAll();
    updateLastUpdated({ updated: null });
  } else {
    showLoading();
    fetch("/api/snapshot")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`snapshot failed with status ${r.status}`))))
      .then((json) => { data = json; renderAll(); updateLastUpdated(json); })
      .catch(() => fetch("data/sample.json")
        .then((r) => r.json())
        .then((json) => { data = json; renderAll(); updateLastUpdated({ ...json, updated: new Date().toISOString(), source: "sample", error: "Live data unavailable, showing sample data." }); })
        .catch(() => { renderAll(); updateLastUpdated({ updated: null, error: "Live data unavailable, showing sample data." }); }));
  }
})();
