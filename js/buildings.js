import { CONFIG } from "./config.js";
import { addBuilding, addLog, getBoardDimensions, getBuildingAt, getBuildings, getMineAt, hasOpenTile, revealArea } from "./game.js";

export function getUpgradeCost(nextLevel) {
  return CONFIG.upgrades.costs[nextLevel] || null;
}

export function getRobotPurchaseCost(factory, robotType = "attacker") {
  const discount = Math.max(0, factory.level - 1) * CONFIG.upgrades.robotPurchaseDiscountPerLevel;
  const cost = robotType === "engineer" ? CONFIG.robot.engineer.purchaseCredits
    : robotType === "attacker" ? CONFIG.robot.purchaseCredits : null;
  return cost === null ? null : Math.round(cost * (1 - discount));
}

// Place a structure only after its cost, board, and occupancy checks succeed.
export function placeBuilding(state, owner, type, col, row) {
  const definition = CONFIG.structures[type];
  const player = state.players[owner];
  if (!definition || definition.mandatory) return { ok: false, message: "That structure cannot be built here." };
  if (definition.requiresTech && !state.research.unlocked.includes(definition.requiresTech)) return { ok: false, message: "Research this technology before construction." };
  if (state.ended || state.busy || state.currentPlayer !== owner || (owner === "player" ? state.phase !== "build" : state.phase !== "enemy")) return { ok: false, message: "You cannot build during this phase." };
  if (!hasOpenTile(state, owner, col, row)) return { ok: false, message: "Choose an open tile on your island." };
  if (player.credits < definition.cost) return { ok: false, message: `Not enough Credits. ${definition.cost} required.` };
  player.credits -= definition.cost;
  addBuilding(state, owner, type, col, row);
  addLog(state, `${definition.name} constructed (-${definition.cost} Credits).`);
  return { ok: true, message: `${definition.name} constructed.` };
}

export function learnResearch(state, owner, labId, projectId) {
  const lab = state.buildings.find(item =>
    item.id === labId && item.owner === owner && item.type === "researchLab" && item.health > 0
  );
  const project = CONFIG.research.projects[projectId];
  if (owner !== "player" || !lab) return { ok: false, message: "Select an active Research Lab." };
  if (state.ended || state.busy || state.currentPlayer !== owner || state.phase !== "build") {
    return { ok: false, message: "Research is only available during your build phase." };
  }
  if (!project) return { ok: false, message: "That research project is unavailable." };
  if (state.research.unlocked.includes(projectId)) return { ok: false, message: "This technology has already been researched." };
  if (state.research.researchUsed) return { ok: false, message: "You can complete one research project per turn." };
  if (state.research.points < project.cost) return { ok: false, message: `Not enough Research Points. ${project.cost} required.` };
  state.research.points -= project.cost;
  state.research.unlocked.push(projectId);
  state.research.researchUsed = true;
  addLog(state, `${project.name} researched (-${project.cost} Research Points).`);
  return { ok: true, message: `${project.name} researched.`, project };
}

export function getResearchStatus(state) {
  const unlocked = new Set(state.research.unlocked);
  return Object.entries(CONFIG.research.projects).map(([id, project]) => ({
    id,
    ...project,
    researched: unlocked.has(id),
    available: !unlocked.has(id) && state.research.points >= project.cost
  }));
}

export function upgradeBuilding(state, owner, buildingId) {
  const building = state.buildings.find(item => item.id === buildingId && item.owner === owner && item.health > 0);
  if (!building) return { ok: false, message: "Select an active structure to upgrade." };
  if (state.ended || state.busy || state.currentPlayer !== owner ||
      (owner === "player" ? state.phase !== "build" : state.phase !== "enemy")) {
    return { ok: false, message: "Structures can only be upgraded during your build phase." };
  }
  if (building.level >= CONFIG.upgrades.maxLevel) return { ok: false, message: "This structure is already at maximum level." };
  if (building.actions.upgradeUsed) return { ok: false, message: "This structure has already been upgraded this turn." };
  const nextLevel = building.level + 1;
  const cost = getUpgradeCost(nextLevel);
  if (!cost) return { ok: false, message: "No upgrade cost is configured for this level." };
  if (state.players[owner].credits < cost) return { ok: false, message: `Not enough Credits. ${cost} required.` };

  const healthIncrease = Math.round(building.maxHealth * CONFIG.upgrades.healthIncreasePerLevel);
  state.players[owner].credits -= cost;
  building.level = nextLevel;
  building.maxHealth += healthIncrease;
  building.health = Math.min(building.maxHealth, building.health + healthIncrease);
  building.actions.upgradeUsed = true;
  if (building.type === "command") {
    const player = state.players[owner];
    player.baseHealth = Math.ceil(building.health / building.maxHealth * player.maxBaseHealth);
  }
  addLog(state, `${CONFIG.structures[building.type].name} upgraded to level ${nextLevel} (-${cost} Credits).`);
  return { ok: true, building, cost, level: nextLevel };
}

