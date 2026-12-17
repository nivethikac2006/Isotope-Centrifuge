import { CONFIG } from "./config.js";
import { LEVELS } from "./levels.js";
import { createGameState, loadLevel } from "./state.js";
import { createInput } from "./input.js";
import { circleRectCollide, circleCollide } from "./physics.js";
import { renderGame } from "./renderer.js";
import { sfx } from "./audio.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const hudLevel = document.getElementById("hud-level");
const hudDrums = document.getElementById("hud-drums");
const hudPressure = document.getElementById("hud-pressure");
const hudScore = document.getElementById("hud-score");
const levelHint = document.getElementById("level-hint");

const overlays = {
  start: document.getElementById("overlay-start"),
  win: document.getElementById("overlay-win"),
  lose: document.getElementById("overlay-lose"),
  victory: document.getElementById("overlay-victory"),
};

const state = createGameState();

function showOverlay(name) {
  Object.values(overlays).forEach((el) => el.classList.remove("active"));
  if (name && overlays[name]) overlays[name].classList.add("active");
}

function startLevel(index) {
  sfx.init();
  loadLevel(state, index);
  state.screen = "playing";
  showOverlay(null);
  levelHint.textContent = LEVELS[index].hint;
}

function handleAction() {
  if (state.screen !== "playing") return;

  for (const d of state.drums) {
    if (!d.done && circleCollide(state.player.x, state.player.y, state.player.r + 24, d.x, d.y, d.r)) {
      d.spins += 1;
      d.angle += Math.PI / 3;
      sfx.spin();
      if (d.spins >= d.spinsNeeded) {
        d.done = true;
        state.pressure = Math.max(0, state.pressure - 20);
        state.score += 150;
        sfx.done();
      }
      return;
    }
  }
}

function handleRestart() {
  if (state.screen === "playing" || state.screen === "lose") {
    startLevel(state.levelIndex);
  }
}

const input = createInput(canvas, handleAction, handleRestart);

document.getElementById("btn-start").addEventListener("click", () => startLevel(0));
document.getElementById("btn-restart").addEventListener("click", () => startLevel(state.levelIndex));
document.getElementById("btn-retry").addEventListener("click", () => startLevel(state.levelIndex));
document.getElementById("btn-next").addEventListener("click", () => {
  if (state.levelIndex + 1 < LEVELS.length) {
    startLevel(state.levelIndex + 1);
  }
});
document.getElementById("btn-play-again").addEventListener("click", () => {
  state.score = 0;
  startLevel(0);
});
document.getElementById("btn-help").addEventListener("click", () => {
  state.screen = "start";
  showOverlay("start");
});

function update(dt) {
  if (state.screen !== "playing") return;

  const lvl = LEVELS[state.levelIndex];

  // Player movement
  let dx = 0;
  let dy = 0;
  if (input.keys.has("w") || input.keys.has("arrowup")) dy -= 1;
  if (input.keys.has("s") || input.keys.has("arrowdown")) dy += 1;
  if (input.keys.has("a") || input.keys.has("arrowleft")) dx -= 1;
  if (input.keys.has("d") || input.keys.has("arrowright")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    state.player.x = Math.max(state.player.r, Math.min(CONFIG.WIDTH - state.player.r, state.player.x + dx * CONFIG.PLAYER_SPEED * dt));
    state.player.y = Math.max(state.player.r, Math.min(CONFIG.HEIGHT - state.player.r, state.player.y + dy * CONFIG.PLAYER_SPEED * dt));
    state.player.angle = Math.atan2(dy, dx);
  }

  // Central pressure gauge
  state.pressure += lvl.pressureRate * dt;
  if (state.pressure >= 100) {
    state.pressure = 100;
    triggerLose("The central pressure gauge exceeded its critical redline!");
    return;
  }

  // Decaying particle trails
  for (const t of state.trails) {
    t.y += t.vy * dt;
    if (t.y - t.h / 2 < 20 || t.y + t.h / 2 > CONFIG.HEIGHT - 20) {
      t.vy *= -1;
    }
    if (circleRectCollide(state.player.x, state.player.y, state.player.r, t.x, t.y, t.w, t.h)) {
      triggerLose("You hit a decaying particle trail!");
      return;
    }
  }

  // Check exit
  const allDone = state.drums.every((d) => d.done);
  if (allDone && circleCollide(state.player.x, state.player.y, state.player.r, state.exit.x, state.exit.y, state.exit.r)) {
    state.score += 300;
    sfx.win();
    if (state.levelIndex + 1 >= LEVELS.length) {
      state.screen = "victory";
      document.getElementById("final-score").textContent = state.score;
      showOverlay("victory");
    } else {
      state.screen = "win";
      document.getElementById("win-title").textContent = `${lvl.name} Complete!`;
      showOverlay("win");
    }
  }

  // HUD
  hudLevel.textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
  hudDrums.textContent = `${state.drums.filter((d) => d.done).length} / ${state.drums.length}`;
  hudPressure.textContent = `${Math.floor(state.pressure)}%`;
  hudScore.textContent = state.score;
}

function triggerLose(reason) {
  sfx.hit();
  state.screen = "lose";
  document.getElementById("lose-reason").textContent = reason;
  showOverlay("lose");
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  renderGame(ctx, state);
  requestAnimationFrame(loop);
}

loadLevel(state, 0);
requestAnimationFrame(loop);
