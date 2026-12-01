import { CONFIG } from "./config.js";
import { getBuildings, getBuildingAt, getMineAt, getTileIndex, getOpponentCountry, hasOpenTile, isPlayerPhase, scoreCampaign } from "./game.js";
import { getRobotPurchaseCost, getResearchStatus, getUpgradeCost } from "./buildings.js";
import { getDefenseRange } from "./combat.js";

let GRID = getGridLayout("standard");
const BUILD_TYPES = ["generator", "factory", "silo", "defense", "radar", "robotFactory", "robotCannon", "researchLab", "atomicSilo", "shield"];
const BUILDING_CARD_GLYPHS = {
  command: `<path d="M5 11 20 4l15 7-2 17H7z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 15h16v9H12z" fill="#263743" stroke="currentColor" stroke-width="1.4"/><path d="M20 15v9M9 10h22M18 7v4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="20" cy="8" r="2" fill="#edf4f2"/>`,
  generator: `<rect x="5" y="9" width="30" height="19" rx="2" fill="#17222b" stroke="currentColor" stroke-width="1.8"/><path d="M16 9 20 4h7v5" fill="#263743" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="m22 11-6 8h5l-2 6 8-10h-5l2-4z" fill="currentColor" stroke="#17222b" stroke-width="1" stroke-linejoin="round"/><path d="M8 13v11m3-11v11m19-11v11" stroke="#edf4f2" stroke-opacity=".65" stroke-width="1.2"/>`,
  factory: `<path d="M5 28V15l9 5v-7l8 6v-6l13 7v8z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 14V7h5v10m11 10v-5h4v5m-13 0v-5h4v5" fill="#263743" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 10h3m12 5 4 2" stroke="#edf4f2" stroke-width="1.2" stroke-linecap="round"/>`,
  silo: `<path d="M4 26h30l3 4H4z" fill="#17222b" stroke="currentColor" stroke-width="1.5"/><path d="M8 28h3m4 0h3m4 0h3m4 0h3" stroke="currentColor" stroke-width="1.2"/><path d="M13 25a5 5 0 0 1 10 0" fill="#263743" stroke="currentColor" stroke-width="1.5"/><path d="m17 23 9-14" stroke="#17222b" stroke-width="7" stroke-linecap="round"/><path d="m17 23 9-14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="m23 10 4-7 7-3-2 8-5 8z" fill="currentColor" stroke="#17222b" stroke-width="1.3" stroke-linejoin="round"/><path d="m24 10-4 1 3-6m4 9 3 3" fill="none" stroke="#17222b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  defense: `<path d="M17 25 27 9" stroke="#17222b" stroke-width="7" stroke-linecap="round"/><path d="M17 25 27 9" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="m24 10 4-7 7-3-2 8-5 8z" fill="currentColor" stroke="#17222b" stroke-width="1.3" stroke-linejoin="round"/><path d="m25 10-4 1 3-6m4 9 3 3" fill="none" stroke="#17222b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="m3 8 7-2 7 2v6c0 6-4 10-7 12-3-2-7-6-7-12z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m7 14 2 2 4-5" fill="none" stroke="#f4efff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  radar: `<path d="M8 27h24l-3 4H11zM20 26V17" fill="#17222b" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 17a12 12 0 0 1 24 0" fill="#263743" stroke="currentColor" stroke-width="1.8"/><path d="M20 17 28 8M20 17h10" fill="none" stroke="#edf4f2" stroke-width="1.5" stroke-linecap="round"/><circle cx="20" cy="17" r="2" fill="currentColor"/>`,
  robotFactory: `<path d="M5 28V15l9 5v-7l8 6v-6l13 7v8z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 15V8h4v10m14 10v-5h4v5" fill="#263743" stroke="currentColor" stroke-width="1.5"/><rect x="17" y="8" width="11" height="9" rx="2" fill="#263743" stroke="currentColor" stroke-width="1.5"/><path d="M22.5 8V5m-2 7h.1m4 0h.1m-4 2h4" stroke="#edf4f2" stroke-width="1.4" stroke-linecap="round"/>`,
  robotCannon: `<path d="M6 24h28v5H6z" fill="#17222b" stroke="currentColor" stroke-width="1.6"/><path d="M12 23a9 9 0 0 1 18 0" fill="#263743" stroke="currentColor" stroke-width="1.8"/><path d="m21 18 9-10 3 3-8 10" fill="#17222b" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="30" cy="8" r="2" fill="#edf4f2"/><path d="M34 5v-3m0 14v-3m-7-4h-3m17 0h-3" stroke="currentColor" stroke-width="1.2"/>`,
  researchLab: `<path d="M15 5h10m-7 0v9l-8 12a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3l-8-12V5" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 23h14l4 6H9z" fill="currentColor" fill-opacity=".4"/><circle cx="18" cy="22" r="1.5" fill="#edf4f2"/><circle cx="23" cy="25" r="1" fill="#edf4f2"/><path d="M18 9h7" stroke="#edf4f2" stroke-width="1.3"/>`,
  atomicSilo: `<path d="M7 28V13l13-9 13 9v15z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 28V15h14v13" fill="#263743" stroke="currentColor" stroke-width="1.5"/><circle cx="20" cy="21" r="1.8" fill="currentColor"/><path d="M18 19 16 15q4-2 6 0l-2 4m2 3 4 1q-1 4-4 4l-1-4m-3-1-3 3q-3-3-1-6l4 1" fill="currentColor" stroke="#17222b" stroke-width=".8" stroke-linejoin="round"/>`,
  shield: `<path d="m20 3 14 5v8c0 8-5 13-14 17C11 29 6 24 6 16V8z" fill="#17222b" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m20 8 9 3v5c0 5-3 9-9 12-6-3-9-7-9-12v-5z" fill="#263743" stroke="currentColor" stroke-width="1.4"/><path d="m15 17 4 4 7-8" fill="none" stroke="#edf4f2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
};
let canvas;
let context;
let activeState = null;
let callbacks = {};
let selection = null;
let hoverCell = null;
let savedGameAvailable = false;
let sceneTime = 0;
let sceneAnimationFrame = 0;
let lastSceneFrame = 0;
let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;
let canvasAnimationCount = 0;
const robotVisualPositions = new Map();

// Wire UI listeners once so rerendering never duplicates events.
export function bindUI(handlers) {
  callbacks = handlers;
  canvas = document.getElementById("battlefield");
  context = canvas.getContext("2d");
  populateCountryOptions();
  document.getElementById("country-select").addEventListener("change", updateCountryBonus);
  updateCountryBonus();
  createBuildingCards();
  document.getElementById("start-button").addEventListener("click", () => callbacks.onStart(
    document.getElementById("difficulty").value,
    document.getElementById("map-size").value,
    document.getElementById("country-select").value
  ));
  document.getElementById("continue-button").addEventListener("click", () => callbacks.onLoad());
  document.getElementById("end-turn-button").addEventListener("click", () => callbacks.onEndTurn());
  document.getElementById("cancel-action-button").addEventListener("click", cancelSelection);
  document.getElementById("help-button").addEventListener("click", () => document.getElementById("help-dialog").showModal());
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-help-topic]");
    if (!button) return;
    const topic = button.dataset.helpTopic;
    const dialog = document.getElementById("help-dialog");
    if (!dialog.open) dialog.showModal();
    requestAnimationFrame(() => document.getElementById(`help-${topic}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  });
  document.getElementById("save-button").addEventListener("click", () => callbacks.onSave());
  document.getElementById("load-button").addEventListener("click", () => callbacks.onLoad());
  document.getElementById("delete-save-button").addEventListener("click", () => callbacks.onDeleteSave());
  document.getElementById("new-game-button").addEventListener("click", () => callbacks.onNewGame());
  document.getElementById("menu-button").addEventListener("click", () => {
    document.getElementById("result-dialog").close();
    callbacks.onMenu();
  });
  document.getElementById("again-button").addEventListener("click", () => {
    document.getElementById("result-dialog").close();
    callbacks.onAgain();
  });
  document.getElementById("sound-toggle").addEventListener("click", () => callbacks.onSoundToggle());
  document.getElementById("volume-slider").addEventListener("input", event => callbacks.onVolume(Number(event.currentTarget.value)));
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", () => { hoverCell = null; draw(activeState); });
  canvas.addEventListener("click", handleCanvasClick);
  canvas.addEventListener("keydown", event => {
    if (event.key === "Escape") cancelSelection();
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (activeState && isPlayerPhase(activeState)) callbacks.onEndTurn();
    }
  });
  window.addEventListener("keydown", event => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "A") return;
    if (event.key === "Escape") cancelSelection();
    if (event.key === "Enter" && document.getElementById("start-screen").hidden && activeState && isPlayerPhase(activeState) && !document.querySelector("dialog[open]")) callbacks.onEndTurn();
    if (event.code === "Space" && document.getElementById("start-screen").hidden && activeState && isPlayerPhase(activeState) && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      callbacks.onEndTurn();
    }
  });
  const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  motionPreference?.addEventListener?.("change", event => {
    reducedMotion = event.matches;
    draw(activeState);
  });
  updateSaveAvailability(false);
  return {
    showStart,
    showGame,
    update,
    setSelection,
    clearSelection: cancelSelection,
    showMessage,
    confirm,
    showResult,
    updateSaveAvailability,
    setSaveStatus,
    setSoundState,
    animateMissile,
    animateInterception,
    animateImpact,
    animateRadarScan,
    animateUpgrade,
    animateDeploy,
    animateRobotMovement
  };
}

