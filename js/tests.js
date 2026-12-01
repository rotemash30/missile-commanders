import { createGame, addBuilding, applyIncome, beginNextRound, checkGameOver, getNextMission, recordCampaignResult } from "./game.js";
import { placeBuilding, produceRobot, deployRobot, scanArea, upgradeBuilding, advanceRobots, learnResearch } from "./buildings.js";
import { prepareMissile, resolveMissile } from "./combat.js";
import { saveGame, loadGame, deleteSavedGame } from "./storage.js";
import { CONFIG, SAVE_KEY, SAVE_VERSION } from "./config.js";

// Run focused checks in a browser console or with Node's module mode.
export function runTests() {
  const tests = [
    ["building placement charges only after success", testBuildCost],
    ["enemy Command Center starts hidden by fog", testStartingFog],
    ["large battlefield expands placement and fog grids", testLargeMap],
    ["country selection grants its configured starting bonuses", testCountryBonuses],
    ["four wins unlock the hard Iran boss and a boss win completes the campaign", testCampaignProgression],
    ["Research Labs generate points and unlock advanced construction", testResearchSystem],
    ["resource mines appear on both islands and remain reserved for robots", testMinefield],
    ["atomic missiles deal damage to the five-cell cross", testAtomicBlast],
    ["Shield Projectors can intercept incoming missiles", testShieldInterception],
    ["turn income applies factory and generator output", testIncome],
    ["structure upgrades improve stats and enforce level limits", testStructureUpgrades],
    ["upgraded silos deal stronger damage", testUpgradedMissile],
    ["upgraded radar expands the scan and intel duration", testUpgradedRadar],
    ["level three Robot Factories build stronger robots faster", testUpgradedRobotFactory],
    ["missile consumes energy and damages its target", testMissileDamage],
    ["air defense intercepts a missile", testInterception],
    ["robot production, readiness, and deployment costs", testRobotLifecycle],
    ["Robot Factories produce specialized Assault and Engineer Robots", testRobotSpecializations],
    ["Engineer Robots mine Credits or travel to repair structures", testEngineerRobot],
    ["Robot Defense Cannons intercept and destroy Assault Robots", testRobotCannon],
    ["robot movement returns a one-tile visual path", testRobotMovement],
    ["Assault Robots deal 20 percent of a target building's maximum health per attack turn", testAssaultRobotDamage],
    ["destroying the enemy command center wins", testVictory],
    ["save round-trips and rejects corrupt data", testSaveValidation]
  ];
  const failures = [];
  for (const [name, run] of tests) {
    try {
      run();
      console.info(`PASS ${name}`);
    } catch (error) {
      failures.push({ name, error });
      console.error(`FAIL ${name}: ${error.message}`);
    }
  }
  if (failures.length) throw new Error(`${failures.length} of ${tests.length} tests failed.`);
  return { passed: tests.length, failed: 0 };
}

function testBuildCost() {
  const state = createGame();
  const before = state.players.player.credits;
  assert(placeBuilding(state, "player", "generator", 0, 1).ok, "valid placement should succeed");
  assert(state.players.player.credits === before - 150, "successful placement should charge its cost");
  const after = state.players.player.credits;
  assert(!placeBuilding(state, "player", "factory", 0, 1).ok, "occupied tile should reject a building");
  assert(state.players.player.credits === after, "rejected placement must not charge Credits");
}

function testStartingFog() {
  const state = createGame();
  const enemyCommand = state.buildings.find(item => item.owner === "enemy" && item.type === "command");
  const index = enemyCommand.row * CONFIG.mapSizes[state.mapSize].columns + enemyCommand.col;
  assert(!state.fog.player[index].currentlyVisible && !state.fog.player[index].everSeen, "enemy Command Center should begin undiscovered");
}

function testLargeMap() {
  const state = createGame("normal", "large");
  const board = CONFIG.mapSizes.large;
  const command = state.buildings.find(item => item.owner === "player" && item.type === "command");
  assert(state.mapSize === "large" && state.fog.player.length === board.columns * board.rows, "large map should allocate a larger fog grid");
  assert(command.col === 3 && command.row === 5, "Command Center should be placed within the large map");
  assert(placeBuilding(state, "player", "factory", board.columns - 1, 0).ok, "large map edge tiles should be buildable");
  assert(!placeBuilding(state, "player", "factory", board.columns, 0).ok, "placement outside the large map should be rejected");
}

