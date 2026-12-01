import { CONFIG, SAVE_VERSION } from "./config.js";

// Create the complete serializable state for a fresh campaign.
export function createGame(difficulty = "normal", mapSize = "standard", playerCountryId = "israel", campaignSetup = null) {
  const selectedMap = CONFIG.mapSizes[mapSize] ? mapSize : "standard";
  const board = CONFIG.mapSizes[selectedMap];
  const selectedCountry = CONFIG.countries[playerCountryId]?.playable ? playerCountryId : "israel";
  const selectedDifficulty = CONFIG.difficulty[campaignSetup?.selectedDifficulty || difficulty]
    ? campaignSetup?.selectedDifficulty || difficulty
    : "normal";
  const victories = Number.isInteger(campaignSetup?.victories)
    ? Math.max(0, Math.min(CONFIG.campaign.winsToBoss, campaignSetup.victories))
    : 0;
  const bossFight = campaignSetup?.bossFight === true && victories >= CONFIG.campaign.winsToBoss;
  const expectedEnemy = bossFight ? CONFIG.campaign.bossCountry : getOpponentCountry(selectedCountry, victories);
  const requestedEnemy = campaignSetup?.enemyCountryId;
  const enemyCountryId = bossFight
    ? CONFIG.campaign.bossCountry
    : CONFIG.countries[requestedEnemy]?.playable && requestedEnemy !== selectedCountry
      ? requestedEnemy
      : expectedEnemy;
  const gameDifficulty = bossFight ? "hard" : CONFIG.difficulty[difficulty] ? difficulty : selectedDifficulty;
  const state = {
    version: SAVE_VERSION,
    turn: 1,
    phase: "income",
    difficulty: gameDifficulty,
    mapSize: selectedMap,
    campaign: {
      playerCountryId: selectedCountry,
      enemyCountryId,
      victories,
      selectedDifficulty,
      bossFight,
      bossDefeated: false,
      progressionApplied: false
    },
    currentPlayer: "player",
    players: {
      player: makePlayer("player"),
      enemy: makePlayer("enemy")
    },
    buildings: [],
    robots: [],
    mines: [],
    research: { points: 0, unlocked: [], researchUsed: false },
    fog: { player: makeFog(board), enemy: makeFog(board) },
    stats: { missilesLaunched: 0, hits: 0, interceptions: 0, buildingsDestroyed: 0, robotsDeployed: 0, damageDealt: 0 },
    log: [],
    nextId: 1,
    busy: false,
    ended: false,
    winner: null,
    createdAt: new Date().toISOString()
  };
  const commandCol = Math.floor((board.columns - 1) / 2);
  const commandRow = board.rows - 1;
  addBuilding(state, "player", "command", commandCol, commandRow);
  addBuilding(state, "enemy", "command", commandCol, commandRow);
  applyCountryBonus(state, "player", selectedCountry);
  applyCountryBonus(state, "enemy", enemyCountryId);
  createResourceMines(state);
  revealArea(state, "player", 0, commandRow, 1, 1);
  revealArea(state, "enemy", 0, commandRow, 1, 1);
  addLog(state, "Campaign started. Your Command Center is operational.");
  applyIncome(state, "player");
  applyIncome(state, "enemy");
  state.phase = "build";
  return state;
}

export function getOpponentCountry(playerCountryId, victories) {
  const opponents = Object.keys(CONFIG.countries).filter(id =>
    CONFIG.countries[id].playable && id !== playerCountryId
  );
  return opponents[victories % opponents.length];
}

export function recordCampaignResult(state) {
  const campaign = state?.campaign;
  if (!campaign || campaign.progressionApplied) return;
  if (state.winner === "player") {
    if (campaign.bossFight) campaign.bossDefeated = true;
    else campaign.victories = Math.min(CONFIG.campaign.winsToBoss, campaign.victories + 1);
  }
  campaign.progressionApplied = true;
}

export function getNextMission(state) {
  const campaign = state.campaign;
  if (campaign.bossDefeated) {
    return {
      newCampaign: true,
      difficulty: campaign.selectedDifficulty,
      mapSize: state.mapSize,
      playerCountryId: campaign.playerCountryId
    };
  }
  const advancing = state.winner === "player";
  const bossFight = campaign.bossFight || advancing && campaign.victories >= CONFIG.campaign.winsToBoss;
  return {
    newCampaign: false,
    difficulty: bossFight ? "hard" : campaign.selectedDifficulty,
    mapSize: state.mapSize,
    playerCountryId: campaign.playerCountryId,
    campaignSetup: {
      victories: campaign.victories,
      enemyCountryId: bossFight
        ? CONFIG.campaign.bossCountry
        : advancing
          ? getOpponentCountry(campaign.playerCountryId, campaign.victories)
          : campaign.enemyCountryId,
      bossFight,
      selectedDifficulty: campaign.selectedDifficulty
    }
  };
}