function populateCountryOptions() {
  const select = document.getElementById("country-select");
  const options = Object.entries(CONFIG.countries)
    .filter(([, country]) => country.playable)
    .map(([id, country]) => new Option(`${country.flag} ${country.name}`, id));
  select.replaceChildren(...options);
  select.value = "israel";
}

function updateCountryBonus() {
  const country = CONFIG.countries[document.getElementById("country-select").value];
  document.getElementById("country-bonus").textContent = country?.bonus || "";
}

function getCanvasScale() {
  const width = canvas.getBoundingClientRect().width;
  return width > 0 ? canvas.width / width : 1;
}

function getGridLayout(mapSize) {
  const board = CONFIG.mapSizes[mapSize] || CONFIG.mapSizes.standard;
  const tileW = 72;
  const tileH = 36;
  const stepX = tileW / 2;
  const stepY = tileH / 2;
  const islandWidth = (board.columns + board.rows - 2) * stepX + tileW;
  const gap = 170;
  const leftEdge = (CONFIG.board.width - (islandWidth * 2 + gap)) / 2;
  const leftX = leftEdge + (board.rows - 1) * stepX + tileW / 2;
  return {
    leftX,
    rightX: leftX + islandWidth + gap,
    topY: 260,
    tileW,
    tileH,
    cellW: tileW,
    cellH: tileH,
    stepX,
    stepY,
    columns: board.columns,
    rows: board.rows
  };
}

function createBuildingCards() {
  const container = document.getElementById("building-cards");
  container.replaceChildren();
  for (const type of BUILD_TYPES) {
    const definition = CONFIG.structures[type];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "building-card";
    button.dataset.build = type;
    button.setAttribute("aria-label", `Build ${definition.name}, ${definition.cost} Credits, ${definition.health} health. ${definition.description}`);
    button.title = `${definition.description} Health: ${definition.health}.`;
    const iconClass = type === "silo" ? "launcher-card-icon" : type === "defense" ? "defense-card-icon" : "";
    const symbol = `<svg class="structure-card-icon ${iconClass}" viewBox="0 0 40 32" shape-rendering="geometricPrecision" style="color:${definition.color}" aria-hidden="true">${BUILDING_CARD_GLYPHS[type]}</svg>`;
    button.innerHTML = `<span class="card-symbol" aria-hidden="true">${symbol}</span><strong>${definition.name}</strong><small>${definition.cost} CR · ${definition.health} HP</small><span class="card-tooltip">${definition.description}<br>Health: ${definition.health} HP</span>`;
    button.addEventListener("click", () => {
      if (!button.disabled) setSelection({ kind: "build", type });
    });
    container.append(button);
  }
}

// Redraw the battlefield and synchronize the status/command panels.
export function update(state) {
  activeState = state;
  if (!state) return;
  GRID = getGridLayout(state.mapSize);
  document.getElementById("map-size").value = state.mapSize;
  if (CONFIG.countries[state.campaign.playerCountryId]?.playable) {
    document.getElementById("country-select").value = state.campaign.playerCountryId;
    updateCountryBonus();
  }
  document.getElementById("turn-number").textContent = String(state.turn);
  document.getElementById("turn-phase").textContent = state.phase === "build" ? "YOUR BUILD" : state.phase === "attack" ? "YOUR ATTACK" : state.phase === "enemy" ? "ENEMY COMMAND" : state.phase === "resolution" ? "RESOLUTION" : "CAMPAIGN ENDED";
  document.getElementById("credits-value").textContent = state.players.player.credits.toLocaleString();
  document.getElementById("energy-value").textContent = state.players.player.energy.toLocaleString();
  document.getElementById("research-value").textContent = String(state.research.points);
  const base = state.players.player;
  document.getElementById("base-health").textContent = `${base.baseHealth} / ${base.maxBaseHealth}`;
  const playerCountry = CONFIG.countries[state.campaign.playerCountryId];
  const enemyCountry = CONFIG.countries[state.campaign.enemyCountryId];
  document.getElementById("player-country-label").textContent = `${playerCountry.flag} ${playerCountry.name}`;
  document.getElementById("enemy-country-label").textContent = `Enemy: ${enemyCountry.flag} ${enemyCountry.name}`;
  document.getElementById("enemy-country-label").title = enemyCountry.bonus;
  document.getElementById("campaign-progress").textContent = state.campaign.bossFight
    ? "BOSS OPERATION · HARD"
    : `${state.campaign.victories}/4 wins · ${4 - state.campaign.victories} until Iran`;
  document.getElementById("enemy-state").textContent = state.phase === "enemy"
    ? `${enemyCountry.flag} ${enemyCountry.name} · advancing`
    : state.ended ? "Campaign concluded" : `${enemyCountry.flag} ${enemyCountry.name} · enemy idle`;
  document.getElementById("end-turn-button").disabled = !isPlayerPhase(state) || state.busy || state.ended;
  document.getElementById("cancel-action-button").disabled = !selection || !isPlayerPhase(state) || state.busy;
  for (const button of document.querySelectorAll(".building-card")) {
    const definition = CONFIG.structures[button.dataset.build];
    const locked = definition.requiresTech && !state.research.unlocked.includes(definition.requiresTech);
    button.hidden = Boolean(locked);
    button.disabled = Boolean(locked) || state.phase !== "build" || state.busy || state.ended || state.players.player.credits < definition.cost;
    button.classList.toggle("selected", selection?.kind === "build" && selection.type === button.dataset.build);
  }
  const canManageCampaign = isPlayerPhase(state) && !state.busy && !state.ended;
  document.getElementById("new-game-button").disabled = !canManageCampaign;
  document.getElementById("save-button").disabled = !canManageCampaign;
  document.getElementById("load-button").disabled = !canManageCampaign || !savedGameAvailable;
  document.getElementById("delete-save-button").disabled = !canManageCampaign || !savedGameAvailable;
  renderUnits(state);
  document.getElementById("event-log").replaceChildren(...state.log.map(makeLogItem));
  updateSelectionLabel();
  updateHint();
  draw(state);
}

function renderUnits(state) {
  const container = document.getElementById("unit-actions");
  container.replaceChildren();
  const canAct = isPlayerPhase(state) && !state.busy && !state.ended;
  const canBuild = canAct && state.phase === "build";
  for (const factory of getBuildings(state, "player", "robotFactory")) {
    const production = state.robots.find(robot => robot.factoryId === factory.id && robot.status === "building");
    for (const role of ["attacker", "engineer"]) {
      const cost = getRobotPurchaseCost(factory, role);
      const name = role === "engineer" ? "Engineer Robot" : "Assault Robot";
      const button = makeUnitButton(
        production ? `Producing ${production.role === "engineer" ? "Engineer" : "Assault"} Robot` : `Build ${name} · ${cost} CR`,
        "produce", `${factory.id}|${role}`,
        !canBuild || factory.actions.productionUsed || production || state.players.player.credits < cost
      );
      button.title = role === "engineer"
        ? `Level ${factory.level} factory: Engineers on a mine collect ${CONFIG.economy.mineIncomeMin}-${CONFIG.economy.mineIncomeMax} Credits each turn; elsewhere they seek damaged structures and repair 20% each turn.`
        : `Level ${factory.level} factory: Assault Robots remove ${Math.round(CONFIG.robot.attackDamageFraction * 100)}% of a structure's maximum HP each attack turn.`;
      container.append(button);
    }
  }
  for (const silo of getBuildings(state, "player", "silo")) {
    const button = makeUnitButton(`Silo L${silo.level} ${silo.actions.used ? "· fired" : "· ready"}`, "silo", silo.id, !canAct || silo.actions.used || state.players.player.energy < CONFIG.combat.missileEnergy);
    button.classList.toggle("selected", selection?.kind === "missile" && selection.id === silo.id);
    container.append(button);
  }
  for (const silo of getBuildings(state, "player", "atomicSilo")) {
    const ready = silo.specialAmmo > 0;
    const button = makeUnitButton(`Atomic Silo · ${ready ? "warhead ready" : "warhead spent"}`, "atomic", silo.id,
      !canAct || !ready || silo.actions.used || state.players.player.energy < CONFIG.combat.atomicEnergy);
    button.classList.toggle("selected", selection?.kind === "atomic" && selection.id === silo.id);
    button.title = "Single-use warhead; damages the target and four adjacent cells.";
    container.append(button);
  }
  for (const radar of getBuildings(state, "player", "radar")) {
    const range = CONFIG.upgrades.radarRadiusByLevel[radar.level] || 1;
    const button = makeUnitButton(`Radar L${radar.level} · ${range * 2 + 1}×${range * 2 + 1} ${radar.actions.used ? "· scanned" : "· ready"}`, "radar", radar.id, !canAct || radar.actions.used);
    button.classList.toggle("selected", selection?.kind === "radar" && selection.id === radar.id);
    container.append(button);
  }
  for (const defense of getBuildings(state, "player", "defense")) {
    const defenseRange = getDefenseRange(defense);
    const button = makeUnitButton(`Air Defense L${defense.level} · range ${defenseRange}`, "defense", defense.id, !canBuild);
    button.classList.toggle("selected", selection?.kind === "defense" && selection.id === defense.id);
    container.append(button);
  }
  for (const shield of getBuildings(state, "player", "shield")) {
    const range = CONFIG.structures.shield.range + (shield.level >= 3 ? 1 : 0);
    const button = makeUnitButton(`Shield L${shield.level} · range ${range}`, "shield", shield.id, !canBuild);
    button.classList.toggle("selected", selection?.kind === "shield" && selection.id === shield.id);
    container.append(button);
  }
  for (const cannon of getBuildings(state, "player", "robotCannon")) {
    const damage = CONFIG.robot.defense.damage + (cannon.level - 1) * CONFIG.robot.defense.damagePerLevel;
    const button = makeUnitButton(`Robot Cannon L${cannon.level} · range ${CONFIG.robot.defense.range}`, "robotCannon", cannon.id, !canBuild);
    button.classList.toggle("selected", selection?.kind === "robotCannon" && selection.id === cannon.id);
    button.title = `Automatically fires for ${damage} damage at an attacking robot within ${CONFIG.robot.defense.range} tiles once per turn.`;
    container.append(button);
  }
  for (const lab of getBuildings(state, "player", "researchLab")) {
    const output = CONFIG.research.pointsPerLabTurn + lab.level - 1;
    const button = makeUnitButton(`Research Lab L${lab.level} · ${output} RP/turn · ${state.research.points} RP`, "research", lab.id, !canBuild);
    button.classList.toggle("selected", selection?.kind === "research" && selection.id === lab.id);
    button.title = "Choose one available technology to research using stored Research Points.";
    container.append(button);
  }
  if (selection?.kind === "research") {
    for (const project of getResearchStatus(state)) {
      const label = project.researched ? `${project.name} · researched` : `${project.name} · ${project.cost} RP`;
      const button = makeUnitButton(label, "learnResearch", `${selection.id}|${project.id}`,
        !canBuild || state.research.researchUsed || project.researched || !project.available);
      button.title = project.description;
      container.append(button);
    }
  }
  for (const robot of state.robots.filter(item => item.owner === "player" && item.status === "ready")) {
    const robotConfig = robot.role === "engineer" ? CONFIG.robot.engineer : CONFIG.robot;
    const name = robot.role === "engineer" ? "Engineer" : "Assault";
    const button = makeUnitButton(`${name} Robot L${robot.level || 1} ready · ${robot.health} HP`, "robot", robot.id, !canBuild || state.players.player.energy < robotConfig.deployEnergy);
    button.title = robot.role === "engineer"
      ? "Select then deploy on a mine to collect 20-40 Credits per turn, or on another tile to seek damaged structures and repair 20% each turn."
      : `Select then deploy on an open tile. Assault Robots remove ${Math.round(CONFIG.robot.attackDamageFraction * 100)}% of a structure's maximum HP each attack turn.`;
    button.classList.toggle("selected", selection?.kind === "robot" && selection.id === robot.id);
    container.append(button);
  }
  for (const robot of state.robots.filter(item => item.owner === "player" && item.role === "engineer" &&
    !["building", "ready", "destroyed"].includes(item.status))) {
    const status = robot.mineId ? "mining · 20–40 CR/turn"
      : robot.status === "moving" ? "moving to repair"
        : "repair standby";
    const button = makeUnitButton(`Engineer Robot · ${status}`, "robotStatus", robot.id, true);
    container.append(button);
  }
  for (const building of getBuildings(state, "player")) {
    const nextLevel = building.level + 1;
    const cost = getUpgradeCost(nextLevel);
    const label = cost
      ? `Upgrade ${CONFIG.structures[building.type].name} · L${building.level}→L${nextLevel} · ${cost} CR`
      : `${CONFIG.structures[building.type].name} · MAX LEVEL`;
    const button = makeUnitButton(
      label, "upgrade", building.id,
      !canBuild || !cost || building.actions.upgradeUsed || state.players.player.credits < cost
    );
    button.classList.add("upgrade-unit-button");
    button.title = cost ? `${getUpgradeDescription(building)} Cost: ${cost} Credits.` : "This structure is already at maximum level.";
    container.append(button);
  }
}