function testCountryBonuses() {
  const israel = createGame("normal", "standard", "israel");
  const airDefense = israel.buildings.find(item => item.owner === "player" && item.type === "defense");
  assert(airDefense?.level === 2 && airDefense.maxHealth === 125, "Israel should start with a free Level 2 Air Defense");
  assert(israel.campaign.enemyCountryId === "usa", "the first opponent should be a different country");

  const unitedStates = createGame("normal", "standard", "usa");
  assert(unitedStates.players.player.credits === 1300, "the United States should start with 300 extra Credits");
  const japan = createGame("normal", "standard", "japan");
  assert(japan.buildings.some(item => item.owner === "player" && item.type === "radar" && item.level === 2), "Japan should start with a Level 2 Radar Station");
  const germany = createGame("normal", "standard", "germany");
  assert(germany.players.player.energy === 145, "Germany's Level 2 Generator should produce bonus Energy on turn one");
  const unitedKingdom = createGame("normal", "standard", "uk");
  assert(unitedKingdom.buildings.some(item => item.owner === "player" && item.type === "silo" && item.level === 2), "the United Kingdom should start with a Level 2 Missile Silo");
  const france = createGame("normal", "standard", "france");
  assert(france.players.player.energy === 250, "France should start with 150 extra Energy");
}

function testCampaignProgression() {
  const defeated = createGame("normal", "standard", "israel");
  const firstOpponent = defeated.campaign.enemyCountryId;
  defeated.winner = "enemy";
  defeated.ended = true;
  defeated.phase = "ended";
  recordCampaignResult(defeated);
  const retry = getNextMission(defeated);
  assert(defeated.campaign.victories === 0 && retry.campaignSetup.enemyCountryId === firstOpponent, "a defeat should retry the same country without adding a win");

  let state = createGame("normal", "standard", "israel");
  const encountered = new Set([state.campaign.enemyCountryId]);
  for (let win = 1; win <= 4; win += 1) {
    state.winner = "player";
    state.ended = true;
    state.phase = "ended";
    recordCampaignResult(state);
    recordCampaignResult(state);
    assert(state.campaign.victories === win, "a regular win should advance campaign progress exactly once");
    const next = getNextMission(state);
    if (win < CONFIG.campaign.winsToBoss) {
      assert(!next.campaignSetup.bossFight && !encountered.has(next.campaignSetup.enemyCountryId), "each victory should move to a new country");
      encountered.add(next.campaignSetup.enemyCountryId);
      state = createGame(next.difficulty, next.mapSize, next.playerCountryId, next.campaignSetup);
    } else {
      assert(next.campaignSetup.bossFight && next.difficulty === "hard" && next.campaignSetup.enemyCountryId === "iran", "four wins should unlock Iran on Hard");
      state = createGame(next.difficulty, next.mapSize, next.playerCountryId, next.campaignSetup);
    }
  }
  assert(state.campaign.bossFight && state.difficulty === "hard", "the boss mission should always use Hard difficulty");
  assert(state.buildings.some(item => item.owner === "enemy" && item.type === "silo" && item.level === 2), "Iran should receive its boss starting forces");
  state.winner = "player";
  state.ended = true;
  state.phase = "ended";
  recordCampaignResult(state);
  assert(state.campaign.bossDefeated && getNextMission(state).newCampaign, "winning against Iran should complete the campaign");
}

function testResearchSystem() {
  const state = createGame();
  const placement = placeBuilding(state, "player", "researchLab", 1, 0);
  assert(placement.ok && state.players.player.credits === 650, "a Research Lab should be buildable for 350 Credits");
  const lab = state.buildings.find(item => item.owner === "player" && item.type === "researchLab");
  assert(!placeBuilding(state, "player", "atomicSilo", 2, 0).ok, "advanced structures should remain locked before research");
  applyIncome(state, "player");
  applyIncome(state, "player");
  assert(state.research.points === 2, "one Research Lab should generate one point per turn");
  const shield = learnResearch(state, "player", lab.id, "shield");
  assert(shield.ok && state.research.points === 0 && state.research.unlocked.includes("shield"), "spending research points should unlock a project");
  assert(!learnResearch(state, "player", lab.id, "guidance").ok, "only one technology may be researched in a turn");
  assert(placeBuilding(state, "player", "shield", 2, 0).ok, "the researched Shield Projector should become buildable");
  beginNextRound(state);
  assert(!state.research.researchUsed && state.research.points === 1, "the research action should refresh and labs should produce next turn");
}

