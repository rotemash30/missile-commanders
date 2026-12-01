import { CONFIG } from "./config.js";
import { addLog, applyIncome, beginNextRound, getBoardDimensions, getBuildings, getTileIndex, hasOpenTile, checkGameOver, refreshFogMemory } from "./game.js";
import { getRobotPurchaseCost, getUpgradeCost, upgradeBuilding, placeBuilding, produceRobot, deployRobot, advanceRobots, scanArea } from "./buildings.js";
import { prepareMissile, resolveMissile } from "./combat.js";

// Run a finite, difficulty-aware enemy turn using remembered or revealed intel only.
export async function runEnemyTurn(state, callbacks = {}) {
  if (state.ended) return;
  state.currentPlayer = "enemy";
  state.phase = "income";
  state.busy = false;
  addLog(state, "Enemy command phase started.");
  applyIncome(state, "enemy");
  state.phase = "enemy";
  const robotMovements = advanceRobots(state, "enemy");
  if (checkGameOver(state)) return finish(state, callbacks);
  refreshFogMemory(state);
  notify(callbacks);
  if (robotMovements.length && callbacks.animateRobotMovement) {
    await callbacks.animateRobotMovement(robotMovements);
  }

  const difficulty = CONFIG.difficulty[state.difficulty] || CONFIG.difficulty.normal;
  const buildLimit = difficulty.maxBuilds;
  let builds = 0;
  while (builds < buildLimit && !state.ended) {
    const type = chooseBuilding(state, state.difficulty);
    if (!type) break;
    const tile = findOpenTile(state, "enemy");
    if (!tile) break;
    const result = placeBuilding(state, "enemy", type, tile.col, tile.row);
    if (!result.ok) break;
    builds += 1;
    notify(callbacks);
    await delay(difficulty.delay);
  }

  if (state.difficulty !== "easy") {
    const upgrade = chooseUpgrade(state);
    if (upgrade) {
      upgradeBuilding(state, "enemy", upgrade.id);
      notify(callbacks);
      const tileIndex = getTileIndex(state, upgrade.col, upgrade.row);
      if (state.fog.player[tileIndex].currentlyVisible && callbacks.animateUpgrade) {
        await callbacks.animateUpgrade(upgrade);
      }
      await delay(difficulty.delay);
    }
  }

  for (const radar of getBuildings(state, "enemy", "radar")) {
    if (radar.actions.used) continue;
    const board = getBoardDimensions(state);
    const col = Math.floor((board.columns - 1) / 2);
    const row = board.rows - 1;
    const scan = scanArea(state, "enemy", radar.id, col, row);
    if (scan.ok) {
      notify(callbacks);
      if (callbacks.animateRadarScan) await callbacks.animateRadarScan("player", col, row, scan.radius);
      await delay(difficulty.delay);
    }
  }

  for (const silo of getBuildings(state, "enemy", "silo")) {
    if (silo.actions.used || state.players.enemy.energy < CONFIG.combat.missileEnergy) continue;
    const target = chooseTarget(state, difficulty.accuracyModifier);
    const prepared = prepareMissile(state, silo.id, target.col, target.row);
    if (!prepared.ok) continue;
    const siloBonus = prepared.missile.hitChance - CONFIG.combat.missileAccuracy;
    prepared.missile.hitChance = Math.max(0.5, Math.min(0.98, CONFIG.combat.missileAccuracy + siloBonus + difficulty.accuracyModifier));
    if (callbacks.animateMissile) await callbacks.animateMissile(prepared.missile);
    const outcome = resolveMissile(state, prepared.missile);
    if (outcome.intercepted && callbacks.animateInterception) {
      await callbacks.animateInterception(outcome, prepared.missile.targetOwner);
    }
    if (callbacks.animateImpact) await callbacks.animateImpact(outcome, prepared.missile.targetOwner);
    notify(callbacks);
    await delay(difficulty.delay);
    if (checkGameOver(state)) return finish(state, callbacks);
  }

  for (const factory of getBuildings(state, "enemy", "robotFactory")) {
    const needsRepairs = getBuildings(state, "enemy").some(building => building.health < building.maxHealth);
    const robotType = needsRepairs && state.players.enemy.credits >= CONFIG.robot.engineer.purchaseCredits ? "engineer" : "attacker";
    if (state.players.enemy.credits >= getRobotPurchaseCost(factory, robotType) && !factory.actions.productionUsed) {
      produceRobot(state, "enemy", factory.id, robotType);
      notify(callbacks);
      await delay(difficulty.delay);
    }
  }
  const readyRobot = state.robots.find(robot => robot.owner === "enemy" && robot.status === "ready");
  const readyRobotConfig = readyRobot?.role === "engineer" ? CONFIG.robot.engineer : CONFIG.robot;
  if (readyRobot && state.players.enemy.energy >= readyRobotConfig.deployEnergy) {
    const tile = readyRobot.role === "engineer"
      ? findMineTile(state, "enemy") || findOpenTile(state, "enemy", true)
      : findOpenTile(state, "enemy", true);
    if (tile) {
      deployRobot(state, "enemy", readyRobot.id, tile.col, tile.row);
      notify(callbacks);
      await delay(difficulty.delay);
    }
  }
  refreshFogMemory(state);
  if (checkGameOver(state)) return finish(state, callbacks);
  addLog(state, "Enemy command phase complete.");
  state.phase = "resolution";
  notify(callbacks);
  beginNextRound(state);
  notify(callbacks);
  if (callbacks.onPlayerTurn) await callbacks.onPlayerTurn(state);
}

