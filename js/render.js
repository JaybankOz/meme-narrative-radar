const launchpadNames = {
  "pump-fun": "Pump.fun",
  "raydium-launchlab": "Launchlab",
  "letsbonk-fun": "LetsBonk (letsbonk-fun)"
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getTableBody(sectionId) {
  const body = document.querySelector(`#${sectionId} table tbody`);
  if (!body) {
    throw new Error(`Missing table body for ${sectionId}.`);
  }
  return body;
}

function emptyTableRow(body, columnCount, message) {
  body.innerHTML = `<tr><td colspan="${columnCount}">${escapeHtml(message)}</td></tr>`;
}

function tokenLink(token) {
  return `<button type="button" data-token-id="${escapeHtml(token.id)}">${escapeHtml(token.name)}</button>`;
}

function stateClass(value) {
  const number = Number(value);
  return number > 0 ? "gain" : number < 0 ? "loss" : "";
}

function formatSignedMoney(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) {
    return "n/a";
  }

  const amount = Number(value);
  const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${sign}${formatMoney(Math.abs(amount))}`;
}

function sumField(tokens, field) {
  return tokens.reduce((sum, token) => {
    const value = Number(token[field]);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);
}

function renderNarrativeBoard(tokens) {
  const body = getTableBody("narrative-board");
  if (tokens.length === 0) {
    emptyTableRow(body, 6, "No narrative data matches these filters.");
    return;
  }

  const narratives = new Map();
  for (const token of tokens) {
    if (!narratives.has(token.narrative)) {
      narratives.set(token.narrative, []);
    }
    narratives.get(token.narrative).push(token);
  }

  body.innerHTML = Array.from(narratives, ([narrative, group]) => {
    const sorted = [...group].sort((a, b) => b.change_24h_pct - a.change_24h_pct);
    const change = group.reduce((sum, token) => sum + Number(token.change_24h_pct || 0), 0) / group.length;
    const dollarMove = sumField(group, "fdv_change_24h_usd");
    const topGainer = sorted[0];
    const topLoser = sorted[sorted.length - 1];

    return `<tr>
      <td>${escapeHtml(narrative)}</td>
      <td class="${stateClass(change)}">${formatPercent(change)}</td>
      <td class="${stateClass(dollarMove)}">${formatSignedMoney(dollarMove)}</td>
      <td>${group.length}</td>
      <td class="${stateClass(topGainer.change_24h_pct)}">${tokenLink(topGainer)} ${formatPercent(topGainer.change_24h_pct)}</td>
      <td class="${stateClass(topLoser.change_24h_pct)}">${tokenLink(topLoser)} ${formatPercent(topLoser.change_24h_pct)}</td>
    </tr>`;
  }).join("");
}

function renderBondingRadar(tokens) {
  const body = getTableBody("bonding-radar");
  const bondingTokens = tokens.filter(token => token.status === "bonding");
  if (bondingTokens.length === 0) {
    emptyTableRow(body, 10, "No bonding tokens match these filters.");
    return;
  }

  body.innerHTML = bondingTokens.map(token => `<tr>
    <td>${tokenLink(token)}</td>
    <td>${escapeHtml(launchpadNames[token.launchpad] || token.launchpad)}</td>
    <td>${formatMoney(token.price_usd)}</td>
    <td>${formatMoney(token.fdv_usd)}</td>
    <td>${formatMoney(token.liquidity_usd)}</td>
    <td class="${stateClass(token.change_1h_pct)}">${formatPercent(token.change_1h_pct)}</td>
    <td class="${stateClass(token.change_6h_pct)}">${formatPercent(token.change_6h_pct)}</td>
    <td>${formatMoney(token.volume_24h_usd)}</td>
    <td>${formatPercent(token.bonding_progress_pct, false)} to graduation</td>
    <td>${formatAge(token.age_minutes)}</td>
  </tr>`).join("");
}

function renderLaunchpadLeague(tokens) {
  const body = getTableBody("launchpad-league");
  if (tokens.length === 0) {
    emptyTableRow(body, 6, "No launchpad data matches these filters.");
    return;
  }

  const groups = new Map();
  for (const token of tokens) {
    if (!groups.has(token.launchpad)) {
      groups.set(token.launchpad, []);
    }
    groups.get(token.launchpad).push(token);
  }

  body.innerHTML = Array.from(groups, ([launchpad, group]) => {
    const sorted = [...group].sort((a, b) => b.change_24h_pct - a.change_24h_pct);
    const change = group.reduce((sum, token) => sum + Number(token.change_24h_pct || 0), 0) / group.length;
    const dollarMove = sumField(group, "fdv_change_24h_usd");
    const topGainer = sorted[0];
    const topLoser = sorted[sorted.length - 1];
    const launched = Math.max(...group.map(token => Number(token.launchpad_tokens_launched_7d) || 0));

    return `<tr>
      <td>${escapeHtml(launchpadNames[launchpad] || launchpad)}</td>
      <td class="${stateClass(change)}">${formatPercent(change)}</td>
      <td class="${stateClass(dollarMove)}">${formatSignedMoney(dollarMove)}</td>
      <td>${launched}</td>
      <td class="${stateClass(topGainer.change_24h_pct)}">${tokenLink(topGainer)} ${formatPercent(topGainer.change_24h_pct)}</td>
      <td class="${stateClass(topLoser.change_24h_pct)}">${tokenLink(topLoser)} ${formatPercent(topLoser.change_24h_pct)}</td>
    </tr>`;
  }).join("");
}

function renderRugBoard(tokens) {
  const body = getTableBody("rug-board");
  const rugs = tokens.filter(token =>
    token.is_suspected_rug === true &&
    Number(token.change_24h_pct) < -90 &&
    Number(token.liquidity_change_24h_pct) < 0 &&
    Number(token.reserve_in_usd) !== 0
  );

  if (rugs.length === 0) {
    emptyTableRow(body, 7, "No suspected rugs match these filters.");
    return;
  }

  body.innerHTML = rugs.map(token => `<tr>
    <td>${tokenLink(token)}</td>
    <td>${escapeHtml(launchpadNames[token.launchpad] || token.launchpad)}</td>
    <td class="loss">${formatPercent(token.change_24h_pct)}</td>
    <td class="loss">${formatMoney(token.value_destroyed_usd)}</td>
    <td class="loss">${formatMoney(token.liquidity_pulled_usd)}</td>
    <td class="loss">${formatPercent(token.liquidity_change_24h_pct)}</td>
    <td class="high-risk inferred-label">Suspected rug, high risk</td>
  </tr>`).join("");
}