function testMinefield() {
  const state = createGame();
  assert(state.mines.length === CONFIG.economy.minesPerSide * 2, "each island should contain the configured number of mines");
  assert(["player", "enemy"].every(owner => state.mines.filter(mine => mine.owner === owner).length === CONFIG.economy.minesPerSide), "mines should be assigned to both owners");
  const mine = state.mines.find(item => item.owner === "player");
  assert(!placeBuilding(state, "player", "generator", mine.col, mine.row).ok, "structures should not cover a resource mine");
  const factory = addBuilding(state, "player", "robotFactory", 1, 0);
  assert(produceRobot(state, "player", factory.id, "engineer").ok, "a factory should produce an Engineer Robot");
  const engineer = state.robots[0];
  applyIncome(state, "player");
  applyIncome(state, "player");
  const credits = state.players.player.credits;
  assert(deployRobot(state, "player", engineer.id, mine.col, mine.row).ok, "an Engineer Robot should deploy directly to a mine");
  assert(engineer.mineId === mine.id && engineer.status === "mining", "a robot deployed on a mine should enter mining mode");
  const oldRandom = Math.random;
  try {
    Math.random = () => 0;
    advanceRobots(state, "player");
    assert(state.players.player.credits === credits + CONFIG.economy.mineIncomeMin, "mining income should include the configured minimum");
    beginNextRound(state);
    Math.random = () => 0.999;
    advanceRobots(state, "player");
    assert(state.players.player.credits === credits + CONFIG.economy.mineIncomeMin + CONFIG.economy.mineIncomeMax, "mining income should include the configured maximum");
  } finally {
    Math.random = oldRandom;
  }
}

function testAtomicBlast() {
  const state = createGame();
  state.research.unlocked.push("atomic");
  const siloResult = placeBuilding(state, "player", "atomicSilo", 1, 0);
  assert(siloResult.ok, "the researched Atomic Payload should unlock its silo");
  const silo = state.buildings.find(item => item.owner === "player" && item.type === "atomicSilo");
  const direct = addBuilding(state, "enemy", "factory", 2, 2);
  const north = addBuilding(state, "enemy", "generator", 2, 1);
  const south = addBuilding(state, "enemy", "robotFactory", 2, 3);
  const west = addBuilding(state, "enemy", "radar", 1, 2);
  const east = addBuilding(state, "enemy", "silo", 3, 2);
  const distant = addBuilding(state, "enemy", "factory", 0, 0);
  state.phase = "attack";
  const oldRandom = Math.random;
  Math.random = () => 0;
  try {
    const prepared = prepareMissile(state, silo.id, 2, 2, "atomic");
    assert(prepared.ok && prepared.missile.atomic, "an unlocked Atomic Missile Silo should launch");
    assert(state.players.player.energy === 40 && silo.specialAmmo === 0, "atomic launches should spend 60 Energy and the silo's one warhead");
    const result = resolveMissile(state, prepared.missile);
    assert(result.atomic && direct.health === 0, "the atomic strike should destroy a structure at its center");
    assert(north.health === 10 && south.health === 50 && west.health === 0 && east.health === 30, "the blast should damage all four adjacent cells");
    assert(distant.health === distant.maxHealth, "the blast should not reach cells outside its five-cell cross");
    assert(!prepareMissile(state, silo.id, 2, 2, "atomic").ok, "a spent atomic silo cannot fire again");
  } finally {
    Math.random = oldRandom;
  }
}

function testShieldInterception() {
  const state = createGame();
  state.research.unlocked.push("shield");
  const shield = addBuilding(state, "player", "shield", 1, 3);
  for (const defense of state.buildings.filter(item => item.owner === "player" && item.type === "defense")) defense.actions.used = true;
  const command = state.buildings.find(item => item.owner === "player" && item.type === "command");
  const oldRandom = Math.random;
  Math.random = () => 0;
  try {
    const result = resolveMissile(state, {
      owner: "enemy", targetOwner: "player", col: command.col, row: command.row,
      hitChance: 1, directDamage: 120, splashDamage: 50
    });
    assert(result.intercepted && result.interceptor.col === shield.col, "an in-range Shield Projector should launch an interception");
    assert(command.health === command.maxHealth, "an intercepted missile should not damage the Command Center");
  } finally {
    Math.random = oldRandom;
  }
}

