import { CONFIG } from "./config.js";
import { createGame, addLog, checkGameOver, getNextMission, getTileIndex, recordCampaignResult, scoreCampaign, isPlayerPhase } from "./game.js";
import { getRobotPurchaseCost, getUpgradeCost, upgradeBuilding, placeBuilding, produceRobot, scanArea, deployRobot, advanceRobots, learnResearch } from "./buildings.js";
import { prepareMissile, resolveMissile } from "./combat.js";
import { runEnemyTurn } from "./ai.js";
import { saveGame, loadGame, hasSavedGame, deleteSavedGame, loadSettings, saveSettings, setBestScore } from "./storage.js";
import { bindUI, update as updateUI } from "./ui.js?v=2";

let state = null;
let ui;
let soundSettings = loadSettings();
let audioContext = null;
let resultShown = false;

// Initialize listeners and restore only user preferences until a campaign begins.
ui = bindUI({
  onStart: requestStartCampaign,
  onAgain: startNextMission,
  onMenu: returnToMenu,
  onEndTurn: endPlayerTurn,
  onCellClick: performCellAction,
  onUnitAction: performUnitAction,
  onSave: saveManually,
  onLoad: loadManually,
  onDeleteSave: deleteSave,
  onNewGame: confirmNewCampaign,
  onSoundToggle: toggleSound,
  onVolume: setVolume
});
ui.setSoundState(soundSettings.sound, soundSettings.volume);
ui.updateSaveAvailability(hasSavedGame());

async function requestStartCampaign(difficulty = "normal", mapSize = "standard", countryId = "israel") {
  if (hasSavedGame() && !(await ui.confirm("Start a new campaign and replace the saved campaign?"))) return;
  startCampaign(difficulty, mapSize, countryId);
}

function startCampaign(difficulty = "normal", mapSize = "standard", countryId = "israel", campaignSetup = null) {
  state = createGame(difficulty, mapSize, countryId, campaignSetup);
  resultShown = false;
  ui.showGame();
  ui.setSelection(null);
  updateUI(state);
  playSound("turn");
  autoSave();
}

function startNextMission() {
  if (!state?.campaign) return startCampaign();
  const nextMission = getNextMission(state);
  startCampaign(
    nextMission.difficulty,
    nextMission.mapSize,
    nextMission.playerCountryId,
    nextMission.newCampaign ? null : nextMission.campaignSetup
  );
}

async function confirmNewCampaign() {
  if (state && !state.ended && !(await ui.confirm("Start a new campaign? Your current saved campaign will be replaced."))) return;
  startCampaign(
    document.getElementById("difficulty").value,
    document.getElementById("map-size").value,
    document.getElementById("country-select").value
  );
}

async function returnToMenu() {
  if (state && !state.ended && !(await ui.confirm("Return to the main menu? Your campaign is autosaved."))) return;
  ui.showStart();
  ui.updateSaveAvailability(hasSavedGame());
}

async function performUnitAction(action, id) {
  if (!state || !isPlayerPhase(state) || state.busy) return;
  if (action === "learnResearch") {
    const [labId, projectId] = id.split("|");
    const result = learnResearch(state, "player", labId, projectId);
    if (!result.ok) return ui.showMessage(result.message);
    ui.clearSelection();
    updateUI(state);
    playSound("research");
    autoSave();
    return;
  }
  if (action === "research") {
    ui.setSelection({ kind: "research", id });
    updateUI(state);
    playSound("button");
    return;
  }
  if (action === "upgrade") {
    const building = state.buildings.find(item => item.id === id && item.owner === "player" && item.health > 0);
    if (!building) return ui.showMessage("Select an active structure to upgrade.");
    const nextLevel = building.level + 1;
    const cost = getUpgradeCost(nextLevel);
    if (!cost) return ui.showMessage("This structure is already at maximum level.");
    if (!(await ui.confirm(`Upgrade ${CONFIG.structures[building.type].name} to level ${nextLevel} for ${cost} Credits?`))) return;
    const result = upgradeBuilding(state, "player", id);
    if (!result.ok) return ui.showMessage(result.message);
    ui.clearSelection();
    state.busy = true;
    updateUI(state);
    playSound("build");
    await ui.animateUpgrade(state, result.building);
    state.busy = false;
    updateUI(state);
    autoSave();
    return;
  }
  if (action === "produce") {
    const [factoryId, robotType = "attacker"] = id.split("|");
    const factory = state.buildings.find(item => item.id === factoryId && item.owner === "player" && item.type === "robotFactory");
    if (!factory) return ui.showMessage("Select an active Robot Factory.");
    const cost = getRobotPurchaseCost(factory, robotType);
    const robotName = robotType === "engineer" ? "Engineer Robot" : "Assault Robot";
    if (!(await ui.confirm(`Start ${robotName} production for ${cost} Credits?`))) return;
    const result = produceRobot(state, "player", factory.id, robotType);
    if (!result.ok) return ui.showMessage(result.message);
    playSound("build");
    updateUI(state);
    return;
  }
  const kinds = { silo: "missile", atomic: "atomic", radar: "radar", robot: "robot", defense: "defense", shield: "shield", robotCannon: "robotCannon" };
  if (kinds[action]) {
    if ((action === "silo" || action === "atomic") && state.phase === "build") state.phase = "attack";
    const robot = action === "robot" ? state.robots.find(item => item.id === id) : null;
    ui.setSelection({ kind: kinds[action], id, role: robot?.role });
    updateUI(state);
    playSound("button");
  }
}

