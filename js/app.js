const timeframeMinutes = {
  "1h": 60,
  "6h": 360,
  "24h": 1440
};

async function startApp() {
  try {
    const response = await fetch("data/sample.json");
    if (!response.ok) {
      throw new Error(`Sample data request failed with status ${response.status}.`);
    }

    const tokens = await response.json();
    if (!Array.isArray(tokens)) {
      throw new TypeError("Sample data must be an array.");
    }

    const boardRenderers = {
      "narrative-board": renderNarrativeBoard,
      "bonding-radar": renderBondingRadar,
      "launchpad-league": renderLaunchpadLeague,
      "rug-board": renderRugBoard
    };
    const activeTimeframes = Object.fromEntries(
      Object.keys(boardRenderers).map(boardId => [boardId, "24h"])
    );
    let activeLaunchpad = "all";

    function filteredTokensForBoard(boardId) {
      const maxAge = timeframeMinutes[activeTimeframes[boardId]];
      return tokens.filter(token =>
        Number.isFinite(token.age_minutes) &&
        token.age_minutes <= maxAge &&
        (activeLaunchpad === "all" || token.launchpad === activeLaunchpad)
      );
    }

    function renderBoard(boardId) {
      boardRenderers[boardId](filteredTokensForBoard(boardId));
    }

    function renderBoards() {
      Object.keys(boardRenderers).forEach(renderBoard);
    }

    document.querySelectorAll("[data-timeframe]").forEach(button => {
      button.addEventListener("click", () => {
        const section = button.closest("section");
        if (!section || !Object.prototype.hasOwnProperty.call(activeTimeframes, section.id)) {
          return;
        }

        activeTimeframes[section.id] = button.dataset.timeframe;
        section.querySelectorAll("[data-timeframe]").forEach(option => {
          option.setAttribute("aria-pressed", String(option === button));
        });
        renderBoard(section.id);
      });
    });

    document.querySelectorAll("[data-launchpad]").forEach(button => {
      button.addEventListener("click", () => {
        activeLaunchpad = button.dataset.launchpad;
        document.querySelectorAll("[data-launchpad]").forEach(option => {
          option.setAttribute("aria-pressed", String(option === button));
        });
        renderBoards();
      });
    });

    document.addEventListener("click", event => {
      if (!(event.target instanceof Element)) {
        return;
      }

      const button = event.target.closest("button[data-token-id]");
      if (!button) {
        return;
      }

      const token = tokens.find(item => item.id === button.dataset.tokenId);
      if (!token) {
        return;
      }

      const detail = document.querySelector("#token-detail");
      const paragraphs = detail.querySelectorAll(":scope > p");
      const cells = detail.querySelectorAll("table tbody td");

      paragraphs[0].textContent = `Fake sample data for ${token.name}.`;
      paragraphs[1].textContent = `Token: ${token.name}`;
      paragraphs[2].textContent = `Narrative: ${token.narrative}`;
      paragraphs[3].textContent = `Launchpad: ${token.launchpad}`;
      paragraphs[4].textContent = "Price chart: unavailable in sample data.";
      cells[0].textContent = formatMoney(token.price_usd);
      cells[1].textContent = formatMoney(token.fdv_usd);
      cells[2].textContent = formatMoney(token.liquidity_usd);
      cells[3].textContent = Array.isArray(token.security_flags) && token.security_flags.length > 0
        ? token.security_flags.join(", ")
        : "No sample flags provided";
      detail.hidden = false;
    });

    renderBoards();
  } catch (error) {
    const header = document.querySelector("header");
    const note = document.createElement("p");
    note.setAttribute("role", "alert");
    note.textContent = error instanceof Error
      ? `Sample data could not be loaded: ${error.message}`
      : "Sample data could not be loaded. Check the local server and reload.";
    header.append(note);
  }
}

startApp();