function applyCountryBonus(state, owner, countryId) {
  const country = CONFIG.countries[countryId];
  const player = state.players[owner];
  player.credits += country.startingCredits || 0;
  player.energy += country.startingEnergy || 0;
  for (const bonus of country.startingStructures || []) {
    const board = getBoardDimensions(state);
    const command = getBuildings(state, owner, "command")[0];
    const openTiles = [];
    for (let row = 0; row < board.rows; row += 1) {
      for (let col = 0; col < board.columns; col += 1) {
        if (hasOpenTile(state, owner, col, row)) openTiles.push({ col, row });
      }
    }
    openTiles.sort((a, b) =>
      Math.abs(a.col - command.col) + Math.abs(a.row - command.row) -
      Math.abs(b.col - command.col) - Math.abs(b.row - command.row)
    );
    const position = openTiles[0];
    if (!position) throw new Error(`No starting tile is available for ${country.name}.`);
    const building = addBuilding(state, owner, bonus.type, position.col, position.row);
    while (building.level < bonus.level) {
      const increase = Math.round(building.maxHealth * CONFIG.upgrades.healthIncreasePerLevel);
      building.level += 1;
      building.maxHealth += increase;
      building.health = building.maxHealth;
    }
  }
  if (owner === "player") addLog(state, `${country.flag} ${country.name} bonus: ${country.bonus}`);
}

function makePlayer(id) {
  // The HUD tracks a 100-HP base meter alongside the 200-HP Command Center.
  return { id, credits: CONFIG.economy.startingCredits, energy: CONFIG.economy.startingEnergy, baseHealth: 100, maxBaseHealth: 100 };
}

function makeFog(board) {
  return Array.from({ length: board.columns * board.rows }, () => ({
    everSeen: false, currentlyVisible: false, expiresAt: 0, memory: null
  }));
}

export function addBuilding(state, owner, type, col, row) {
  const definition = CONFIG.structures[type];
  if (!definition || !Number.isInteger(col) || !Number.isInteger(row)) throw new Error("Invalid building placement.");
  const building = {
    id: `building-${state.nextId++}`, owner, type, col, row,
    health: definition.health, maxHealth: definition.health,
    level: 1,
    actions: { used: false, productionUsed: false, upgradeUsed: false, robotDefenseUsed: false }
  };
  if (type === "atomicSilo") building.specialAmmo = 1;
  state.buildings.push(building);
  return building;
}

export function createResourceMines(state) {
  state.mines = [];
  const board = getBoardDimensions(state);
  const candidates = [
    { col: 0, row: 0 },
    { col: board.columns - 1, row: board.rows - 1 },
    { col: board.columns - 1, row: 0 },
    { col: 0, row: board.rows - 1 },
    { col: Math.floor(board.columns / 2), row: 0 },
    { col: Math.floor(board.columns / 2), row: board.rows - 1 }
  ];
  for (const owner of ["player", "enemy"]) {
    const available = candidates.filter(tile => !getBuildingAt(state, owner, tile.col, tile.row));
    for (let row = 0; row < board.rows; row += 1) {
      for (let col = 0; col < board.columns; col += 1) {
        if (!getBuildingAt(state, owner, col, row) && !available.some(tile => tile.col === col && tile.row === row)) {
          available.push({ col, row });
        }
      }
    }
    available.slice(0, CONFIG.economy.minesPerSide).forEach((tile, index) => {
      state.mines.push({ id: `mine-${owner}-${index + 1}`, owner, col: tile.col, row: tile.row });
    });
  }
  return state.mines;
}

export function addLog(state, message, kind = "normal") {
  state.log.unshift({ id: `log-${state.nextId++}`, turn: state.turn, message, kind, time: new Date().toISOString() });
  state.log.length = Math.min(state.log.length, CONFIG.turns.maxLogEntries);
}

export function getBuildingAt(state, owner, col, row) {
  return state.buildings.find(building => building.owner === owner && building.col === col && building.row === row && building.health > 0) || null;
}

export function getBuildings(state, owner, type = null) {
  return state.buildings.filter(building => building.owner === owner && building.health > 0 && (!type || building.type === type));
}

export function getMineAt(state, owner, col, row) {
  return state.mines?.find(mine => mine.owner === owner && mine.col === col && mine.row === row) || null;
}

