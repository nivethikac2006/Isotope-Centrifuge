import { CONFIG } from "./config.js";
import { LEVELS } from "./levels.js";

export function createGameState() {
  return {
    screen: "start",
    levelIndex: 0,
    score: 0,
    pressure: 0,
    player: {
      x: 70,
      y: CONFIG.HEIGHT / 2,
      r: CONFIG.PLAYER_RADIUS,
      angle: 0,
    },
    drums: [],
    trails: [],
    exit: { x: 890, y: 290, r: 26 },
  };
}

export function loadLevel(state, index) {
  const lvl = LEVELS[index];
  state.levelIndex = index;
  state.pressure = 0;
  state.player.x = 70;
  state.player.y = CONFIG.HEIGHT / 2;
  state.player.angle = 0;
  state.exit = { ...lvl.exit };

  state.drums = lvl.drums.map((d, i) => ({
    id: i,
    x: d.x,
    y: d.y,
    r: 24,
    spins: 0,
    spinsNeeded: d.spinsNeeded,
    angle: 0,
    done: false,
  }));

  state.trails = [];
  for (let i = 0; i < lvl.trailCount; i++) {
    const laneX = 180 + ((i + 0.5) * (CONFIG.WIDTH - 280)) / lvl.trailCount;
    const dir = i % 2 === 0 ? 1 : -1;
    state.trails.push({
      x: laneX,
      y: dir > 0 ? 90 + ((i * 40) % 200) : CONFIG.HEIGHT - 90 - ((i * 40) % 200),
      w: 30,
      h: 64,
      vy: dir * lvl.trailSpeed,
    });
  }
}