export function produceRobot(state, owner, factoryId, robotType = "attacker") {
  const factory = state.buildings.find(item => item.id === factoryId && item.owner === owner && item.type === "robotFactory" && item.health > 0);
  const player = state.players[owner];
  if (!factory) return { ok: false, message: "Select an active Robot Factory." };
  if (!["attacker", "engineer"].includes(robotType)) return { ok: false, message: "Choose an available robot type." };
  if (factory.actions.productionUsed) return { ok: false, message: "This factory has already started production this turn." };
  if (state.ended || state.busy || state.currentPlayer !== owner || (owner === "player" ? state.phase !== "build" : state.phase !== "enemy")) return { ok: false, message: "Robot production is unavailable during this phase." };
  const cost = getRobotPurchaseCost(factory, robotType);
  if (player.credits < cost) return { ok: false, message: `Not enough Credits. ${cost} required.` };
  if (state.robots.some(robot => robot.factoryId === factory.id && robot.status === "building")) return { ok: false, message: "This factory is already producing a robot." };
  player.credits -= cost;
  factory.actions.productionUsed = true;
  const level = factory.level;
  const robotConfig = robotType === "engineer" ? CONFIG.robot.engineer : CONFIG.robot;
  const health = robotConfig.health + (level - 1) * CONFIG.upgrades.robotHealthPerLevel;
  const buildTurns = Math.max(1, robotConfig.turnsToBuild - level + 1);
  const board = getBoardDimensions(state);
  state.robots.push({
    id: `robot-${state.nextId++}`, owner, factoryId, x: owner === "enemy" ? board.columns + factory.col : factory.col, y: factory.row,
    role: robotType, level, health, maxHealth: health, status: "building",
    buildTurnsRemaining: buildTurns, target: null
  });
  const robotName = robotType === "engineer" ? "Engineer Robot" : "Assault Robot";
  addLog(state, `${owner === "player" ? "Your" : "Enemy"} level ${level} Robot Factory started ${robotName} production (-${cost} Credits).`);
  return { ok: true, message: "Robot production started." };
}

export function scanArea(state, owner, buildingId, col, row) {
  const radar = state.buildings.find(item => item.id === buildingId && item.owner === owner && item.type === "radar" && item.health > 0);
  if (!radar || radar.actions.used) return { ok: false, message: "This Radar Station has already scanned this turn." };
  const allowedPhase = owner === "player" ? state.phase === "build" || state.phase === "attack" : state.phase === "enemy";
  if (owner !== state.currentPlayer || !allowedPhase || state.busy) return { ok: false, message: "Radar is unavailable during this phase." };
  const radius = CONFIG.upgrades.radarRadiusByLevel[radar.level] || 1;
  const duration = CONFIG.turns.radarRevealTurns + (radar.level - 1) * CONFIG.upgrades.radarRevealTurnsPerLevel;
  radar.actions.used = true;
  revealArea(state, owner, col, row, radius, duration);
  addLog(state, `${owner === "player" ? "Your" : "Enemy"} level ${radar.level} Radar Station scanned a ${(radius * 2 + 1)}×${(radius * 2 + 1)} sector.`);
  return { ok: true, message: `Sector revealed for ${duration} turns.`, radius, duration };
}

export function deployRobot(state, owner, robotId, col, row) {
  const robot = state.robots.find(item => item.id === robotId && item.owner === owner && item.status === "ready");
  if (!robot) return { ok: false, message: "Select a ready robot first." };
  if (state.ended || state.busy || state.currentPlayer !== owner || (owner === "player" ? state.phase !== "build" : state.phase !== "enemy")) return { ok: false, message: "Robots cannot deploy during this phase." };
  if (!hasOpenTile(state, owner, col, row, true)) return { ok: false, message: "Choose an open deployment tile." };
  const board = getBoardDimensions(state);
  const x = owner === "enemy" ? board.columns + col : col;
  if (state.robots.some(item => item !== robot && item.health > 0 &&
      !["building", "ready", "destroyed"].includes(item.status) && item.x === x && item.y === row)) {
    return { ok: false, message: "Another robot already occupies that tile." };
  }
  const robotConfig = robot.role === "engineer" ? CONFIG.robot.engineer : CONFIG.robot;
  if (state.players[owner].energy < robotConfig.deployEnergy) return { ok: false, message: "Not enough Energy to deploy this robot." };
  state.players[owner].energy -= robotConfig.deployEnergy;
  robot.x = x;
  robot.y = row;
  const mine = robot.role === "engineer" ? getMineAt(state, owner, col, row) : null;
  robot.mineId = mine?.id || null;
  robot.status = robot.role === "engineer" ? mine ? "mining" : "working" : "deploying";
  robot.target = robot.role === "engineer" ? null : chooseRobotTarget(state, owner);
  state.stats.robotsDeployed += owner === "player" ? 1 : 0;
  const job = mine ? ` at ${mineName(mine)}` : "";
  addLog(state, `${owner === "player" ? "Your" : "Enemy"} ${robot.role === "engineer" ? "Engineer" : "Assault"} Robot deployed${job} (-${robotConfig.deployEnergy} Energy).`);
  return { ok: true, message: "Robot deployed." };
}