function makeUnitButton(label, action, id, disabled) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "unit-button";
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.id = id;
  button.disabled = disabled;
  button.addEventListener("click", () => {
    if (!button.disabled) callbacks.onUnitAction(action, id);
  });
  return button;
}

function makeLogItem(entry) {
  const item = document.createElement("li");
  if (entry.kind === "danger") item.classList.add("event-danger");
  const time = document.createElement("time");
  time.dateTime = entry.time;
  time.textContent = `T${entry.turn}`;
  item.append(time, document.createTextNode(entry.message));
  return item;
}

function setSelection(value) {
  if (!value) {
    cancelSelection();
    return;
  }
  selection = value;
  updateSelectionLabel();
  updateHint();
  draw(activeState);
  if (activeState) {
    document.getElementById("cancel-action-button").disabled = !isPlayerPhase(activeState) || activeState.busy;
    for (const button of document.querySelectorAll(".building-card")) button.classList.toggle("selected", value.kind === "build" && button.dataset.build === value.type);
    renderUnits(activeState);
  }
}

function cancelSelection() {
  selection = null;
  updateSelectionLabel();
  updateHint();
  draw(activeState);
  if (activeState) {
    document.getElementById("cancel-action-button").disabled = true;
    renderUnits(activeState);
  }
}

function updateSelectionLabel() {
  const selectedRobot = selection?.kind === "robot"
    ? activeState?.robots.find(robot => robot.id === selection.id)
    : null;
  const labels = {
    missile: "Choose an enemy target",
    atomic: "Choose an enemy target for the atomic strike",
    radar: "Choose an enemy scan sector",
    robot: selectedRobot?.role === "engineer" ? "Choose where to deploy the Engineer Robot" : "Choose where to deploy the Assault Robot",
    defense: "Showing Air Defense coverage; select another action to continue",
    shield: "Showing Shield Projector coverage",
    robotCannon: "Showing Robot Defense Cannon coverage",
    research: "Choose a technology to research at this lab"
  };
  document.getElementById("selection-label").textContent = selection
    ? selection.kind === "build"
      ? `Build ${CONFIG.structures[selection.type].name}`
      : labels[selection.kind] || "Select an action"
    : "Select an action";
}

function getUpgradeDescription(building) {
  const descriptions = {
    command: "+25% maximum health",
    generator: "+15 Energy per turn",
    factory: "+75 Credits per turn",
    silo: "+10 missile damage and +5% accuracy",
    atomicSilo: "+10 atomic damage and +5% accuracy",
    defense: `+10% interception chance${building.level === 2 ? " and +1 range" : ""}`,
    shield: `+10% interception chance${building.level === 2 ? " and +1 range" : ""}`,
    radar: building.level === 1 ? "Expands scans from 3×3 to 5×5" : "+1 turn of radar intel",
    robotFactory: "Builds robots faster, lowers their cost, and improves their combat stats",
    robotCannon: `Fires at enemy Assault Robots within ${CONFIG.robot.defense.range} tiles`,
    researchLab: "+1 Research Point per turn"
  };
  return `${descriptions[building.type] || "Improves structure stats"}; +25% maximum health.`;
}

function updateHint() {
  const selectedRobot = selection?.kind === "robot"
    ? activeState?.robots.find(robot => robot.id === selection.id)
    : null;
  const messages = {
    build: "Choose an open tile on your island; marked Credit Mine tiles are reserved for Engineer Robots.",
    missile: "Choose a revealed enemy tile to launch your missile.",
    atomic: "Choose a revealed enemy tile for the five-cell atomic blast.",
    radar: "Choose a tile on the enemy island to scan a 3×3 sector.",
    robot: selectedRobot?.role === "engineer"
      ? "Deploy on a marked mine for 20-40 Credits each turn, or on an empty tile to send the Engineer toward damaged buildings."
      : "Choose an open tile on your island to deploy the Assault Robot.",
    defense: "Air Defense coverage is shown on your island.",
    shield: "Shield Projector coverage is shown on your island.",
    robotCannon: "Robot Defense Cannon coverage is shown on your island.",
    research: "Select a research project below. Research Points accumulate at the start of each turn."
  };
  document.getElementById("map-hint").textContent = selection ? messages[selection.kind] : "Select a building card, then choose an open tile on your island.";
}

function showStart() {
  stopSceneAnimation();
  document.getElementById("start-screen").hidden = false;
  document.getElementById("game-screen").hidden = true;
  selection = null;
}

function showGame() {
  document.getElementById("start-screen").hidden = true;
  document.getElementById("game-screen").hidden = false;
  startSceneAnimation();
}

function startSceneAnimation() {
  if (sceneAnimationFrame) return;
  lastSceneFrame = performance.now();
  const frame = now => {
    if (document.getElementById("game-screen").hidden) {
      sceneAnimationFrame = 0;
      return;
    }
    const delta = Math.min(50, Math.max(0, now - lastSceneFrame));
    lastSceneFrame = now;
    if (!document.hidden && !reducedMotion) {
      sceneTime += delta;
      if (canvasAnimationCount === 0) draw(activeState);
    }
    sceneAnimationFrame = requestAnimationFrame(frame);
  };
  sceneAnimationFrame = requestAnimationFrame(frame);
}

function stopSceneAnimation() {
  if (sceneAnimationFrame) cancelAnimationFrame(sceneAnimationFrame);
  sceneAnimationFrame = 0;
  robotVisualPositions.clear();
}

function updateSaveAvailability(hasSave) {
  savedGameAvailable = hasSave;
  document.getElementById("continue-button").hidden = !hasSave;
  document.getElementById("load-button").disabled = !hasSave;
  document.getElementById("delete-save-button").disabled = !hasSave;
}

function setSaveStatus(text) {
  document.getElementById("save-status").textContent = text;
}

function setSoundState(enabled, volume) {
  const button = document.getElementById("sound-toggle");
  button.textContent = enabled ? "Sound On" : "Sound Off";
  button.setAttribute("aria-pressed", String(enabled));
  document.getElementById("volume-slider").value = String(volume);
}

function showMessage(message) {
  document.getElementById("message-content").textContent = message;
  document.getElementById("message-dialog").showModal();
}