function testIncome() {
  const state = createGame();
  addBuilding(state, "player", "generator", 0, 0);
  addBuilding(state, "player", "factory", 1, 0);
  const credits = state.players.player.credits;
  const energy = state.players.player.energy;
  applyIncome(state, "player");
  assert(state.players.player.credits === credits + 150, "Credit Factory should produce 150 Credits");
  assert(state.players.player.energy === energy + 30, "Power Generator should produce 30 Energy");
}

function testStructureUpgrades() {
  const state = createGame();
  const generator = addBuilding(state, "player", "generator", 0, 0);
  const first = upgradeBuilding(state, "player", generator.id);
  assert(first.ok && first.cost === 200, "level two should cost 200 Credits");
  assert(generator.level === 2 && generator.maxHealth === 100, "level two should increase level and maximum health");
  assert(!upgradeBuilding(state, "player", generator.id).ok, "a structure cannot upgrade twice in one turn");
  beginNextRound(state);
  const second = upgradeBuilding(state, "player", generator.id);
  assert(second.ok && second.cost === 350 && generator.level === 3, "level three should cost 350 Credits");
  assert(!upgradeBuilding(state, "player", generator.id).ok, "level three should be the cap");
  const energyBefore = state.players.player.energy;
  applyIncome(state, "player");
  assert(state.players.player.energy === energyBefore + 60, "level three Generator should produce 60 Energy");
}

function testUpgradedMissile() {
  const state = createGame();
  const silo = addBuilding(state, "player", "silo", 0, 0);
  const target = addBuilding(state, "enemy", "factory", 0, 0);
  assert(upgradeBuilding(state, "player", silo.id).ok, "Silo should upgrade to level two");
  beginNextRound(state);
  assert(upgradeBuilding(state, "player", silo.id).ok, "Silo should upgrade to level three");
  state.phase = "attack";
  const oldRandom = Math.random;
  Math.random = () => 0;
  try {
    const prepared = prepareMissile(state, silo.id, 0, 0);
    assert(prepared.ok && prepared.missile.directDamage === 80, "level three Silo should deal 80 direct damage");
    resolveMissile(state, prepared.missile);
    assert(target.health === 10, "upgraded missile damage should reach its target");
  } finally {
    Math.random = oldRandom;
  }
}

function testUpgradedRadar() {
  const state = createGame();
  const radar = addBuilding(state, "player", "radar", 0, 0);
  assert(upgradeBuilding(state, "player", radar.id).ok, "Radar should upgrade to level two");
  const result = scanArea(state, "player", radar.id, 2, 4);
  assert(result.ok && result.radius === 2 && result.duration === 3, "level two Radar should scan 5×5 for three turns");
  assert(state.fog.player[2 * 6].currentlyVisible, "the expanded scan should reveal cells two tiles away");
  assert(!state.fog.player[4 * 6 + 5].currentlyVisible, "the expanded scan should not reach cells three tiles away");
}

function testUpgradedRobotFactory() {
  const state = createGame();
  const factory = addBuilding(state, "player", "robotFactory", 0, 0);
  assert(upgradeBuilding(state, "player", factory.id).ok, "Robot Factory should upgrade to level two");
  beginNextRound(state);
  assert(upgradeBuilding(state, "player", factory.id).ok, "Robot Factory should upgrade to level three");
  const result = produceRobot(state, "player", factory.id);
  assert(result.ok, "level three Robot Factory should produce a robot");
  const robot = state.robots[0];
  assert(robot.level === 3 && robot.health === 160 && robot.buildTurnsRemaining === 1, "level three robot should have upgraded stats and finish in one turn");
  assert(state.players.player.credits === 350, "level three Robot Factory should reduce the robot purchase cost to 100 Credits");
}

