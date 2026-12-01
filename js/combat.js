import { CONFIG } from "./config.js";
import { addLog, getBoardDimensions, getBuildingAt, getBuildings, revealArea, refreshFogMemory, checkGameOver } from "./game.js";

// Spend energy and reserve the selected silo before the missile animation starts.
export function prepareMissile(state, siloId, targetCol, targetRow, warhead = "standard") {
  const atomic = warhead === "atomic";
  const siloType = atomic ? "atomicSilo" : "silo";
  const silo = state.buildings.find(item => item.id === siloId && item.owner === state.currentPlayer && item.type === siloType && item.health > 0);
  const targetOwner = state.currentPlayer === "player" ? "enemy" : "player";
  if (!silo || silo.actions.used) return { ok: false, message: "Select an active Missile Silo." };
  if (atomic && (!state.research.unlocked.includes("atomic") || silo.specialAmmo < 1)) {
    return { ok: false, message: "This Atomic Missile Silo has no unused warhead." };
  }
  const inAttackPhase = state.currentPlayer === "enemy" ? state.phase === "enemy" : state.phase === "attack";
  if (state.busy || state.ended || !inAttackPhase) return { ok: false, message: "Weapons are locked during this phase." };
  const energyCost = atomic ? CONFIG.combat.atomicEnergy : CONFIG.combat.missileEnergy;
  if (state.players[state.currentPlayer].energy < energyCost) return { ok: false, message: "Not enough Energy to launch a missile." };
  const board = getBoardDimensions(state);
  if (targetCol < 0 || targetCol >= board.columns || targetRow < 0 || targetRow >= board.rows) return { ok: false, message: "Invalid target sector." };
  state.players[state.currentPlayer].energy -= energyCost;
  silo.actions.used = true;
  if (atomic) silo.specialAmmo -= 1;
  state.stats.missilesLaunched += state.currentPlayer === "player" ? 1 : 0;
  const levelBonus = silo.level - 1;
  const missileName = atomic ? "Atomic missile launched" : "Missile launched";
  addLog(state, `${state.currentPlayer === "player" ? missileName : `Enemy ${missileName.toLowerCase()}`} from level ${silo.level} Silo toward sector ${targetCol + 1}-${targetRow + 1}.`);
  const guidanceBonus = state.research.unlocked.includes("guidance") ? CONFIG.research.guidanceAccuracyBonus : 0;
  const baseAccuracy = atomic ? CONFIG.combat.atomicAccuracy : CONFIG.combat.missileAccuracy;
  return {
    ok: true,
    missile: {
      owner: state.currentPlayer, targetOwner, col: targetCol, row: targetRow,
      sourceCol: silo.col, sourceRow: silo.row,
      atomic,
      hitChance: Math.min(0.99, baseAccuracy + levelBonus * CONFIG.upgrades.siloAccuracyPerLevel + guidanceBonus),
      directDamage: (atomic ? CONFIG.combat.atomicDirectDamage : CONFIG.combat.directDamage) + levelBonus * CONFIG.upgrades.siloDamagePerLevel,
      splashDamage: (atomic ? CONFIG.combat.atomicSplashDamage : CONFIG.combat.splashDamage) + levelBonus * 5
    }
  };
}

// Resolve interception and damage separately from drawing the missile flight.
export function resolveMissile(state, missile) {
  const board = getBoardDimensions(state);
  const interceptors = [
    ...getBuildings(state, missile.targetOwner, "defense"),
    ...getBuildings(state, missile.targetOwner, "shield")
  ].filter(defense => {
    const range = defense.type === "defense"
      ? getDefenseRange(defense)
      : CONFIG.structures.shield.range + (defense.level >= 3 ? 1 : 0);
    return !defense.actions.used && Math.abs(defense.col - missile.col) + Math.abs(defense.row - missile.row) <= range;
  });
  for (const defense of interceptors) {
    defense.actions.used = true;
    const chance = defense.type === "shield"
      ? Math.min(0.95, CONFIG.combat.shieldChance + (defense.level - 1) * CONFIG.upgrades.defenseChancePerLevel)
      : Math.min(0.9, CONFIG.combat.defenseChance + (defense.level - 1) * CONFIG.upgrades.defenseChancePerLevel);
    if (Math.random() < chance) {
      state.stats.interceptions += missile.targetOwner === "player" ? 1 : 0;
      const interceptorName = defense.type === "shield" ? "Shield Projector" : "Air Defense";
      addLog(state, `${missile.targetOwner === "player" ? "Your" : "Enemy"} level ${defense.level} ${interceptorName} intercepted the missile.`, "danger");
      revealArea(state, missile.owner, missile.col, missile.row, 1, 1);
      return {
        intercepted: true, hit: false, atomic: Boolean(missile.atomic), impactCol: missile.col, impactRow: missile.row,
        interceptor: { col: defense.col, row: defense.row }
      };
    }
    const interceptorName = defense.type === "shield" ? "Shield Projector" : "Air Defense";
    addLog(state, `${missile.targetOwner === "player" ? "Your" : "Enemy"} level ${defense.level} ${interceptorName} missed its interception attempt.`);
  }

  const didHit = Math.random() < missile.hitChance;
  const impactCol = didHit ? missile.col : clamp(missile.col + randomOffset(), 0, board.columns - 1);
  const impactRow = didHit ? missile.row : clamp(missile.row + randomOffset(), 0, board.rows - 1);
  revealArea(state, missile.owner, impactCol, impactRow, 1, CONFIG.turns.missileRevealTurns);
  if (didHit && missile.owner === "player") state.stats.hits += 1;
  const direct = getBuildingAt(state, missile.targetOwner, impactCol, impactRow);
  if (direct) applyDamage(state, direct, missile.directDamage || CONFIG.combat.directDamage, missile.owner);
  for (const building of getBuildings(state, missile.targetOwner)) {
    if (building === direct) continue;
    if (Math.abs(building.col - impactCol) + Math.abs(building.row - impactRow) <= 1) {
      applyDamage(state, building, missile.splashDamage || CONFIG.combat.splashDamage, missile.owner);
    }
  }
  if (!direct) addLog(state, `${didHit ? "Strike" : "Miss"}: no structure at sector ${impactCol + 1}-${impactRow + 1}.`);
  refreshFogMemory(state);
  checkGameOver(state);
  return { intercepted: false, hit: didHit, atomic: Boolean(missile.atomic), impactCol, impactRow };
}

export function getDefenseRange(defense) {
  return CONFIG.structures.defense.range + (defense.level >= 3 ? 1 : 0);
}

function applyDamage(state, building, damage, owner) {
  const actualDamage = Math.min(building.health, damage);
  building.health -= actualDamage;
  if (building.type === "command") {
    const base = state.players[building.owner];
    base.baseHealth = Math.ceil(building.health / building.maxHealth * base.maxBaseHealth);
  }
  if (owner === "player") state.stats.damageDealt += actualDamage;
  addLog(state, `${CONFIG.structures[building.type].name} hit for ${actualDamage} damage (${building.health}/${building.maxHealth} HP).`, building.health === 0 ? "danger" : "normal");
  if (building.health === 0) {
    addLog(state, `${CONFIG.structures[building.type].name} destroyed.`, "danger");
    if (owner === "player") state.stats.buildingsDestroyed += 1;
  }
}

function randomOffset() {
  return Math.floor(Math.random() * 3) - 1;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