function confirm(message) {
  return new Promise(resolve => {
    const dialog = document.getElementById("confirm-dialog");
    document.getElementById("confirm-message").textContent = message;
    const onClose = () => resolve(dialog.returnValue === "confirm");
    dialog.addEventListener("close", onClose, { once: true });
    dialog.showModal();
  });
}

function showResult(state, bestScore, saveError = "") {
  const won = state.winner === "player";
  const campaign = state.campaign;
  const enemyCountry = CONFIG.countries[campaign.enemyCountryId];
  const dialog = document.getElementById("result-dialog");
  dialog.classList.toggle("defeat", !won);
  document.getElementById("result-title").textContent = campaign.bossDefeated ? "Campaign Complete" : won ? "Victory" : "Defeat";
  document.getElementById("result-eyebrow").textContent = campaign.bossFight ? "BOSS OPERATION REPORT" : "CAMPAIGN REPORT";
  const nextCountry = campaign.victories >= CONFIG.campaign.winsToBoss
    ? CONFIG.countries[CONFIG.campaign.bossCountry]
    : CONFIG.countries[getOpponentCountry(campaign.playerCountryId, campaign.victories)];
  const progressSummary = campaign.bossDefeated
    ? "Final operation complete — Iran was defeated on Hard."
    : won
      ? campaign.bossFight
        ? "Iran defeated on Hard. Your campaign is complete."
        : `Next operation: ${nextCountry.flag} ${nextCountry.name}${campaign.victories >= CONFIG.campaign.winsToBoss ? " · Hard" : ""}.`
      : `Operation against ${enemyCountry.flag} ${enemyCountry.name} · ${campaign.bossFight ? "Hard · " : ""}${campaign.victories}/4 wins.`;
  const scoreSummary = `${progressSummary} Turn ${state.turn}. Score: ${scoreCampaign(state).toLocaleString()} · Best: ${bestScore.toLocaleString()}`;
  document.getElementById("result-summary").textContent = saveError ? `${scoreSummary} · Save warning: ${saveError}` : scoreSummary;
  const stats = [
    ["Opponent", `${enemyCountry.flag} ${enemyCountry.name}`],
    ["Campaign wins", `${campaign.victories}/4`],
    ["Turns", state.turn], ["Missiles launched", state.stats.missilesLaunched],
    ["Confirmed hits", state.stats.hits], ["Interceptions", state.stats.interceptions],
    ["Structures destroyed", state.stats.buildingsDestroyed], ["Robots deployed", state.stats.robotsDeployed]
  ];
  document.getElementById("result-stats").replaceChildren(...stats.map(([label, value]) => {
    const box = document.createElement("div");
    box.className = "result-stat";
    box.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    box.append(strong);
    return box;
  }));
  document.getElementById("again-button").textContent = campaign.bossDefeated
    ? "New Campaign"
    : won ? `Continue to ${nextCountry.name}` : "Retry Operation";
  document.getElementById("menu-button").textContent = "Return to Main Screen";
  if (!dialog.open) dialog.showModal();
}

function handlePointerMove(event) {
  hoverCell = getCellFromPointer(event);
  draw(activeState);
}

function handleCanvasClick(event) {
  if (!activeState || !selection || !isPlayerPhase(activeState) || activeState.busy || activeState.ended) return;
  const cell = getCellFromPointer(event);
  if (!cell) return;
  callbacks.onCellClick(cell.owner, cell.col, cell.row, selection);
}

// Convert CSS-scaled pointer coordinates into the canvas's internal coordinate system.
function getCellFromPointer(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width;
  const y = (event.clientY - rect.top) * canvas.height / rect.height;
  let nearest = null;
  for (const owner of ["player", "enemy"]) {
    const originX = owner === "player" ? GRID.leftX : GRID.rightX;
    const horizontal = (x - originX) / GRID.stepX;
    const vertical = (y - GRID.topY) / GRID.stepY;
    const col = Math.round((horizontal + vertical) / 2);
    const row = Math.round((vertical - horizontal) / 2);
    if (col < 0 || col >= GRID.columns || row < 0 || row >= GRID.rows) continue;
    const [centerX, centerY] = gridToCanvas(owner, col, row);
    const distance = Math.abs(x - centerX) / GRID.stepX + Math.abs(y - centerY) / GRID.stepY;
    if (distance <= 1 && (!nearest || distance < nearest.distance)) {
      nearest = { owner, col, row, distance };
    }
  }
  if (!nearest) return null;
  return { owner: nearest.owner, col: nearest.col, row: nearest.row };
}

function draw(state, effect = null) {
  if (!context || !canvas) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  drawOcean();
  if (!state) return;
  GRID = getGridLayout(state.mapSize);
  drawIsland("player");
  drawIsland("enemy");
  drawResourceMines(state);
  drawBuildings(state);
  drawFog(state);
  drawRobots(state);
  drawOverlays(state);
  if (effect) drawMissile(effect);
}

function drawResourceMines(state) {
  for (const mine of state.mines || []) {
    if (mine.owner === "enemy" && !state.fog.player[getTileIndex(state, mine.col, mine.row)]?.currentlyVisible) continue;
    const [x, y] = cellCenter(mine.owner, mine.col, mine.row);
    context.save();
    drawDiamondCell(mine.owner, mine.col, mine.row, "#b98c3860", "#f3ca6b88", 1.5, 5);
    context.strokeStyle = "#f3ca6b";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y - 9);
    context.lineTo(x + 6, y - 2);
    context.lineTo(x + 3, y + 5);
    context.lineTo(x - 3, y + 5);
    context.lineTo(x - 6, y - 2);
    context.closePath();
    context.fillStyle = "#e6b951";
    context.fill();
    context.stroke();
    context.fillStyle = "#fff1bd";
    context.font = `700 ${6 * getCanvasScale()}px 'IBM Plex Mono', monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("ORE", x, y + 10);
    context.restore();
  }
}

function drawFog(state) {
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.columns; col += 1) {
      const tile = state.fog.player[getTileIndex(state, col, row)];
      if (tile.currentlyVisible) continue;
      const cell = cellRect("enemy", col, row);
      drawDiamondCell("enemy", col, row, tile.everSeen ? "#08131bc7" : "#030a11e8", "#02080a88", 1);
      if (!tile.everSeen) {
        context.fillStyle = "#b2c2c133";
        context.font = `12px 'IBM Plex Mono', monospace`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("·", cell.x + cell.w / 2, cell.y + cell.h / 2);
      }
    }
  }
}

function drawOcean() {
  const gradient = context.createLinearGradient(0, 0, 1200, 700);
  gradient.addColorStop(0, "#0b2934");
  gradient.addColorStop(.52, "#0a202b");
  gradient.addColorStop(1, "#102b35");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1200, 700);
  context.strokeStyle = "#b0e2d00a";
  context.lineWidth = 1;
  for (let row = 0; row < 10; row += 1) {
    context.beginPath();
    context.moveTo(0, 55 + row * 65);
    context.bezierCurveTo(300, 30 + row * 65, 800, 82 + row * 65, 1200, 45 + row * 65);
    context.stroke();
  }
  if (!reducedMotion) {
    const seconds = sceneTime / 1000;
    context.save();
    context.lineWidth = 1.5;
    for (let index = 0; index < 18; index += 1) {
      const x = ((index * 113 + seconds * (9 + index % 5)) % 1280) - 40;
      const y = 104 + (index * 83) % 512;
      context.globalAlpha = .12 + (index % 3) * .025;
      context.strokeStyle = index % 2 ? "#96e4d8" : "#c2eeea";
      context.beginPath();
      context.ellipse(x, y, 7 + index % 5, 1.5, Math.sin(seconds * .45 + index) * .04, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }
  context.setLineDash([5, 8]);
  context.strokeStyle = "#8ba6a62b";
  context.beginPath();
  context.moveTo(600, 70);
  context.lineTo(600, 620);
  context.stroke();
  context.setLineDash([]);
  drawLabel("NORTH ATLANTIC / SECTOR 07", 600, 83, "#86a2a568", 10, "center");
  context.strokeStyle = "#70d4d11c";
  context.fillStyle = "#70d4d12a";
  for (let index = 0; index < 7; index += 1) {
    const x = 472 + index * 43;
    const y = 188 + (index % 3) * 112;
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x - 9, y);
    context.lineTo(x + 9, y);
    context.moveTo(x, y - 9);
    context.lineTo(x, y + 9);
    context.stroke();
  }
}

function getIslandCorners(owner) {
  const top = gridToCanvas(owner, 0, 0);
  const right = gridToCanvas(owner, GRID.columns - 1, 0);
  const bottom = gridToCanvas(owner, GRID.columns - 1, GRID.rows - 1);
  const left = gridToCanvas(owner, 0, GRID.rows - 1);
  return {
    top: { x: top[0], y: top[1] - GRID.tileH / 2 },
    right: { x: right[0] + GRID.tileW / 2, y: right[1] },
    bottom: { x: bottom[0], y: bottom[1] + GRID.tileH / 2 },
    left: { x: left[0] - GRID.tileW / 2, y: left[1] }
  };
}

function traceIslandTop(corners) {
  context.moveTo(corners.top.x, corners.top.y);
  context.lineTo(corners.right.x, corners.right.y);
  context.lineTo(corners.bottom.x, corners.bottom.y);
  context.lineTo(corners.left.x, corners.left.y);
  context.closePath();
}

function drawPolygon(points, fill, stroke, lineWidth = 1) {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    context.lineTo(points[index].x, points[index].y);
  }
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    context.stroke();
  }
}

function drawDiamondCell(owner, col, row, fill, stroke, lineWidth = 1, inset = 0) {
  const [x, y] = gridToCanvas(owner, col, row);
  const halfW = Math.max(0, GRID.tileW / 2 - inset);
  const halfH = Math.max(0, GRID.tileH / 2 - inset * .45);
  drawPolygon([
    { x, y: y - halfH },
    { x: x + halfW, y },
    { x, y: y + halfH },
    { x: x - halfW, y }
  ], fill, stroke, lineWidth);
}

function drawTerrainFacet(owner, col, row) {
  const [x, y] = gridToCanvas(owner, col, row);
  context.fillStyle = owner === "player" ? "#b6edca0c" : "#ffd2bd0c";
  context.beginPath();
  context.moveTo(x, y - GRID.tileH / 2 + 2);
  context.lineTo(x + GRID.tileW / 2 - 2, y);
  context.lineTo(x, y);
  context.closePath();
  context.fill();
}

function drawIsland(owner) {
  const corners = getIslandCorners(owner);
  const depth = 22;
  const color = owner === "player" ? "#4ca889" : "#b86f5b";
  const topGradient = context.createLinearGradient(0, corners.top.y, 0, corners.bottom.y);
  topGradient.addColorStop(0, owner === "player" ? "#397a64" : "#805342");
  topGradient.addColorStop(1, owner === "player" ? "#1a443d" : "#4a332f");
  context.save();
  context.shadowColor = owner === "player" ? "#56cfac55" : "#ff917855";
  context.shadowBlur = 22;
  context.fillStyle = "#02080b";
  context.beginPath();
  context.ellipse(
    (corners.left.x + corners.right.x) / 2,
    corners.bottom.y + depth + 5,
    Math.max(corners.right.x - corners.left.x, corners.bottom.y - corners.top.y) * .55,
    21,
    0,
    0,
    Math.PI * 2
  );
  context.fill();
  context.shadowBlur = 0;
  drawPolygon([
    corners.right,
    corners.bottom,
    { x: corners.bottom.x, y: corners.bottom.y + depth },
    { x: corners.right.x, y: corners.right.y + depth }
  ], owner === "player" ? "#153b39" : "#452e2c", color, 1.5);
  drawPolygon([
    corners.left,
    corners.bottom,
    { x: corners.bottom.x, y: corners.bottom.y + depth },
    { x: corners.left.x, y: corners.left.y + depth }
  ], owner === "player" ? "#102e32" : "#38282b", color, 1.5);
  context.beginPath();
  traceIslandTop(corners);
  context.fillStyle = topGradient;
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.stroke();
  context.restore();
  drawLabel(
    owner === "player" ? "OUTPOST ALPHA / FRIENDLY" : "OUTPOST BRAVO / HOSTILE",
    corners.left.x + 4,
    corners.top.y - 17,
    owner === "player" ? "#67d6b5" : "#ee947d",
    10,
    "left"
  );
  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.columns; col += 1) {
      const base = owner === "player"
        ? ((col + row) % 2 ? "#28604e" : "#245847")
        : ((col + row) % 2 ? "#65463a" : "#5c4036");
      drawDiamondCell(owner, col, row, base, owner === "player" ? "#a3d8b63d" : "#f1b39b3d", 1);
      if ((col * 3 + row * 5) % 4 === 0) drawTerrainFacet(owner, col, row);
    }
  }
  context.save();
  context.globalAlpha = .38;
  context.strokeStyle = owner === "player" ? "#c8ffe0" : "#ffd2bd";
  context.lineWidth = 1;
  context.beginPath();
  traceIslandTop(corners);
  context.stroke();
  context.restore();
}

function drawBuildings(state) {
  for (const building of state.buildings) {
    if (building.health <= 0) continue;
    const visible = building.owner === "player" || state.fog.player[getTileIndex(state, building.col, building.row)].currentlyVisible;
    if (!visible) continue;
    const cell = cellRect(building.owner, building.col, building.row);
    const definition = CONFIG.structures[building.type];
    const x = cell.x + cell.w / 2;
    const y = cell.y + cell.h / 2 - 5;
    context.save();
    drawStructureGlyph(building.type, x, y, definition.color);
    drawBuildingMotion(building, x, y);
    context.fillStyle = "#07131cdd";
    context.fillRect(cell.x + cell.w - 24, cell.y + 4, 20, 12);
    context.fillStyle = building.level > 1 ? "#ffe39b" : "#9fb7b8";
    context.font = `700 ${8 * getCanvasScale()}px 'IBM Plex Mono', monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`L${building.level}`, cell.x + cell.w - 14, cell.y + 10);
    drawHealthBar(x - 15, cell.y + cell.h - 4, 30, building.health / building.maxHealth, definition.color);
    context.restore();
  }
}