function testMissileDamage() {
  const state = createGame();
  const silo = addBuilding(state, "player", "silo", 0, 0);
  const target = addBuilding(state, "enemy", "factory", 0, 0);
  const oldRandom = Math.random;
  state.phase = "attack";
  Math.random = () => 0;
  try {
    const prepared = prepareMissile(state, silo.id, 0, 0);
    assert(prepared.ok, "silo should launch");
    assert(state.players.player.energy === 80, "missile launch should cost 20 Energy");
    resolveMissile(state, prepared.missile);
    assert(target.health === 30, "accurate missile should inflict 60 direct damage");
    assert(!prepareMissile(state, silo.id, 0, 0).ok, "a silo cannot fire twice in one turn");
  } finally {
    Math.random = oldRandom;
  }
}

function testRobotLifecycle() {
  const state = createGame();
  const factory = addBuilding(state, "player", "robotFactory", 0, 0);
  const credits = state.players.player.credits;
  assert(produceRobot(state, "player", factory.id).ok, "factory should start robot production");
  assert(state.players.player.credits === credits - 200, "production should cost 200 Credits");
  const robot = state.robots[0];
  assert(robot.status === "building", "new robot should start building");
  applyIncome(state, "player");
  assert(robot.status === "building" && robot.buildTurnsRemaining === 1, "robot should need another turn to finish");
  applyIncome(state, "player");
  assert(robot.status === "ready", "robot should become ready after two turns");
  assert(deployRobot(state, "player", robot.id, 1, 0).ok, "ready robot should deploy to an open tile");
  assert(robot.status === "deploying" && state.players.player.energy === 70, "deployment should cost 30 Energy");
}

function testRobotSpecializations() {
  const attackerState = createGame();
  const attackerFactory = addBuilding(attackerState, "player", "robotFactory", 0, 0);
  assert(produceRobot(attackerState, "player", attackerFactory.id, "attacker").ok, "factory should produce an Assault Robot");
  assert(attackerState.players.player.credits === 800 && attackerState.robots[0].role === "attacker", "Assault Robot should cost 200 Credits and retain its role");

  const engineerState = createGame();
  const engineerFactory = addBuilding(engineerState, "player", "robotFactory", 0, 0);
  assert(produceRobot(engineerState, "player", engineerFactory.id, "engineer").ok, "factory should produce an Engineer Robot");
  assert(engineerState.players.player.credits === 750 && engineerState.robots[0].role === "engineer", "Engineer Robot should cost 250 Credits and retain its role");
  assert(!produceRobot(engineerState, "player", engineerFactory.id, "unknown").ok, "unknown robot roles should be rejected");
}

function testEngineerRobot() {
  const state = createGame();
  const factory = addBuilding(state, "player", "robotFactory", 0, 0);
  const generator = addBuilding(state, "player", "generator", 1, 0);
  generator.health = 20;
  assert(produceRobot(state, "player", factory.id, "engineer").ok, "factory should produce an Engineer Robot");
  const engineer = state.robots[0];
  applyIncome(state, "player");
  applyIncome(state, "player");
  assert(engineer.status === "ready", "Engineer Robot should finish production after two turns");
  assert(deployRobot(state, "player", engineer.id, 5, 0).ok, "Engineer Robot should deploy to an open tile on its island");
  assert(engineer.status === "working", "Engineer Robot should enter its support role after deployment");
  const initialHealth = generator.health;
  advanceRobots(state, "player");
  assert(engineer.status === "moving" && engineer.x === 4 && generator.health === initialHealth, "an Engineer Robot on a normal tile should move toward a damaged building");
  advanceRobots(state, "player");
  advanceRobots(state, "player");
  advanceRobots(state, "player");
  assert(generator.health === 36 && engineer.status === "working", "an Engineer Robot should repair 20% of a structure's maximum health when it reaches it");
}

function testRobotCannon() {
  const state = createGame();
  const cannon = addBuilding(state, "player", "robotCannon", 0, 0);
  const attacker = {
    id: "robot-cannon-test", owner: "enemy", role: "attacker", x: CONFIG.mapSizes.standard.columns - 1, y: 0,
    status: "moving", level: 1, health: 120, maxHealth: 120,
    target: { owner: "player", col: 2, row: 2 }
  };
  state.robots.push(attacker);
  advanceRobots(state, "player");
  assert(attacker.health === 70 && cannon.actions.robotDefenseUsed, "cannon should hit an Assault Robot at the five-tile edge once per turn");
  advanceRobots(state, "player");
  assert(attacker.health === 70, "cannon should not fire more than once in the same turn");
  beginNextRound(state);
  advanceRobots(state, "player");
  assert(attacker.health === 20, "cannon should fire again after the next turn begins");
  beginNextRound(state);
  advanceRobots(state, "player");
  assert(attacker.health === 0 && attacker.status === "destroyed", "cannon should destroy an Assault Robot after enough hits");
}