function chooseRobotTarget(state, owner) {
  const board = getBoardDimensions(state);
  const intel = state.fog[owner];
  const targetOwner = owner === "player" ? "enemy" : "player";
  const known = intel.map((tile, index) => ({ tile, col: index % board.columns, row: Math.floor(index / board.columns) }))
    .filter(item => item.tile.everSeen && item.tile.memory && item.tile.memory !== "command");
  const choice = known.sort((a, b) => targetPriority(a.tile.memory) - targetPriority(b.tile.memory))[0];
  if (choice) return { col: choice.col, row: choice.row, owner: targetOwner };
  return { col: Math.floor(Math.random() * board.columns), row: Math.floor(Math.random() * board.rows), owner: targetOwner };
}

function targetPriority(type) {
  if (type === "silo" || type === "robotFactory") return 0;
  if (type === "generator" || type === "factory") return 1;
  return 2;
}

export function advanceRobots(state, owner) {
  const board = getBoardDimensions(state);
  const movements = [];
  fireRobotCannons(state, owner, board);
  advanceEngineerRobots(state, owner, board, movements);
  for (const robot of state.robots.filter(item => item.owner === owner && item.role !== "engineer" && item.status === "moving" && item.health > 0)) {
    if (!robot.target) robot.target = chooseRobotTarget(state, owner);
    const destinationX = robot.target.owner === "enemy" ? board.columns + robot.target.col : robot.target.col;
    if (robot.x !== destinationX || robot.y !== robot.target.row) {
      const fromX = robot.x;
      const fromY = robot.y;
      if (robot.x !== destinationX) robot.x += Math.sign(destinationX - robot.x);
      else robot.y += Math.sign(robot.target.row - robot.y);
      movements.push({ id: robot.id, owner, fromX, fromY, toX: robot.x, toY: robot.y });
      continue;
    }
    const target = getBuildingAt(state, robot.target.owner, robot.target.col, robot.target.row);
    if (!target) {
      robot.target = chooseRobotTarget(state, owner);
      continue;
    }
    robot.status = "attacking";
    const damage = Math.ceil(target.maxHealth * CONFIG.robot.attackDamageFraction);
    const actualDamage = Math.min(target.health, damage);
    target.health -= actualDamage;
    if (target.type === "command") {
      const base = state.players[target.owner];
      base.baseHealth = Math.ceil(target.health / target.maxHealth * base.maxBaseHealth);
    }
    if (owner === "player") state.stats.damageDealt += actualDamage;
    addLog(state, `${owner === "player" ? "Your" : "Enemy"} robot hit ${CONFIG.structures[target.type].name} for ${actualDamage} damage.`);
    if (target.health === 0) {
      addLog(state, `${CONFIG.structures[target.type].name} destroyed by a robot.`, "danger");
      state.stats.buildingsDestroyed += owner === "player" ? 1 : 0;
    }
    robot.status = "moving";
  }
  return movements;
}

