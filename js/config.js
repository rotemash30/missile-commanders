// Central balance values keep game rules easy to inspect and tune.
export const CONFIG = Object.freeze({
  board: { columns: 6, rows: 5, width: 1200, height: 700 },
  mapSizes: {
    standard: { label: "Standard · 6×5", columns: 6, rows: 5 },
    large: { label: "Large · 8×6", columns: 8, rows: 6 }
  },
  countries: {
    israel: { name: "Israel", flag: "🇮🇱", playable: true, bonus: "Starts with a free Level 2 Air Defense.", startingStructures: [{ type: "defense", level: 2 }] },
    usa: { name: "United States", flag: "🇺🇸", playable: true, bonus: "Starts with 300 extra Credits.", startingCredits: 300 },
    japan: { name: "Japan", flag: "🇯🇵", playable: true, bonus: "Starts with a free Level 2 Radar Station.", startingStructures: [{ type: "radar", level: 2 }] },
    germany: { name: "Germany", flag: "🇩🇪", playable: true, bonus: "Starts with a free Level 2 Power Generator.", startingStructures: [{ type: "generator", level: 2 }] },
    uk: { name: "United Kingdom", flag: "🇬🇧", playable: true, bonus: "Starts with a free Level 2 Missile Silo.", startingStructures: [{ type: "silo", level: 2 }] },
    france: { name: "France", flag: "🇫🇷", playable: true, bonus: "Starts with 150 extra Energy.", startingEnergy: 150 },
    iran: {
      name: "Iran",
      flag: "🇮🇷",
      playable: false,
      bonus: "Hard-mode boss with a Level 2 Missile Silo, Level 2 Air Defense, and 400 extra Credits.",
      startingCredits: 400,
      startingStructures: [{ type: "silo", level: 2 }, { type: "defense", level: 2 }]
    },
    independent: { name: "Independent Command", flag: "🛡️", playable: false, bonus: "Legacy campaign." }
  },
  campaign: { winsToBoss: 4, bossCountry: "iran" },
  economy: { startingCredits: 1000, startingEnergy: 100, minesPerSide: 2, mineIncomeMin: 20, mineIncomeMax: 40 },
  combat: {
    missileEnergy: 20, missileAccuracy: 0.85, directDamage: 60, splashDamage: 20, defenseChance: 0.55,
    atomicEnergy: 60, atomicAccuracy: 0.9, atomicDirectDamage: 120, atomicSplashDamage: 70,
    shieldChance: 0.75
  },
  research: {
    pointsPerLabTurn: 1,
    guidanceAccuracyBonus: 0.1,
    projects: {
      atomic: { name: "Atomic Payload", cost: 3, description: "Unlocks the single-use Atomic Missile Silo: a heavy strike that damages five cells in a cross." },
      shield: { name: "Reactive Shield", cost: 2, description: "Unlocks the Shield Projector, which has a 75% chance to intercept missiles within two cells." },
      guidance: { name: "Smart Guidance", cost: 2, description: "Improves the accuracy of conventional and atomic missiles by 10%." }
    }
  },
  robot: {
    purchaseCredits: 200, deployEnergy: 30, health: 120, attackDamageFraction: 0.2, turnsToBuild: 2,
    engineer: { purchaseCredits: 250, deployEnergy: 30, health: 100, turnsToBuild: 2, repairFractionPerTurn: 0.2 },
    defense: { range: 5, damage: 50, damagePerLevel: 15 }
  },
  upgrades: {
    maxLevel: 3,
    costs: { 2: 200, 3: 350 },
    healthIncreasePerLevel: 0.25,
    energyIncomePerLevel: 15,
    creditIncomePerLevel: 75,
    siloDamagePerLevel: 10,
    siloAccuracyPerLevel: 0.05,
    defenseChancePerLevel: 0.1,
    radarRadiusByLevel: [0, 1, 2, 2],
    radarRevealTurnsPerLevel: 1,
    robotPurchaseDiscountPerLevel: 0.25,
    robotHealthPerLevel: 20
  },
  turns: { maxLogEntries: 20, missileRevealTurns: 3, radarRevealTurns: 2, aiDelayMin: 400, aiDelayMax: 700 },
  structures: {
    command: { name: "Command Center", cost: 0, health: 200, description: "The heart of your island. Losing it ends the campaign.", symbol: "⌂", color: "#56cfac", mandatory: true },
    generator: { name: "Power Generator", cost: 150, health: 80, description: "Produces 30 Energy at the start of each turn.", symbol: "ϟ", color: "#f6ca63", energyIncome: 30 },
    factory: { name: "Credit Factory", cost: 200, health: 90, description: "Produces 150 Credits at the start of each turn.", symbol: "▦", color: "#8fc9fb", creditIncome: 150 },
    silo: { name: "Missile Silo", cost: 250, health: 100, description: "Launch one missile per turn for 20 Energy. Upgrades improve accuracy and damage.", symbol: "▲", color: "#ff9178" },
    defense: { name: "Air Defense", cost: 220, health: 100, description: "Intercept missiles within 2 tiles. Upgrades improve chance and range.", symbol: "◇", color: "#b9a2ff", range: 2 },
    radar: { name: "Radar Station", cost: 180, health: 70, description: "Scan a 3×3 area once per turn. Upgrades expand the scan and intel duration.", symbol: "◎", color: "#63d9e8" },
    robotFactory: { name: "Robot Factory", cost: 300, health: 120, description: "Build Assault Robots or Engineer Robots. Upgrades reduce costs and improve production.", symbol: "▣", color: "#e5a5d2" },
    robotCannon: { name: "Robot Defense Cannon", cost: 400, health: 140, description: "Automatically fires at attacking robots within a 5-tile radius once per turn.", symbol: "⌖", color: "#ffb46b" },
    researchLab: { name: "Research Lab", cost: 350, health: 100, description: "Generates Research Points every turn. Upgrade it to accelerate research.", symbol: "⌬", color: "#9bd5ff" },
    atomicSilo: { name: "Atomic Missile Silo", cost: 600, health: 120, description: "Launch one atomic missile per silo. Its blast damages the target and four adjacent cells.", symbol: "☢", color: "#c5e87a", requiresTech: "atomic" },
    shield: { name: "Shield Projector", cost: 400, health: 110, description: "A 75% chance to intercept a missile within two cells once per turn.", symbol: "⬡", color: "#8de7f5", range: 2, requiresTech: "shield" }
  },
  difficulty: {
    easy: { label: "Easy", maxBuilds: 1, accuracyModifier: -0.15, delay: 650 },
    normal: { label: "Normal", maxBuilds: 2, accuracyModifier: 0, delay: 500 },
    hard: { label: "Hard", maxBuilds: 2, accuracyModifier: 0.1, delay: 400 }
  }
});

export const SAVE_KEY = "shatteredTide.save.v1";
export const SAVE_VERSION = 7;
export const SETTINGS_KEY = "shatteredTide.settings.v1";
export const BEST_SCORE_KEY = "shatteredTide.bestScore.v1";