function testRobotMovement() {
  const state = createGame();
  const robot = {
    id: "robot-movement-test", owner: "player", x: 1, y: 1, status: "moving",
    health: 120, target: { owner: "enemy", col: 2, row: 3 }
  };
  state.robots.push(robot);
  const movements = advanceRobots(state, "player");
  assert(robot.x === 2 && robot.y === 1, "robot logic should still advance one horizontal tile per turn");
  assert(movements.length === 1 && movements[0].fromX === 1 && movements[0].fromY === 1, "movement should include its starting tile");
  assert(movements[0].toX === 2 && movements[0].toY === 1, "movement should expose its destination for animation");
}

function testAssaultRobotDamage() {
  const state = createGame();
  const target = state.buildings.find(item => item.owner === "enemy" && item.type === "command");
  state.robots.push({
    id: "robot-assault-damage-test", owner: "player", role: "attacker", x: CONFIG.mapSizes.standard.columns + target.col,
    y: target.row, status: "moving", level: 1, health: 120, maxHealth: 120,
    target: { owner: "enemy", col: target.col, row: target.row }
  });
  const oldRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const expectedDamage = Math.ceil(target.maxHealth * CONFIG.robot.attackDamageFraction);
    advanceRobots(state, "player");
    assert(target.health === target.maxHealth - expectedDamage, "Assault Robot should remove 20% of target maximum health each turn");
    advanceRobots(state, "player");
    assert(target.health === target.maxHealth - expectedDamage * 2, "Assault Robot should damage its target again on its next attack turn");
    assert(state.stats.damageDealt === expectedDamage * 2, "Assault Robot damage should update campaign stats");
  } finally {
    Math.random = oldRandom;
  }
}

function testInterception() {
  const state = createGame();
  const silo = addBuilding(state, "player", "silo", 0, 0);
  const target = state.buildings.find(item => item.owner === "enemy" && item.type === "command");
  const defense = addBuilding(state, "enemy", "defense", 0, 3);
  state.currentPlayer = "enemy";
  state.phase = "enemy";
  assert(upgradeBuilding(state, "enemy", defense.id).ok, "Air Defense should upgrade to level two");
  beginNextRound(state);
  state.currentPlayer = "enemy";
  state.phase = "enemy";
  assert(upgradeBuilding(state, "enemy", defense.id).ok, "Air Defense should upgrade to level three");
  state.currentPlayer = "player";
  const oldRandom = Math.random;
  state.phase = "attack";
  Math.random = () => 0;
  try {
    const prepared = prepareMissile(state, silo.id, 2, 4);
    const result = resolveMissile(state, prepared.missile);
    assert(result.intercepted, "a successful Air Defense roll should intercept");
    assert(result.interceptor.col === defense.col && result.interceptor.row === defense.row, "interception should identify its launch point for the animation");
    assert(defense.actions.used, "an intercept attempt consumes the defense action");
    assert(target.health === target.maxHealth, "intercepted missile must not cause damage");
  } finally {
    Math.random = oldRandom;
  }
}

function testVictory() {
  const state = createGame();
  state.buildings.find(item => item.owner === "enemy" && item.type === "command").health = 0;
  assert(checkGameOver(state) === "player", "destroyed enemy Command Center should award victory");
  assert(state.ended && state.phase === "ended", "victory should end the campaign");
}