function advanceEngineerRobots(state, owner, board, movements) {
  for (const robot of state.robots.filter(item => item.owner === owner && item.role === "engineer" &&
    ["moving", "working", "mining"].includes(item.status) && item.health > 0)) {
    const mine = state.mines?.find(item => item.id === robot.mineId && item.owner === owner);
    if (mine) {
      robot.status = "mining";
      const income = CONFIG.economy.mineIncomeMin +
        Math.floor(Math.random() * (CONFIG.economy.mineIncomeMax - CONFIG.economy.mineIncomeMin + 1));
      state.players[owner].credits += income;
      addLog(state, `${owner === "player" ? "Your" : "Enemy"} Engineer Robot mined ${income} Credits.`);
      continue;
    }
    robot.mineId = null;
    let target = state.buildings.find(building => building.id === robot.target?.buildingId &&
      building.owner === owner && building.health > 0 && building.health < building.maxHealth);
    if (!target) {
      target = chooseDamagedBuilding(state, owner, robot, board);
      robot.target = target ? { buildingId: target.id, owner, col: target.col, row: target.row } : null;
    }
    if (!target) {
      robot.status = "working";
      continue;
    }
    const robotCol = owner === "enemy" ? robot.x - board.columns : robot.x;
    const adjacent = Math.abs(target.col - robotCol) + Math.abs(target.row - robot.y) <= 1;
    if (adjacent) {
      const repaired = Math.min(Math.ceil(target.maxHealth * CONFIG.robot.engineer.repairFractionPerTurn), target.maxHealth - target.health);
      target.health += repaired;
      if (target.type === "command") {
        const base = state.players[owner];
        base.baseHealth = Math.ceil(target.health / target.maxHealth * base.maxBaseHealth);
      }
      addLog(state, `${owner === "player" ? "Your" : "Enemy"} Engineer Robot repaired ${CONFIG.structures[target.type].name} by ${Math.round(repaired / target.maxHealth * 100)}%.`);
      robot.status = "working";
      if (target.health >= target.maxHealth) robot.target = null;
      continue;
    }
    const goal = nearestRepairTile(target, robotCol, robot.y, board);
    const fromX = robot.x;
    const fromY = robot.y;
    const goalX = owner === "enemy" ? board.columns + goal.col : goal.col;
    if (robot.x !== goalX) robot.x += Math.sign(goalX - robot.x);
    else robot.y += Math.sign(goal.row - robot.y);
    robot.status = "moving";
    movements.push({ id: robot.id, owner, fromX, fromY, toX: robot.x, toY: robot.y });
  }
}

function chooseDamagedBuilding(state, owner, robot, board) {
  const robotCol = owner === "enemy" ? robot.x - board.columns : robot.x;
  return getBuildings(state, owner)
    .filter(building => building.health < building.maxHealth)
    .sort((a, b) => {
      const distanceA = Math.max(0, Math.abs(a.col - robotCol) + Math.abs(a.row - robot.y) - 1);
      const distanceB = Math.max(0, Math.abs(b.col - robotCol) + Math.abs(b.row - robot.y) - 1);
      return distanceA - distanceB || a.health / a.maxHealth - b.health / b.maxHealth;
    })[0] || null;
}

function nearestRepairTile(building, robotCol, robotRow, board) {
  const choices = [
    { col: building.col - 1, row: building.row },
    { col: building.col + 1, row: building.row },
    { col: building.col, row: building.row - 1 },
    { col: building.col, row: building.row + 1 }
  ].filter(tile => tile.col >= 0 && tile.col < board.columns && tile.row >= 0 && tile.row < board.rows);
  return choices.sort((a, b) =>
    Math.abs(a.col - robotCol) + Math.abs(a.row - robotRow) -
    Math.abs(b.col - robotCol) - Math.abs(b.row - robotRow)
  )[0];
}

function mineName(mine) {
  return `mine sector ${mine.col + 1}-${mine.row + 1}`;
}

function fireRobotCannons(state, owner, board) {
  const enemyOwner = owner === "player" ? "enemy" : "player";
  const range = CONFIG.robot.defense.range;
  for (const cannon of getBuildings(state, owner, "robotCannon")) {
    if (cannon.actions.robotDefenseUsed) continue;
    const cannonX = owner === "enemy" ? board.columns + cannon.col : cannon.col;
    const target = state.robots
      .filter(robot => robot.owner === enemyOwner && robot.role !== "engineer" &&
        ["deploying", "moving", "attacking"].includes(robot.status) && robot.health > 0 &&
        robotIsVisibleTo(state, owner, robot, board))
      .map(robot => ({ robot, distance: Math.hypot(robot.x - cannonX, robot.y - cannon.row) }))
      .filter(item => item.distance <= range)
      .sort((a, b) => a.distance - b.distance)[0]?.robot;
    if (!target) continue;
    cannon.actions.robotDefenseUsed = true;
    const damage = CONFIG.robot.defense.damage + (cannon.level - 1) * CONFIG.robot.defense.damagePerLevel;
    target.health = Math.max(0, target.health - damage);
    addLog(state, `${owner === "player" ? "Your" : "Enemy"} Robot Defense Cannon hit an Assault Robot for ${damage} damage.`);
    if (target.health === 0) {
      target.status = "destroyed";
      addLog(state, "An Assault Robot was destroyed by a Robot Defense Cannon.", "danger");
    }
  }
}

function robotIsVisibleTo(state, viewer, robot, board) {
  const onViewerIsland = viewer === "player" ? robot.x < board.columns : robot.x >= board.columns;
  if (onViewerIsland) return true;
  const col = robot.x >= board.columns ? robot.x - board.columns : robot.x;
  const tile = state.fog[viewer]?.[robot.y * board.columns + col];
  return Boolean(tile?.currentlyVisible);
}