function drawBuildingMotion(building, x, y) {
  if (reducedMotion) return;
  const time = sceneTime / 1000 + (building.col + building.row * 3) * .37;
  context.save();
  if (building.type === "radar") {
    const angle = time * 1.7;
    context.strokeStyle = "#83edff9c";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * 17, y + Math.sin(angle) * 17);
    context.stroke();
    context.fillStyle = "#c8faff";
    context.beginPath();
    context.arc(x + Math.cos(angle) * 17, y + Math.sin(angle) * 17, 1.8, 0, Math.PI * 2);
    context.fill();
  } else if (building.type === "generator") {
    const pulse = (Math.sin(time * 3) + 1) / 2;
    context.globalAlpha = .35 + pulse * .55;
    context.fillStyle = "#9ceeff";
    context.shadowColor = "#65dfff";
    context.shadowBlur = 7 + pulse * 8;
    context.beginPath();
    context.arc(x + 10, y - 10, 2 + pulse * 1.5, 0, Math.PI * 2);
    context.fill();
  } else if (building.type === "factory" || building.type === "robotFactory") {
    for (let puff = 0; puff < 2; puff += 1) {
      const rise = (time * 13 + puff * 10) % 20;
      context.globalAlpha = .28 * (1 - rise / 20);
      context.fillStyle = "#b8c5c2";
      context.beginPath();
      context.arc(x + 10 + Math.sin(time + puff) * 2, y - 17 - rise, 2 + rise * .12, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function drawStructureGlyph(type, x, y, color) {
  if (type === "silo") {
    drawSiloGlyph(x, y, color);
    return;
  }
  if (type === "defense") {
    drawDefenseGlyph(x, y, color);
    return;
  }

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  if (type === "command") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 13, y - 8); context.lineTo(x, y - 15); context.lineTo(x + 13, y - 8);
      context.lineTo(x + 11, y + 12); context.lineTo(x - 11, y + 12); context.closePath();
    });
    fillGlyphPath("#8cb6bd", () => context.rect(x - 7, y - 4, 14, 13), "#263743", 1.2);
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x, y - 4); context.lineTo(x, y + 9);
      context.moveTo(x - 5, y + 2); context.lineTo(x + 5, y + 2);
    }, 1.1);
    context.fillStyle = "#edf4f2";
    context.beginPath(); context.arc(x, y - 11, 1.5, 0, Math.PI * 2); context.fill();
  } else if (type === "generator") {
    fillGlyphPath(color, () => context.roundRect(x - 13, y - 9, 26, 20, 2));
    fillGlyphPath(color, () => {
      context.moveTo(x - 2, y - 8); context.lineTo(x + 5, y - 8); context.lineTo(x + 1, y - 1);
      context.lineTo(x + 7, y - 1); context.lineTo(x - 3, y + 9); context.lineTo(x, y + 2);
      context.lineTo(x - 5, y + 2); context.closePath();
    }, color, 1);
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x - 10, y - 4); context.lineTo(x - 10, y + 6);
      context.moveTo(x + 10, y - 4); context.lineTo(x + 10, y + 6);
    }, 1.1);
    strokeGlyphPath("#17222b", () => {
      context.moveTo(x - 8, y - 4); context.lineTo(x - 8, y + 6);
      context.moveTo(x + 8, y - 4); context.lineTo(x + 8, y + 6);
    }, .8);
  } else if (type === "factory" || type === "robotFactory") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 14, y + 12); context.lineTo(x - 14, y - 1); context.lineTo(x - 6, y + 3);
      context.lineTo(x - 6, y - 5); context.lineTo(x + 1, y + 1); context.lineTo(x + 1, y - 6);
      context.lineTo(x + 14, y + 1); context.lineTo(x + 14, y + 12); context.closePath();
    });
    fillGlyphPath(color, () => context.rect(x - 10, y - 12, 4, 11), "#263743", 1.3);
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x - 9, y - 9); context.lineTo(x - 7, y - 9);
      context.moveTo(x - 10, y + 6); context.lineTo(x - 7, y + 6);
      context.moveTo(x - 1, y + 7); context.lineTo(x + 2, y + 7);
    }, 1);
    if (type === "robotFactory") {
      fillGlyphPath(color, () => context.roundRect(x + 2, y - 11, 11, 9, 2), "#263743", 1.3);
      strokeGlyphPath("#edf4f2", () => {
        context.moveTo(x + 7.5, y - 11); context.lineTo(x + 7.5, y - 14);
        context.moveTo(x + 5, y - 7); context.lineTo(x + 5.2, y - 7);
        context.moveTo(x + 10, y - 7); context.lineTo(x + 10.2, y - 7);
        context.moveTo(x + 5, y - 4); context.lineTo(x + 10, y - 4);
      }, 1.1);
      context.fillStyle = "#edf4f2";
      context.beginPath(); context.arc(x + 7.5, y - 15, 1.2, 0, Math.PI * 2); context.fill();
    }
  } else if (type === "radar") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 12, y + 9); context.lineTo(x + 12, y + 9); context.lineTo(x + 9, y + 13);
      context.lineTo(x - 9, y + 13); context.closePath();
    });
    strokeGlyphPath(color, () => {
      context.moveTo(x, y + 9); context.lineTo(x, y - 3);
      context.arc(x, y - 3, 12, Math.PI, Math.PI * 2);
    }, 1.7);
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x, y - 3); context.lineTo(x + 8, y - 11);
      context.moveTo(x, y - 3); context.lineTo(x + 10, y - 3);
    }, 1.2);
    context.fillStyle = color;
    context.beginPath(); context.arc(x, y - 3, 2, 0, Math.PI * 2); context.fill();
  } else if (type === "robotCannon") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 13, y + 8); context.lineTo(x + 13, y + 8); context.lineTo(x + 16, y + 13);
      context.lineTo(x - 10, y + 13); context.closePath();
    });
    fillGlyphPath(color, () => {
      context.moveTo(x - 8, y + 7); context.arc(x, y + 4, 9, Math.PI, Math.PI * 2);
      context.lineTo(x + 9, y + 7); context.closePath();
    }, "#263743", 1.6);
    fillGlyphPath(color, () => {
      context.moveTo(x + 1, y + 1); context.lineTo(x + 9, y - 11); context.lineTo(x + 14, y - 8);
      context.lineTo(x + 6, y + 4); context.closePath();
    });
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x + 12, y - 13); context.lineTo(x + 15, y - 13);
      context.moveTo(x + 17, y - 10); context.lineTo(x + 17, y - 7);
      context.moveTo(x + 12, y - 4); context.lineTo(x + 15, y - 4);
    }, 1);
  } else if (type === "researchLab") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 4, y - 13); context.lineTo(x + 4, y - 13);
      context.moveTo(x - 2, y - 13); context.lineTo(x - 2, y - 4);
      context.lineTo(x - 10, y + 8); context.quadraticCurveTo(x - 11, y + 12, x - 7, y + 12);
      context.lineTo(x + 7, y + 12); context.quadraticCurveTo(x + 11, y + 12, x + 10, y + 8);
      context.lineTo(x + 2, y - 4); context.lineTo(x + 2, y - 13);
    }, "#17222b", 1.8);
    fillGlyphPath(color, () => {
      context.moveTo(x - 7, y + 5); context.lineTo(x + 7, y + 5);
      context.lineTo(x + 10, y + 10); context.lineTo(x - 10, y + 10); context.closePath();
    }, `${color}88`, 1);
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x - 1, y - 9); context.lineTo(x + 1, y - 9);
      context.moveTo(x - 4, y + 2); context.lineTo(x + 4, y + 2);
    }, 1.1);
    context.fillStyle = "#edf4f2";
    context.beginPath(); context.arc(x + 3, y + 6, 1, 0, Math.PI * 2); context.fill();
  } else if (type === "atomicSilo") {
    fillGlyphPath(color, () => {
      context.moveTo(x - 12, y + 12); context.lineTo(x - 12, y - 7); context.lineTo(x, y - 15);
      context.lineTo(x + 12, y - 7); context.lineTo(x + 12, y + 12); context.closePath();
    });
    fillGlyphPath(color, () => context.rect(x - 7, y - 1, 14, 13), "#263743", 1.2);
    context.fillStyle = color;
    for (let blade = 0; blade < 3; blade += 1) {
      context.save();
      context.translate(x, y + 5);
      context.rotate(blade * Math.PI * 2 / 3);
      context.beginPath();
      context.moveTo(-1.5, -2);
      context.lineTo(-2.5, -6);
      context.lineTo(2.5, -6);
      context.lineTo(1.5, -2);
      context.closePath();
      context.fill();
      context.restore();
    }
    context.beginPath(); context.arc(x, y + 5, 1.8, 0, Math.PI * 2); context.fill();
  } else if (type === "shield") {
    fillGlyphPath(color, () => {
      context.moveTo(x, y - 15); context.lineTo(x + 13, y - 10); context.lineTo(x + 11, y + 2);
      context.quadraticCurveTo(x + 9, y + 10, x, y + 14);
      context.quadraticCurveTo(x - 9, y + 10, x - 11, y + 2);
      context.lineTo(x - 13, y - 10); context.closePath();
    });
    strokeGlyphPath("#edf4f2", () => {
      context.moveTo(x - 6, y); context.lineTo(x - 1, y + 5); context.lineTo(x + 7, y - 5);
    }, 2);
    strokeGlyphPath("#8de7f5", () => {
      context.moveTo(x - 7, y - 8); context.lineTo(x, y - 11); context.lineTo(x + 7, y - 8);
    }, 1);
  }
  context.restore();
}