function testSaveValidation() {
  const nativeStorage = typeof globalThis.localStorage !== "undefined";
  const entries = new Map();
  const previousValue = nativeStorage ? localStorage.getItem(SAVE_KEY) : null;
  if (!nativeStorage) {
    globalThis.localStorage = {
      getItem: key => entries.has(key) ? entries.get(key) : null,
      setItem: (key, value) => entries.set(key, String(value)),
      removeItem: key => entries.delete(key)
    };
  }
  try {
    const original = createGame();
    saveGame(original);
    assert(loadGame().turn === original.turn, "saved state should load");
    const atomicSave = createGame();
    atomicSave.research.unlocked.push("atomic");
    addBuilding(atomicSave, "player", "atomicSilo", 0, 0).specialAmmo = 0;
    saveGame(atomicSave);
    assert(loadGame().buildings.find(item => item.type === "atomicSilo").specialAmmo === 0, "atomic ammunition should persist in saves");
    const large = createGame("normal", "large");
    saveGame(large);
    assert(loadGame().mapSize === "large" && loadGame().fog.player.length === 48, "large-map saves should retain their map dimensions");
    const versionFive = createGame();
    versionFive.version = 5;
    delete versionFive.mines;
    for (const building of versionFive.buildings) delete building.actions.robotDefenseUsed;
    versionFive.robots.push({
      id: "legacy-robot", owner: "player", x: 0, y: 0, status: "ready", level: 1, health: 120, maxHealth: 120
    });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 5, state: versionFive }));
    const migratedVersionFive = loadGame();
    assert(migratedVersionFive.robots[0].role === "attacker", "version five robots should migrate to Assault Robots");
    assert(migratedVersionFive.buildings[0].actions.robotDefenseUsed === false, "version five structures should gain robot-cannon action state");
    assert(migratedVersionFive.mines.length === CONFIG.economy.minesPerSide * 2, "version five saves should receive resource mines");
    const versionSix = createGame();
    versionSix.version = 6;
    delete versionSix.mines;
    versionSix.robots.push({
      id: "legacy-engineer", owner: "player", role: "engineer", x: 0, y: 0, status: "working",
      level: 1, health: 100, maxHealth: 100
    });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 6, state: versionSix }));
    const migratedVersionSix = loadGame();
    assert(migratedVersionSix.mines.length === CONFIG.economy.minesPerSide * 2, "version six saves should receive resource mines");
    assert(migratedVersionSix.robots[0].role === "engineer" && migratedVersionSix.robots[0].mineId === null, "older Engineer Robots should migrate into repair mode");
    const versionTwo = createGame();
    versionTwo.version = 2;
    versionTwo.buildings[0].level = 2;
    versionTwo.buildings[0].actions.upgradeUsed = true;
    delete versionTwo.mapSize;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 2, state: versionTwo }));
    const migratedVersionTwo = loadGame();
    assert(migratedVersionTwo.version === SAVE_VERSION && migratedVersionTwo.mapSize === "standard", "version two saves should migrate to the standard map");
    assert(migratedVersionTwo.buildings[0].level === 2, "version two upgrade levels should be preserved");
    const versionFour = createGame("normal", "large");
    versionFour.version = 4;
    delete versionFour.research;
    delete versionFour.mines;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 4, state: versionFour }));
    const migratedVersionFour = loadGame();
    assert(migratedVersionFour.version === SAVE_VERSION && migratedVersionFour.mapSize === "large", "version four saves should keep their map and gain research data");
    assert(migratedVersionFour.mines.length === CONFIG.economy.minesPerSide * 2, "version four saves should receive resource mines");
    assert(migratedVersionFour.research.points === 0, "old saves should start with no stored Research Points");
    const versionThree = createGame("normal", "large");
    versionThree.version = 3;
    delete versionThree.campaign;
    delete versionThree.mines;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 3, state: versionThree }));
    const migratedVersionThree = loadGame();
    assert(migratedVersionThree.version === SAVE_VERSION && migratedVersionThree.mapSize === "large", "version three saves should retain their map size");
    assert(migratedVersionThree.campaign.playerCountryId === "independent", "version three saves should receive legacy campaign metadata");
    localStorage.setItem(SAVE_KEY, "{broken json");
    let rejected = false;
    try { loadGame(); } catch { rejected = true; }
    assert(rejected, "corrupt JSON must be rejected");
    const legacy = createGame();
    legacy.version = 1;
    delete legacy.mines;
    for (const building of legacy.buildings) {
      delete building.level;
      delete building.actions.upgradeUsed;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, state: legacy }));
    const migrated = loadGame();
    assert(migrated.version === SAVE_VERSION && migrated.buildings.every(building => building.level === 1), "version one saves should migrate to level-one structures");
    assert(JSON.parse(localStorage.getItem(SAVE_KEY)).version === SAVE_VERSION, "migrated saves should persist in the current format");
    deleteSavedGame();
  } finally {
    if (nativeStorage && previousValue !== null) localStorage.setItem(SAVE_KEY, previousValue);
    else deleteSavedGame();
    if (!nativeStorage) delete globalThis.localStorage;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