async function performCellAction(owner, col, row, selection) {
  if (!state || !isPlayerPhase(state) || state.busy || state.ended) return;
  if (selection.kind === "build") {
    if (owner !== "player") return ui.showMessage("Structures can only be placed on your island.");
    const definition = CONFIG.structures[selection.type];
    if (definition.cost >= 200 && !(await ui.confirm(`Construct ${definition.name} for ${definition.cost} Credits?`))) return;
    const result = placeBuilding(state, "player", selection.type, col, row);
    if (!result.ok) return ui.showMessage(result.message);
    playSound("build");
    ui.clearSelection();
    updateUI(state);
    return;
  }
  if (selection.kind === "radar") {
    if (owner !== "enemy") return ui.showMessage("Choose a sector on the enemy island.");
    const result = scanArea(state, "player", selection.id, col, row);
    if (!result.ok) return ui.showMessage(result.message);
    playSound("radar");
    state.busy = true;
    ui.clearSelection();
    updateUI(state);
    await ui.animateRadarScan(state, "enemy", col, row, result.radius);
    state.busy = false;
    updateUI(state);
    autoSave();
    return;
  }
  if (selection.kind === "missile" || selection.kind === "atomic") {
    if (owner !== "enemy") return ui.showMessage("Missiles must target the enemy island.");
    if (!state.fog.player[getTileIndex(state, col, row)].everSeen) return ui.showMessage("That sector is unscouted. Scan it with Radar first.");
    const atomic = selection.kind === "atomic";
    const launchMessage = atomic
      ? `Launch your single-use atomic missile at sector ${col + 1}-${row + 1}? The five-cell blast costs ${CONFIG.combat.atomicEnergy} Energy.`
      : `Launch a missile at sector ${col + 1}-${row + 1} for ${CONFIG.combat.missileEnergy} Energy?`;
    if (!(await ui.confirm(launchMessage))) return;
    const prepared = prepareMissile(state, selection.id, col, row, atomic ? "atomic" : "standard");
    if (!prepared.ok) return ui.showMessage(prepared.message);
    ui.clearSelection();
    state.busy = true;
    updateUI(state);
    playSound("launch");
    await ui.animateMissile(state, prepared.missile);
    const outcome = resolveMissile(state, prepared.missile);
    if (outcome.intercepted) await ui.animateInterception(state, outcome, prepared.missile.targetOwner);
    await ui.animateImpact(state, outcome, prepared.missile.targetOwner);
    state.busy = state.ended;
    playSound(outcome.intercepted ? "intercept" : "explosion");
    updateUI(state);
    if (checkGameOver(state)) finishCampaign();
    else autoSave();
    return;
  }
  if (selection.kind === "robot") {
    if (owner !== "player") return ui.showMessage("Deploy robots on your island.");
    const result = deployRobot(state, "player", selection.id, col, row);
    if (!result.ok) return ui.showMessage(result.message);
    const robot = state.robots.find(item => item.id === selection.id);
    ui.clearSelection();
    state.busy = true;
    updateUI(state);
    playSound("robot");
    await ui.animateDeploy(state, robot);
    robot.status = robot.role === "engineer" ? robot.mineId ? "mining" : "working" : "moving";
    state.busy = false;
    updateUI(state);
  }
}

async function endPlayerTurn() {
  if (!state || !isPlayerPhase(state) || state.busy || state.ended) return;
  ui.clearSelection();
  state.currentPlayer = "enemy";
  state.phase = "enemy";
  state.busy = false;
  addLog(state, "Your command phase complete. Enemy forces are moving.");
  updateUI(state);
  playSound("turn");
  try {
    await runEnemyTurn(state, {
      onUpdate: () => updateUI(state),
      animateMissile: missile => ui.animateMissile(state, missile),
      animateInterception: (outcome, owner) => ui.animateInterception(state, outcome, owner),
      animateImpact: (outcome, owner) => ui.animateImpact(state, outcome, owner),
      animateRadarScan: (owner, col, row, radius) => ui.animateRadarScan(state, owner, col, row, radius),
      animateUpgrade: building => ui.animateUpgrade(state, building),
      animateRobotMovement: movements => ui.animateRobotMovement(state, movements),
      onPlayerTurn: playerRoundStarted,
      onGameOver: finishCampaign
    });
  } catch (error) {
    state.busy = true;
    state.phase = "error";
    updateUI(state);
    ui.showMessage(`Enemy turn stopped unexpectedly: ${error.message}`);
  }
}