function fillGlyphPath(color, drawPath, fill = "#17222b", lineWidth = 1.6) {
  context.beginPath();
  drawPath();
  context.fillStyle = fill;
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.fill();
  context.stroke();
}

function strokeGlyphPath(color, drawPath, lineWidth = 1.4) {
  context.beginPath();
  drawPath();
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.stroke();
}

function drawSiloGlyph(x, y, color) {
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.fillStyle = "#17222b";
  context.beginPath();
  context.moveTo(x - 14, y + 10);
  context.lineTo(x + 12, y + 10);
  context.lineTo(x + 15, y + 14);
  context.lineTo(x - 11, y + 14);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = "#76858b";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x - 8, y + 12);
  context.lineTo(x - 4, y + 12);
  context.moveTo(x, y + 12);
  context.lineTo(x + 4, y + 12);
  context.moveTo(x + 8, y + 12);
  context.lineTo(x + 11, y + 12);
  context.stroke();
  context.fillStyle = "#263743";
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x - 5, y + 9);
  context.lineTo(x - 3, y + 3);
  context.quadraticCurveTo(x + 2, y + 1, x + 7, y + 5);
  context.lineTo(x + 6, y + 9);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = "#111c24";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(x - 1, y + 5);
  context.lineTo(x + 8, y - 10);
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x - 1, y + 5);
  context.lineTo(x + 8, y - 10);
  context.stroke();
  context.strokeStyle = "#f4e3df";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + 1, y + 2);
  context.lineTo(x + 6, y - 7);
  context.stroke();
  context.fillStyle = color;
  context.strokeStyle = "#17222b";
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(x + 5, y - 9);
  context.lineTo(x + 10, y - 17);
  context.lineTo(x + 16, y - 21);
  context.lineTo(x + 14, y - 12);
  context.lineTo(x + 8, y - 4);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = "#17222b";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x + 7, y - 8);
  context.lineTo(x + 3, y - 7);
  context.lineTo(x + 5, y - 12);
  context.moveTo(x + 10, y - 4);
  context.lineTo(x + 13, y - 2);
  context.lineTo(x + 15, y - 7);
  context.stroke();
  context.restore();
}

function drawDefenseGlyph(x, y, color) {
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;
  context.fillStyle = "#17222b";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x - 11, y + 10);
  context.lineTo(x + 10, y + 10);
  context.lineTo(x + 13, y + 14);
  context.lineTo(x - 8, y + 14);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = "#111c24";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(x + 2, y + 7);
  context.lineTo(x + 10, y - 8);
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x + 3, y + 7);
  context.lineTo(x + 10, y - 8);
  context.stroke();
  context.strokeStyle = "#f4efff";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + 4, y + 4);
  context.lineTo(x + 8, y - 4);
  context.stroke();
  context.fillStyle = color;
  context.strokeStyle = "#17222b";
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(x + 7, y - 8);
  context.lineTo(x + 12, y - 16);
  context.lineTo(x + 17, y - 19);
  context.lineTo(x + 15, y - 10);
  context.lineTo(x + 10, y - 3);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = "#17222b";
  context.strokeStyle = color;
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(x - 12, y - 8);
  context.lineTo(x - 7, y - 10);
  context.lineTo(x - 2, y - 8);
  context.lineTo(x - 2, y - 2);
  context.quadraticCurveTo(x - 2, y + 5, x - 7, y + 8);
  context.quadraticCurveTo(x - 12, y + 5, x - 12, y - 2);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = "#f4efff";
  context.lineWidth = 1.6;
  context.beginPath();
  context.moveTo(x - 9, y - 2);
  context.lineTo(x - 7, y);
  context.lineTo(x - 4, y - 4);
  context.stroke();
  context.restore();
}

function drawRobots(state) {
  for (const [index, robot] of state.robots.entries()) {
    if (!["deploying", "moving", "attacking", "ready", "working", "mining"].includes(robot.status) || robot.health <= 0) continue;
    const onEnemyIsland = robot.x >= GRID.columns;
    const col = onEnemyIsland ? robot.x - GRID.columns : robot.x;
    if (robot.owner !== "player" && onEnemyIsland && !state.fog.player[getTileIndex(state, col, robot.y)]?.currentlyVisible) continue;
    const visualPosition = robotVisualPositions.get(robot.id) || robotCanvasPosition(robot.x, robot.y);
    const bob = reducedMotion || robotVisualPositions.has(robot.id) ? 0 : Math.sin(sceneTime / 210 + index * 1.8) * 1.8;
    const x = visualPosition.x;
    const y = visualPosition.y + bob;
    const color = robot.role === "engineer"
      ? (robot.owner === "player" ? "#a8e68a" : "#f1d27b")
      : (robot.owner === "player" ? "#8cebc9" : "#ff9c83");
    context.save();
    context.fillStyle = color;
    context.strokeStyle = "#07131c";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y - 13);
    context.lineTo(x + 12, y - 5);
    context.lineTo(x + 10, y + 10);
    context.lineTo(x - 10, y + 10);
    context.lineTo(x - 12, y - 5);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = "#11202a";
    context.fillRect(x - 7, y - 3, 14, 8);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, y - 13);
    context.lineTo(x, y - 19);
    context.stroke();
    context.beginPath();
    context.arc(x, y - 20, 2, 0, Math.PI * 2);
    context.fill();
    if (robot.role === "engineer") {
      context.strokeStyle = "#18351f";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x, y - 2); context.lineTo(x, y + 6);
      context.moveTo(x - 4, y + 2); context.lineTo(x + 4, y + 2);
      context.stroke();
    }
    drawHealthBar(x - 12, y + 14, 24, robot.health / robot.maxHealth, color);
    context.restore();
  }
}

