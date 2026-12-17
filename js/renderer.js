import { CONFIG } from "./config.js";

export function renderGame(ctx, state) {
  const { WIDTH, HEIGHT, COLORS } = CONFIG;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Cyclotron grid
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x < WIDTH; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y < HEIGHT; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  // Exit Gate
  const allDone = state.drums.every((d) => d.done);
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.exit.x, state.exit.y, state.exit.r, 0, Math.PI * 2);
  ctx.fillStyle = allDone ? "rgba(56, 229, 77, 0.25)" : "rgba(0, 210, 255, 0.12)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = allDone ? COLORS.drumDone : "#1e4659";
  ctx.stroke();
  ctx.fillStyle = allDone ? COLORS.drumDone : "#84b0c2";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(allDone ? "EXIT" : "LOCKED", state.exit.x, state.exit.y + 4);
  ctx.restore();

  // Decaying particle trails
  for (const t of state.trails) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 77, 109, 0.28)";
    ctx.strokeStyle = COLORS.trail;
    ctx.lineWidth = 2;
    ctx.fillRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
    ctx.strokeRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
    ctx.restore();
  }

  // Half-life centrifuge density drums
  for (const d of state.drums) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.beginPath();
    ctx.arc(0, 0, d.r, 0, Math.PI * 2);
    ctx.fillStyle = d.done ? "rgba(56, 229, 77, 0.25)" : "rgba(0, 210, 255, 0.2)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = d.done ? COLORS.drumDone : COLORS.drum;
    ctx.stroke();

    // Rotor cross
    ctx.beginPath();
    ctx.moveTo(-d.r + 4, 0);
    ctx.lineTo(d.r - 4, 0);
    ctx.moveTo(0, -d.r + 4);
    ctx.lineTo(0, d.r - 4);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(d.done ? "OK" : `${d.spins}/${d.spinsNeeded}`, d.x, d.y - 30);
  }

  // Player
  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  ctx.rotate(state.player.angle);
  ctx.beginPath();
  ctx.arc(0, 0, state.player.r, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  ctx.restore();
}