async function playerRoundStarted() {
  if (state.ended) return finishCampaign();
  const robotMovements = advanceRobots(state, "player");
  if (robotMovements.length) {
    state.busy = true;
    updateUI(state);
    await ui.animateRobotMovement(state, robotMovements);
    state.busy = false;
  }
  if (checkGameOver(state)) return finishCampaign();
  updateUI(state);
  playSound("turn");
  autoSave();
}

function finishCampaign() {
  if (!state || !state.ended || resultShown) return;
  resultShown = true;
  recordCampaignResult(state);
  const score = scoreCampaign(state);
  let best = 0;
  let saveError = "";
  try {
    best = setBestScore(score);
    saveGame(state);
    ui.setSaveStatus(`Campaign saved · Turn ${state.turn}`);
    ui.updateSaveAvailability(true);
  } catch (error) {
    ui.setSaveStatus("Campaign ended · Save unavailable");
    saveError = error.message;
  }
  playSound(state.winner === "player" ? "victory" : "defeat");
  ui.showResult(state, best, saveError);
}

function autoSave() {
  if (!state) return;
  try {
    const savedAt = saveGame(state);
    ui.setSaveStatus(`Autosaved · ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
    ui.updateSaveAvailability(true);
  } catch (error) {
    ui.setSaveStatus("Autosave failed");
    ui.showMessage(`The campaign could not be autosaved: ${error.message}`);
  }
}

function saveManually() {
  if (!state) return ui.showMessage("Start a campaign before saving.");
  try {
    addLog(state, "Campaign saved.");
    const savedAt = saveGame(state);
    ui.setSaveStatus(`Saved · ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
    ui.updateSaveAvailability(true);
    updateUI(state);
    playSound("button");
  } catch (error) {
    ui.showMessage(`Could not save this campaign: ${error.message}`);
  }
}

async function loadManually() {
  if (!hasSavedGame()) return ui.showMessage("No saved campaign was found.");
  if (state && !state.ended && !(await ui.confirm("Load the saved campaign? Unsaved progress will be replaced."))) return;
  try {
    state = loadGame();
    resultShown = false;
    ui.showGame();
    ui.setSelection(null);
    updateUI(state);
    ui.setSaveStatus(`Loaded · Turn ${state.turn}`);
    if (state.ended) finishCampaign();
    else playSound("button");
  } catch (error) {
    ui.showMessage(error.message);
  }
}

async function deleteSave() {
  if (!hasSavedGame()) return ui.showMessage("No saved campaign was found.");
  if (!(await ui.confirm("Permanently delete the saved campaign?"))) return;
  deleteSavedGame();
  ui.setSaveStatus("No saved game");
  ui.updateSaveAvailability(false);
  playSound("button");
}

async function toggleSound() {
  soundSettings.sound = !soundSettings.sound;
  persistSettings();
  ui.setSoundState(soundSettings.sound, soundSettings.volume);
  if (soundSettings.sound) playSound("button");
}

function setVolume(value) {
  soundSettings.volume = Math.max(0, Math.min(1, value));
  persistSettings();
}

function persistSettings() {
  try {
    saveSettings(soundSettings);
  } catch (error) {
    ui.showMessage(`Sound preferences could not be saved: ${error.message}`);
  }
}

function playSound(kind) {
  if (!soundSettings.sound || soundSettings.volume <= 0) return;
  const AudioContextType = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextType) return;
  audioContext = audioContext || new AudioContextType();
  if (audioContext.state === "suspended") audioContext.resume();
  const now = audioContext.currentTime;
  const tones = {
    button: [520, 0.045, "sine"], build: [320, 0.13, "triangle"], launch: [150, 0.3, "sawtooth"],
    explosion: [78, 0.26, "triangle"], intercept: [830, 0.16, "square"], radar: [610, 0.18, "sine"],
    robot: [240, 0.2, "square"], research: [760, 0.24, "sine"], turn: [440, 0.09, "sine"],
    victory: [700, 0.42, "triangle"], defeat: [120, 0.42, "sawtooth"]
  };
  const [frequency, duration, waveform] = tones[kind] || tones.button;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (kind === "launch" || kind === "explosion" || kind === "defeat") oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, frequency * 0.42), now + duration);
  gain.gain.setValueAtTime(Math.max(0.0001, soundSettings.volume * 0.12), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(now);
  oscillator.stop(now + duration);
}