function robotCanvasPosition(gridX, row) {
  const owner = gridX >= GRID.columns ? "enemy" : "player";
  const col = owner === "enemy" ? gridX - GRID.columns : gridX;
  const [x, y] = cellCenter(owner, Math.max(0, Math.min(GRID.columns - 1, col)), row);
  return { x, y };
}

function animateRobotMovement(state, moves = []) {
  const visibleMoves = moves.filter(move => {
    if (move.owner === "player") return true;
    return enemyTileIsVisible(state, move.fromX, move.fromY) && enemyTileIsVisible(state, move.toX, move.toY);
  });
  if (!visibleMoves.length) return Promise.resolve();
  const trajectories = visibleMoves.map(move => ({
    ...move,
    from: robotCanvasPosition(move.fromX, move.fromY),
    to: robotCanvasPosition(move.toX, move.toY)
  }));
  const distance = Math.max(...trajectories.map(move => Math.hypot(move.to.x - move.from.x, move.to.y - move.from.y)));
  const duration = reducedMotion ? 70 : Math.min(1100, Math.max(280, distance * 1.35));
  return new Promise(resolve => {
    beginCanvasAnimation();
    const started = performance.now();
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      for (const move of trajectories) {
        robotVisualPositions.set(move.id, {
          x: move.from.x + (move.to.x - move.from.x) * eased,
          y: move.from.y + (move.to.y - move.from.y) * eased - Math.sin(progress * Math.PI) * 8
        });
      }
      draw(state);
      if (progress < 1) requestAnimationFrame(frame);
      else {
        for (const move of trajectories) robotVisualPositions.delete(move.id);
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function enemyTileIsVisible(state, gridX, row) {
  if (gridX < GRID.columns) return true;
  const col = gridX - GRID.columns;
  return Boolean(state.fog.player[getTileIndex(state, col, row)]?.currentlyVisible);
}

function drawOverlays(state) {
  if (!selection && !hoverCell) return;
  for (const owner of ["player", "enemy"]) {
    for (let row = 0; row < GRID.rows; row += 1) {
      for (let col = 0; col < GRID.columns; col += 1) {
        const isSelectedHover = hoverCell && hoverCell.owner === owner && hoverCell.col === col && hoverCell.row === row;
        const valid = isLegalTarget(state, owner, col, row);
        if (valid) {
          const fill = selection?.kind === "build" || selection?.kind === "robot" ? "#56cfac35" : "#f6ca6330";
          const stroke = selection?.kind === "build" || selection?.kind === "robot" ? "#7ee4c5" : "#f6ca63";
          drawDiamondCell(owner, col, row, fill, stroke, 2, 2);
        }
        if (isSelectedHover) {
          drawDiamondCell(owner, col, row, "#ffffff12", "#ffffff", 2, 3);
        }
      }
    }
  }
  if (selection?.kind === "defense" || selection?.kind === "shield" || selection?.kind === "robotCannon") {
    const defense = state.buildings.find(item => item.id === selection.id);
    if (defense) {
      context.strokeStyle = defense.type === "shield" ? "#8de7f555"
        : defense.type === "robotCannon" ? "#ffb46b77" : "#b9a2ff55";
      context.lineWidth = 2;
      const range = defense.type === "robotCannon" ? CONFIG.robot.defense.range : defense.type === "shield"
        ? CONFIG.structures.shield.range + (defense.level >= 3 ? 1 : 0)
        : getDefenseRange(defense);
      const points = [
        gridToCanvas("player", defense.col + range, defense.row),
        gridToCanvas("player", defense.col, defense.row + range),
        gridToCanvas("player", defense.col - range, defense.row),
        gridToCanvas("player", defense.col, defense.row - range)
      ];
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) context.lineTo(points[index][0], points[index][1]);
      context.closePath();
      context.stroke();
    }
  }
}

function isLegalTarget(state, owner, col, row) {
  if (!selection) return false;
  if (selection.kind === "build") return owner === "player" && hasOpenTile(state, owner, col, row);
  if (selection.kind === "robot") {
    if (owner !== "player" || !hasOpenTile(state, owner, col, row, true)) return false;
    return !state.robots.some(robot => robot.owner === "player" && robot.health > 0 &&
      !["building", "ready", "destroyed"].includes(robot.status) && robot.x === col && robot.y === row);
  }
  if (selection.kind === "radar") return owner === "enemy";
  if (selection.kind === "missile" || selection.kind === "atomic") return owner === "enemy" && state.fog.player[getTileIndex(state, col, row)].everSeen;
  return false;
}

function cellRect(owner, col, row) {
  const [centerX, centerY] = gridToCanvas(owner, col, row);
  return { x: centerX - GRID.tileW / 2, y: centerY - GRID.tileH / 2, w: GRID.tileW, h: GRID.tileH };
}

function cellCenter(owner, col, row) {
  return gridToCanvas(owner, col, row);
}

function gridToCanvas(owner, col, row) {
  const originX = owner === "player" ? GRID.leftX : GRID.rightX;
  return [
    originX + (col - row) * GRID.stepX,
    GRID.topY + (col + row) * GRID.stepY
  ];
}

function drawMissile(effect) {
  const sourceOwner = effect.owner === "player" ? "player" : "enemy";
  const targetOwner = effect.targetOwner;
  const [sx, sy] = cellCenter(sourceOwner, effect.sourceCol, effect.sourceRow);
  const [tx, ty] = cellCenter(targetOwner, effect.col, effect.row);
  const progress = effect.progress;
  const cx = (sx + tx) / 2;
  const cy = Math.min(sy, ty) - 155;
  const positionAt = value => ({
    x: (1 - value) ** 2 * sx + 2 * (1 - value) * value * cx + value ** 2 * tx,
    y: (1 - value) ** 2 * sy + 2 * (1 - value) * value * cy + value ** 2 * ty
  });
  const { x, y } = positionAt(progress);
  const tangentX = 2 * (1 - progress) * (cx - sx) + 2 * progress * (tx - cx);
  const tangentY = 2 * (1 - progress) * (cy - sy) + 2 * progress * (ty - cy);
  const angle = Math.atan2(tangentY, tangentX);
  const accent = effect.atomic ? "#d7ff89" : effect.owner === "player" ? "#77e5ca" : "#ff9b7b";

  context.save();
  context.strokeStyle = "#ffd27788";
  context.lineWidth = 2.5;
  const trailStart = Math.max(0, progress - .19);
  const firstPoint = positionAt(trailStart);
  context.beginPath();
  context.moveTo(firstPoint.x, firstPoint.y);
  for (let step = 1; step <= 12; step += 1) {
    const point = positionAt(trailStart + (progress - trailStart) * step / 12);
    context.lineTo(point.x, point.y);
  }
  context.stroke();

  for (let puff = 1; puff <= 5 && progress > 0; puff += 1) {
    const trailProgress = Math.max(0, progress - puff * .026);
    const point = positionAt(trailProgress);
    const fade = 1 - puff / 6;
    context.globalAlpha = fade * .4;
    context.fillStyle = puff % 2 ? "#d5d3c4" : "#ffbc78";
    context.beginPath();
    context.arc(point.x, point.y, 2 + fade * 2, 0, Math.PI * 2);
    context.fill();
  }

  context.translate(x, y);
  context.rotate(angle);
  context.globalAlpha = 1;
  const flame = context.createLinearGradient(-30, 0, -11, 0);
  flame.addColorStop(0, "#ff713f00");
  flame.addColorStop(.45, "#ff713f");
  flame.addColorStop(1, "#fff5b3");
  context.fillStyle = flame;
  context.shadowColor = "#ff713f";
  context.shadowBlur = 18;
  context.beginPath();
  context.moveTo(-12, -3);
  context.lineTo(-29 - Math.sin(progress * 72) * 2, 0);
  context.lineTo(-12, 3);
  context.closePath();
  context.fill();

  context.shadowBlur = 0;
  context.fillStyle = "#263844";
  context.strokeStyle = "#07131c";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(-9, -3);
  context.lineTo(-16, -8);
  context.lineTo(-14, -2);
  context.lineTo(-9, -1);
  context.closePath();
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(-9, 3);
  context.lineTo(-16, 8);
  context.lineTo(-14, 2);
  context.lineTo(-9, 1);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = "#dce8e7";
  context.beginPath();
  context.moveTo(-13, -3);
  context.lineTo(9, -3);
  context.lineTo(17, 0);
  context.lineTo(9, 3);
  context.lineTo(-13, 3);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = accent;
  context.fillRect(-6, -2, 8, 4);
  context.fillStyle = "#233947";
  context.beginPath();
  context.ellipse(4, 0, 3, 1.7, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function animateMissile(state, missile) {
  return new Promise(resolve => {
    beginCanvasAnimation();
    const started = performance.now();
    const duration = 1200;
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration);
      draw(state, { ...missile, progress });
      if (progress < 1) requestAnimationFrame(frame);
      else {
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function animateInterception(state, outcome, defendedOwner) {
  if (!outcome.interceptor) return Promise.resolve();
  return new Promise(resolve => {
    beginCanvasAnimation();
    const started = performance.now();
    const duration = 520;
    const [sx, sy] = cellCenter(defendedOwner, outcome.interceptor.col, outcome.interceptor.row);
    const [tx, ty] = cellCenter(defendedOwner, outcome.impactCol, outcome.impactRow);
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration);
      const x = sx + (tx - sx) * progress;
      const y = sy + (ty - sy) * progress - Math.sin(progress * Math.PI) * 24;
      draw(state);
      context.save();
      context.setLineDash([6, 5]);
      context.strokeStyle = "#82edff99";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(x, y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = "#c8faff";
      context.shadowColor = "#48dfff";
      context.shadowBlur = 20;
      context.beginPath();
      context.arc(x, y, 5 + Math.sin(progress * Math.PI) * 2, 0, Math.PI * 2);
      context.fill();
      context.restore();
      if (progress < 1) requestAnimationFrame(frame);
      else {
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function animateImpact(state, outcome, owner) {
  return new Promise(resolve => {
    beginCanvasAnimation();
    const start = performance.now();
    const duration = outcome.intercepted ? 380 : outcome.atomic ? 1250 : 780;
    const frame = now => {
      const progress = Math.min(1, (now - start) / duration);
      draw(state);
      const [x, y] = cellCenter(owner, outcome.impactCol, outcome.impactRow);
      const color = outcome.intercepted ? "#8de7f5" : outcome.atomic ? "#c5e87a" : "#ffad68";
      if (!outcome.intercepted && progress < .68) {
        const fall = progress / .68;
        const easedFall = fall * fall;
        const bombY = y - 100 * (1 - easedFall);
        const bombX = x + Math.sin(fall * Math.PI) * 10;
        drawBombTrail(x, y, bombX, bombY, fall);
        drawBomb(bombX, bombY, fall);
      } else {
        const blastProgress = outcome.intercepted ? progress : (progress - .68) / .32;
        if (outcome.atomic && !outcome.intercepted) drawAtomicBlast(x, y, blastProgress);
        else drawExplosion(x, y, blastProgress, color);
      }
      if (progress < 1) requestAnimationFrame(frame);
      else {
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function drawAtomicBlast(x, y, progress) {
  const fade = 1 - progress;
  context.save();
  context.globalAlpha = fade;
  context.shadowColor = "#d9ff91";
  context.shadowBlur = 34 * fade;
  context.strokeStyle = "#eaffb2";
  context.lineWidth = Math.max(2, 7 - progress * 5);
  context.beginPath();
  context.arc(x, y, 12 + progress * 150, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = "#a8e87a";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, 8 + progress * 96, 0, Math.PI * 2);
  context.stroke();

  context.globalAlpha = fade * .65;
  context.fillStyle = "#d7ff89";
  context.beginPath();
  context.moveTo(x - 9, y);
  context.bezierCurveTo(x - 13, y - 28, x - 29, y - 46 - progress * 22, x - 18, y - 60 - progress * 30);
  context.bezierCurveTo(x - 38, y - 84 - progress * 24, x - 18, y - 112 - progress * 20, x, y - 96 - progress * 24);
  context.bezierCurveTo(x + 18, y - 112 - progress * 20, x + 38, y - 84 - progress * 24, x + 18, y - 60 - progress * 30);
  context.bezierCurveTo(x + 29, y - 46 - progress * 22, x + 13, y - 28, x + 9, y);
  context.closePath();
  context.fill();
  context.restore();
}

function drawBombTrail(x, y, bombX, bombY, progress) {
  context.save();
  context.globalAlpha = .6 * (1 - progress * .45);
  context.strokeStyle = "#ffbf78";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, y - 10);
  context.lineTo(bombX, bombY - 12);
  context.stroke();
  context.restore();
}

function drawBomb(x, y, progress) {
  context.save();
  context.translate(x, y);
  context.rotate(Math.PI / 2 + Math.sin(progress * Math.PI) * .14);
  context.shadowColor = "#ff9a54";
  context.shadowBlur = 12;
  context.fillStyle = "#273640";
  context.strokeStyle = "#d7e1dc";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(-10, -5);
  context.lineTo(5, -5);
  context.lineTo(12, 0);
  context.lineTo(5, 5);
  context.lineTo(-10, 5);
  context.closePath();
  context.fill();
  context.stroke();
  context.shadowBlur = 0;
  context.fillStyle = "#f2ae57";
  context.fillRect(-3, -3, 4, 6);
  context.fillStyle = "#273640";
  context.beginPath();
  context.moveTo(-8, -5);
  context.lineTo(-14, -10);
  context.lineTo(-12, -3);
  context.lineTo(-8, -2);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(-8, 5);
  context.lineTo(-14, 10);
  context.lineTo(-12, 3);
  context.lineTo(-8, 2);
  context.closePath();
  context.fill();
  context.restore();
}

function drawExplosion(x, y, progress, color) {
  const fade = 1 - progress;
  const radius = 6 + progress * 43;
  context.save();
  context.globalAlpha = fade;
  context.shadowColor = color;
  context.shadowBlur = 20 * fade;
  context.strokeStyle = color;
  context.lineWidth = Math.max(1, 5 - progress * 4);
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = fade * .35;
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius * .46, 0, Math.PI * 2);
  context.fill();
  if (color === "#ffad68") {
    context.globalAlpha = fade * .14;
    context.fillStyle = "#4b4541";
    context.beginPath();
    context.arc(x, y - progress * 17, 8 + progress * 19, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = fade;
  for (let spark = 0; spark < 8; spark += 1) {
    const angle = spark * Math.PI / 4;
    const sparkDistance = progress * (24 + spark % 3 * 6);
    context.fillStyle = spark % 2 ? "#fff0bc" : color;
    context.beginPath();
    context.arc(x + Math.cos(angle) * sparkDistance, y + Math.sin(angle) * sparkDistance, 2 * fade, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function animateRadarScan(state, owner, col, row, radius) {
  return new Promise(resolve => {
    beginCanvasAnimation();
    const started = performance.now();
    const duration = 620;
    const [x, y] = cellCenter(owner, col, row);
    const maxRadius = Math.max(GRID.stepX, GRID.stepY) * (radius * 2 + 1);
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration);
      draw(state);
      context.save();
      context.globalAlpha = 1 - progress;
      context.strokeStyle = "#81edff";
      context.lineWidth = 3;
      context.shadowColor = "#39cce9";
      context.shadowBlur = 15;
      context.beginPath();
      context.arc(x, y, 8 + maxRadius * progress, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = (1 - progress) * .22;
      context.fillStyle = "#6bdff1";
      const span = radius + .5;
      const area = [
        gridToCanvas(owner, col - span, row - span),
        gridToCanvas(owner, col + span, row - span),
        gridToCanvas(owner, col + span, row + span),
        gridToCanvas(owner, col - span, row + span)
      ];
      context.beginPath();
      context.moveTo(area[0][0], area[0][1]);
      for (let index = 1; index < area.length; index += 1) context.lineTo(area[index][0], area[index][1]);
      context.closePath();
      context.fill();
      context.restore();
      if (progress < 1) requestAnimationFrame(frame);
      else {
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function animateUpgrade(state, building) {
  return new Promise(resolve => {
    beginCanvasAnimation();
    const started = performance.now();
    const duration = 520;
    const [x, y] = cellCenter(building.owner, building.col, building.row);
    const frame = now => {
      const progress = Math.min(1, (now - started) / duration);
      draw(state);
      context.save();
      context.globalAlpha = 1 - progress;
      context.strokeStyle = "#ffe39b";
      context.lineWidth = 3;
      context.shadowColor = "#ffd26e";
      context.shadowBlur = 18;
      context.beginPath();
      context.arc(x, y, 12 + progress * 36, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1 - progress;
      context.fillStyle = "#fff0b7";
      context.font = `700 ${14 * getCanvasScale()}px 'IBM Plex Mono', monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(`LEVEL ${building.level}`, x, y - 25 - progress * 20);
      context.restore();
      if (progress < 1) requestAnimationFrame(frame);
      else {
        draw(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function animateDeploy(state, robot) {
  return new Promise(resolve => {
    beginCanvasAnimation();
    const start = performance.now();
    const frame = now => {
      const progress = Math.min(1, (now - start) / 350);
      draw(state);
      const owner = robot.owner;
      const col = robot.x >= GRID.columns ? robot.x - GRID.columns : robot.x;
      const [x, y] = cellCenter(owner, col, robot.y);
      context.save();
      context.strokeStyle = `rgba(111, 230, 195, ${1 - progress})`;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, 12 + progress * 35, 0, Math.PI * 2);
      context.stroke();
      context.restore();
      if (progress < 1) requestAnimationFrame(frame);
      else {
        update(state);
        endCanvasAnimation();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function beginCanvasAnimation() {
  canvasAnimationCount += 1;
}

function endCanvasAnimation() {
  canvasAnimationCount = Math.max(0, canvasAnimationCount - 1);
}

function drawHealthBar(x, y, width, ratio, color) {
  context.fillStyle = "#07131c";
  context.fillRect(x, y, width, 4);
  context.fillStyle = ratio > .3 ? color : "#ff6d68";
  context.fillRect(x, y, width * Math.max(0, ratio), 4);
}

function drawLabel(text, x, y, color, size, align) {
  context.fillStyle = color;
  context.font = `500 ${size * getCanvasScale()}px 'IBM Plex Mono', monospace`;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillText(text, x, y);
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

export function getSelection() {
  return selection;
}