export function applyIncome(state, owner) {
  const player = state.players[owner];
  if (!player) return;
  for (const building of getBuildings(state, owner)) {
    const definition = CONFIG.structures[building.type];
    const levelBonus = Math.max(0, building.level - 1);
    if (definition.creditIncome) player.credits += definition.creditIncome + levelBonus * CONFIG.upgrades.creditIncomePerLevel;
    if (definition.energyIncome) player.energy += definition.energyIncome + levelBonus * CONFIG.upgrades.energyIncomePerLevel;
    if (building.type === "robotFactory") {
      for (const robot of state.robots.filter(item => item.owner === owner && item.factoryId === building.id && item.status === "building")) {
        robot.buildTurnsRemaining -= 1;
        if (robot.buildTurnsRemaining <= 0) {
          robot.status = "ready";
          addLog(state, `${owner === "player" ? "Your" : "Enemy"} robot is ready for deployment.`);
        }
      }
    }
  }
  if (owner === "player") {
    const output = getBuildings(state, owner, "researchLab")
      .reduce((total, lab) => total + CONFIG.research.pointsPerLabTurn + lab.level - 1, 0);
    state.research.points += output;
    if (output) addLog(state, `Research Labs generated ${output} Research Point${output === 1 ? "" : "s"}.`);
  }
}

// Open a new player round, reset per-turn actions, and advance production.
export function beginNextRound(state) {
  state.turn += 1;
  state.currentPlayer = "player";
  state.phase = "income";
  state.busy = false;
  for (const building of state.buildings) {
    building.actions.used = false;
    building.actions.productionUsed = false;
    building.actions.upgradeUsed = false;
    building.actions.robotDefenseUsed = false;
  }
  state.research.researchUsed = false;
  applyIncome(state, "player");
  for (const tile of state.fog.player.concat(state.fog.enemy)) {
    tile.currentlyVisible = tile.expiresAt >= state.turn;
    if (!tile.currentlyVisible) tile.memory = tile.everSeen ? tile.memory : null;
  }
  addLog(state, `Turn ${state.turn}: your command begins.`);
  state.phase = "build";
  refreshFogMemory(state);
}

export function isPlayerPhase(state) {
  return state.currentPlayer === "player" && (state.phase === "build" || state.phase === "attack");
}

export function revealArea(state, viewer, col, row, radius, duration) {
  const board = getBoardDimensions(state);
  const tiles = state.fog[viewer];
  if (!tiles) return;
  for (let y = Math.max(0, row - radius); y <= Math.min(board.rows - 1, row + radius); y += 1) {
    for (let x = Math.max(0, col - radius); x <= Math.min(board.columns - 1, col + radius); x += 1) {
      const tile = tiles[y * board.columns + x];
      tile.everSeen = true;
      tile.currentlyVisible = true;
      tile.expiresAt = Math.max(tile.expiresAt, state.turn + duration - 1);
      const targetOwner = viewer === "player" ? "enemy" : "player";
      const building = getBuildingAt(state, targetOwner, x, y);
      tile.memory = building ? building.type : null;
    }
  }
}

export function refreshFogMemory(state) {
  const board = getBoardDimensions(state);
  for (const viewer of ["player", "enemy"]) {
    const targetOwner = viewer === "player" ? "enemy" : "player";
    state.fog[viewer].forEach((tile, index) => {
      tile.currentlyVisible = tile.expiresAt >= state.turn;
      if (tile.currentlyVisible) {
        const building = getBuildingAt(state, targetOwner, index % board.columns, Math.floor(index / board.columns));
        tile.memory = building ? building.type : null;
        tile.everSeen = true;
      }
    });
  }
}

export function checkGameOver(state) {
  if (state.ended) return state.winner;
  const playerCommand = getBuildings(state, "player", "command")[0];
  const enemyCommand = getBuildings(state, "enemy", "command")[0];
  if (!enemyCommand) state.winner = "player";
  else if (!playerCommand) state.winner = "enemy";
  if (state.winner) {
    state.ended = true;
    state.phase = "ended";
    state.busy = true;
    addLog(state, state.winner === "player" ? "Enemy Command Center destroyed. Victory!" : "Your Command Center has fallen. Defeat.", "danger");
  }
  return state.winner;
}

export function scoreCampaign(state) {
  const surviving = getBuildings(state, "player").length;
  return Math.max(0, 1000 + state.stats.damageDealt * 2 + surviving * 100 - state.turn * 25 + (state.winner === "player" ? 500 : 0));
}

export function getBoardDimensions(state) {
  return CONFIG.mapSizes[state?.mapSize] || CONFIG.mapSizes.standard;
}

export function getTileIndex(state, col, row) {
  return row * getBoardDimensions(state).columns + col;
}

export function hasOpenTile(state, owner, col, row, allowMine = false) {
  const board = getBoardDimensions(state);
  return col >= 0 && col < board.columns && row >= 0 && row < board.rows &&
    !getBuildingAt(state, owner, col, row) && (allowMine || !getMineAt(state, owner, col, row));
}
