import { CONFIG, SAVE_KEY, SAVE_VERSION, SETTINGS_KEY, BEST_SCORE_KEY } from "./config.js";
import { createResourceMines } from "./game.js";

// Keep browser persistence isolated from game rules and DOM code.
export function saveGame(state) {
  const payload = { version: SAVE_VERSION, savedAt: new Date().toISOString(), state: structuredClone(state) };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  return payload.savedAt;
}

export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) throw new Error("No saved campaign was found.");
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error("The save file is damaged and cannot be read.");
  }
  if (!payload || ![1, 2, 3, 4, 5, 6, SAVE_VERSION].includes(payload.version)) {
    throw new Error("This save file is unsupported or incomplete.");
  }
  const state = payload.version === SAVE_VERSION ? payload.state : migrateLegacyState(payload.state, payload.version);
  if (!isValidState(state)) throw new Error("This save file is unsupported or incomplete.");
  if (payload.version !== SAVE_VERSION) saveGame(state);
  return state;
}

export function hasSavedGame() {
  return localStorage.getItem(SAVE_KEY) !== null;
}

export function deleteSavedGame() {
  localStorage.removeItem(SAVE_KEY);
}

export function loadSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return { sound: value.sound !== false, volume: Number.isFinite(value.volume) ? Math.max(0, Math.min(1, value.volume)) : 0.25 };
  } catch {
    return { sound: true, volume: 0.25 };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getBestScore() {
  const value = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
  return Number.isFinite(value) ? value : 0;
}

export function setBestScore(score) {
  if (score > getBestScore()) localStorage.setItem(BEST_SCORE_KEY, String(score));
  return getBestScore();
}

function isValidState(state) {
  if (!state || state.version !== SAVE_VERSION || !Number.isInteger(state.turn) || state.turn < 1) return false;
  const board = CONFIG.mapSizes[state.mapSize];
  if (!board) return false;
  if (!["player", "enemy"].includes(state.currentPlayer) || !["build", "attack", "ended"].includes(state.phase)) return false;
  if (typeof state.ended !== "boolean" || state.ended !== (state.phase === "ended")) return false;
  if ((state.phase === "build" || state.phase === "attack") && state.currentPlayer !== "player") return false;
  if (!CONFIG.difficulty[state.difficulty] || !state.players || !state.players.player || !state.players.enemy ||
      !Array.isArray(state.buildings) || !Array.isArray(state.robots) || !Number.isInteger(state.nextId) || state.nextId < 1 ||
      !Array.isArray(state.mines) || !state.mines.every(mine => mine &&
        typeof mine.id === "string" && ["player", "enemy"].includes(mine.owner) &&
        Number.isInteger(mine.col) && mine.col >= 0 && mine.col < board.columns &&
        Number.isInteger(mine.row) && mine.row >= 0 && mine.row < board.rows)) return false;
  const campaign = state.campaign;
  if (!campaign || !CONFIG.countries[campaign.playerCountryId] || campaign.playerCountryId === CONFIG.campaign.bossCountry ||
      !CONFIG.countries[campaign.enemyCountryId] || campaign.enemyCountryId === campaign.playerCountryId ||
      !Number.isInteger(campaign.victories) || campaign.victories < 0 || campaign.victories > CONFIG.campaign.winsToBoss ||
      !CONFIG.difficulty[campaign.selectedDifficulty] || typeof campaign.bossFight !== "boolean" ||
      typeof campaign.bossDefeated !== "boolean" || typeof campaign.progressionApplied !== "boolean" ||
      (campaign.bossFight && (campaign.enemyCountryId !== CONFIG.campaign.bossCountry ||
        campaign.victories < CONFIG.campaign.winsToBoss || state.difficulty !== "hard")) ||
      (!campaign.bossFight && !CONFIG.countries[campaign.enemyCountryId].playable) ||
      (campaign.bossDefeated && (!campaign.bossFight || state.winner !== "player" || !state.ended)) ||
      (state.ended && !campaign.progressionApplied)) return false;
  const research = state.research;
  if (!research || !Number.isInteger(research.points) || research.points < 0 ||
      !Array.isArray(research.unlocked) || new Set(research.unlocked).size !== research.unlocked.length ||
      !research.unlocked.every(project => Object.prototype.hasOwnProperty.call(CONFIG.research.projects, project)) ||
      typeof research.researchUsed !== "boolean") return false;
  for (const owner of ["player", "enemy"]) {
    const player = state.players[owner];
    if (!player || !Number.isFinite(player.credits) || player.credits < 0 || !Number.isFinite(player.energy) || player.energy < 0 ||
        !Number.isFinite(player.baseHealth) || player.baseHealth < 0 || !Number.isFinite(player.maxBaseHealth) ||
        player.maxBaseHealth < 1 || player.baseHealth > player.maxBaseHealth) return false;
  }
  if (state.ended) {
    if (!["player", "enemy"].includes(state.winner)) return false;
    const winnerAlive = state.buildings.some(item => item && item.owner === state.winner && item.type === "command" && item.health > 0);
    const loserAlive = state.buildings.some(item => item && item.owner !== state.winner && item.type === "command" && item.health > 0);
    if (!winnerAlive || loserAlive) return false;
  } else if (!["player", "enemy"].every(owner =>
    state.buildings.some(item => item && item.owner === owner && item.type === "command" && item.health > 0)
  )) return false;
  return state.buildings.every(item => item &&
    typeof item.id === "string" && ["player", "enemy"].includes(item.owner) &&
    Object.prototype.hasOwnProperty.call(CONFIG.structures, item.type) &&
    Number.isInteger(item.col) && item.col >= 0 && item.col < board.columns &&
    Number.isInteger(item.row) && item.row >= 0 && item.row < board.rows &&
    Number.isInteger(item.level) && item.level >= 1 && item.level <= CONFIG.upgrades.maxLevel &&
    Number.isFinite(item.health) && item.health >= 0 && Number.isFinite(item.maxHealth) && item.maxHealth > 0 && item.health <= item.maxHealth &&
    (item.type !== "atomicSilo" || Number.isInteger(item.specialAmmo) && item.specialAmmo >= 0 && item.specialAmmo <= 1) &&
    item.actions && typeof item.actions.used === "boolean" && typeof item.actions.productionUsed === "boolean" &&
    typeof item.actions.upgradeUsed === "boolean" && typeof item.actions.robotDefenseUsed === "boolean"
  ) && state.robots.every(robot => robot &&
    typeof robot.id === "string" && ["player", "enemy"].includes(robot.owner) &&
    ["attacker", "engineer"].includes(robot.role) &&
    ["building", "ready", "deploying", "moving", "attacking", "working", "mining", "destroyed"].includes(robot.status) &&
    Number.isInteger(robot.level) && robot.level >= 1 && robot.level <= CONFIG.upgrades.maxLevel &&
    Number.isFinite(robot.health) && robot.health >= 0 && Number.isFinite(robot.maxHealth) && robot.maxHealth > 0 && robot.health <= robot.maxHealth &&
    (robot.mineId === undefined || robot.mineId === null || state.mines.some(mine => mine.id === robot.mineId && mine.owner === robot.owner)) &&
    Number.isInteger(robot.x) && robot.x >= 0 && robot.x < board.columns * 2 && Number.isInteger(robot.y) && robot.y >= 0 && robot.y < board.rows
  ) && state.fog && ["player", "enemy"].every(owner =>
    Array.isArray(state.fog[owner]) && state.fog[owner].length === board.columns * board.rows &&
    state.fog[owner].every(tile => tile && typeof tile.everSeen === "boolean" && typeof tile.currentlyVisible === "boolean" && Number.isInteger(tile.expiresAt))
  ) && state.stats && ["missilesLaunched", "hits", "interceptions", "buildingsDestroyed", "robotsDeployed", "damageDealt"].every(key =>
    Number.isFinite(state.stats[key]) && state.stats[key] >= 0
  ) && Array.isArray(state.log) && state.log.length <= 20 && state.log.every(entry =>
    entry && typeof entry.message === "string" && Number.isInteger(entry.turn) && typeof entry.time === "string"
  );
}

function migrateLegacyState(oldState, version) {
  if (!oldState || !Array.isArray(oldState.buildings) || !Array.isArray(oldState.robots)) return null;
  const state = structuredClone(oldState);
  state.version = SAVE_VERSION;
  if (version < 3 || !CONFIG.mapSizes[state.mapSize]) state.mapSize = "standard";
  if (!state.campaign) {
    const enemyCountryId = Object.keys(CONFIG.countries).find(id => CONFIG.countries[id].playable);
    state.campaign = {
      playerCountryId: "independent",
      enemyCountryId,
      victories: 0,
      selectedDifficulty: CONFIG.difficulty[state.difficulty] ? state.difficulty : "normal",
      bossFight: false,
      bossDefeated: false,
      progressionApplied: Boolean(state.ended)
    };
  }
  if (!state.research || typeof state.research !== "object") state.research = {};
  if (!Number.isInteger(state.research.points) || state.research.points < 0) state.research.points = 0;
  if (!Array.isArray(state.research.unlocked)) state.research.unlocked = [];
  state.research.unlocked = state.research.unlocked.filter(project =>
    Object.prototype.hasOwnProperty.call(CONFIG.research.projects, project)
  );
  if (typeof state.research.researchUsed !== "boolean") state.research.researchUsed = false;
  for (const building of state.buildings) {
    if (!building.actions || typeof building.actions !== "object") building.actions = {};
    if (version === 1 || !Number.isInteger(building.level)) building.level = 1;
    if (typeof building.actions.used !== "boolean") building.actions.used = false;
    if (typeof building.actions.productionUsed !== "boolean") building.actions.productionUsed = false;
    if (typeof building.actions.upgradeUsed !== "boolean") building.actions.upgradeUsed = false;
    if (typeof building.actions.robotDefenseUsed !== "boolean") building.actions.robotDefenseUsed = false;
  }
  for (const robot of state.robots) {
    if (version === 1 || !Number.isInteger(robot.level)) robot.level = 1;
    if (robot.role !== "engineer") robot.role = "attacker";
    if (!Number.isFinite(robot.maxHealth)) robot.maxHealth = robot.health;
    if (typeof robot.mineId !== "string") robot.mineId = null;
  }
  if (!Array.isArray(state.mines)) createResourceMines(state);
  return state;
}