function chooseUpgrade(state) {
  const priority = { command: 0, generator: 1, factory: 2, silo: 3, defense: 4, robotCannon: 5, radar: 6, robotFactory: 7 };
  const candidates = getBuildings(state, "enemy")
    .filter(building => building.level < CONFIG.upgrades.maxLevel && !building.actions.upgradeUsed)
    .filter(building => state.players.enemy.credits >= getUpgradeCost(building.level + 1))
    .sort((a, b) => {
      const aDamagedCommand = a.type === "command" && a.health < a.maxHealth ? -1 : priority[a.type];
      const bDamagedCommand = b.type === "command" && b.health < b.maxHealth ? -1 : priority[b.type];
      return aDamagedCommand - bDamagedCommand || a.level - b.level;
    });
  return candidates[0] || null;
}

function chooseBuilding(state, difficulty) {
  const owned = getBuildings(state, "enemy");
  const types = new Set(owned.map(building => building.type));
  const credits = state.players.enemy.credits;
  if (!types.has("generator") && credits >= CONFIG.structures.generator.cost) return "generator";
  if (!types.has("factory") && credits >= CONFIG.structures.factory.cost) return "factory";
  if (!types.has("silo") && credits >= CONFIG.structures.silo.cost) return "silo";
  if (!types.has("defense") && credits >= CONFIG.structures.defense.cost) return "defense";
  if (types.has("robotFactory") && !types.has("robotCannon") && credits >= CONFIG.structures.robotCannon.cost) return "robotCannon";
  const command = owned.find(building => building.type === "command");
  if (command && command.health < command.maxHealth && owned.filter(building => building.type === "defense").length < 2 && credits >= CONFIG.structures.defense.cost) return "defense";
  if (types.has("generator") && types.has("factory") && credits >= CONFIG.structures.robotFactory.cost && !types.has("robotFactory")) return "robotFactory";
  if (difficulty === "hard" && types.has("robotFactory") && credits >= CONFIG.structures.silo.cost && owned.filter(item => item.type === "silo").length < 2) return "silo";
  return null;
}

function findOpenTile(state, owner, allowMine = false) {
  const board = getBoardDimensions(state);
  const candidates = [];
  for (let row = 0; row < board.rows; row += 1) {
    for (let col = 0; col < board.columns; col += 1) {
      const x = owner === "enemy" ? board.columns + col : col;
      const occupied = state.robots.some(robot => robot.owner === owner && robot.health > 0 &&
        !["building", "ready", "destroyed"].includes(robot.status) && robot.x === x && robot.y === row);
      if (!occupied && hasOpenTile(state, owner, col, row, allowMine)) candidates.push({ col, row });
    }
  }
  return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
}

function findMineTile(state, owner) {
  const board = getBoardDimensions(state);
  const candidates = (state.mines || []).filter(mine => mine.owner === owner &&
    !state.robots.some(robot => robot.owner === owner && robot.health > 0 &&
      !["building", "ready", "destroyed"].includes(robot.status) &&
      robot.x === (owner === "enemy" ? board.columns + mine.col : mine.col) && robot.y === mine.row));
  return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
}

function chooseTarget(state, accuracyModifier) {
  const board = getBoardDimensions(state);
  const intel = state.fog.enemy;
  const candidates = intel.map((tile, index) => ({
    tile, col: index % board.columns, row: Math.floor(index / board.columns)
  })).filter(item => item.tile.everSeen && item.tile.memory);
  const priority = type => type === "silo" || type === "robotFactory" ? 0 : type === "generator" || type === "factory" ? 1 : 2;
  if (candidates.length && accuracyModifier >= 0) {
    candidates.sort((a, b) => priority(a.tile.memory) - priority(b.tile.memory));
    return candidates[0];
  }
  if (candidates.length && Math.random() < 0.6) return candidates[Math.floor(Math.random() * candidates.length)];
  return { col: Math.floor(Math.random() * board.columns), row: Math.floor(Math.random() * board.rows) };
}

function finish(state, callbacks) {
  state.phase = "ended";
  state.busy = true;
  notify(callbacks);
  if (callbacks.onGameOver) callbacks.onGameOver(state);
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function notify(callbacks) {
  if (callbacks.onUpdate) callbacks.onUpdate();
}
