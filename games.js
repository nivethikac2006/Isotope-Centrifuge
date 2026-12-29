/* ==========================================================================
   G1646: ISOTOPE CENTRIFUGE
   Core 2D HTML5 Canvas Game Foundation
   ========================================================================== */

(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const CENTER_X = LOGICAL_WIDTH / 2;
  const CENTER_Y = LOGICAL_HEIGHT / 2;

  /* ========================================================================
     1. STATE MANAGEMENT
     ======================================================================== */
  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED"
  });

  const state = {
    current: GAME_STATES.MENU,
    elapsedTime: 0,
    score: 0,
    stability: 100,
    cyclotronAngle: 0,
    pulsePhase: 0,
    spawnTimer: 0,
    player: {
      angle: 0,
      orbitRadius: 215,
      arcWidth: 0.42, // radians
      angularSpeed: 3.4,
      x: CENTER_X + 215,
      y: CENTER_Y,
      radius: 16
    },
    isotopes: [],
    sparks: []
  };

  function setState(nextState) {
    state.current = nextState;
  }

  function resetSimulation() {
    state.score = 0;
    state.stability = 100;
    state.spawnTimer = 0;
    state.isotopes = [];
    state.sparks = [];
    state.player.angle = 0;
    updatePlayerPosition();
  }

  /* ========================================================================
     2. INPUT HANDLING
     ======================================================================== */
  const input = {
    keys: new Set(),
    pointer: {
      active: false,
      x: CENTER_X,
      y: CENTER_Y
    }
  };

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / rect.width;
    const scaleY = LOGICAL_HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    input.keys.add(key);

    if (key === "enter" || key === " ") {
      if (state.current === GAME_STATES.MENU) {
        resetSimulation();
        setState(GAME_STATES.PLAYING);
      }
    } else if (key === "p" || key === "escape") {
      if (state.current === GAME_STATES.PLAYING) {
        setState(GAME_STATES.PAUSED);
      } else if (state.current === GAME_STATES.PAUSED) {
        setState(GAME_STATES.PLAYING);
      }
    } else if (key === "r" && state.current !== GAME_STATES.MENU) {
      resetSimulation();
      setState(GAME_STATES.PLAYING);
    }
  });

  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.key.toLowerCase());
  });

  canvas.addEventListener("mousemove", (event) => {
    const coords = toLogicalCoords(event.clientX, event.clientY);
    input.pointer.x = coords.x;
    input.pointer.y = coords.y;
    input.pointer.active = true;
  });

  canvas.addEventListener("mousedown", () => {
    if (state.current === GAME_STATES.MENU) {
      resetSimulation();
      setState(GAME_STATES.PLAYING);
    }
  });

  /* ========================================================================
     3. COLLISION DETECTION
     ======================================================================== */
  function circlesCollide(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const radiusSum = a.radius + b.radius;
    return dx * dx + dy * dy <= radiusSum * radiusSum;
  }

  function handleCollisions() {
    for (let i = state.isotopes.length - 1; i >= 0; i--) {
      const iso = state.isotopes[i];

      if (circlesCollide(state.player, iso)) {
        if (iso.type === "stable") {
          state.score += 100;
          state.stability = Math.min(100, state.stability + 2);
          spawnSparks(iso.x, iso.y, "#00e5ff", 10);
        } else {
          state.stability = Math.max(0, state.stability - 12);
          spawnSparks(iso.x, iso.y, "#ff4d6d", 14);
        }
        state.isotopes.splice(i, 1);
      }
    }
  }

  /* ========================================================================
     4. GAME LOGIC
     ======================================================================== */
  function updatePlayerPosition() {
    state.player.x = CENTER_X + Math.cos(state.player.angle) * state.player.orbitRadius;
    state.player.y = CENTER_Y + Math.sin(state.player.angle) * state.player.orbitRadius;
  }

  function spawnIsotope() {
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 90;
    const isVolatile = Math.random() < 0.28;

    state.isotopes.push({
      x: CENTER_X + Math.cos(angle) * 28,
      y: CENTER_Y + Math.sin(angle) * 28,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: isVolatile ? 10 : 8,
      type: isVolatile ? "volatile" : "stable",
      hue: isVolatile ? "#ff4d6d" : "#00e5ff"
    });
  }

  function spawnSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 140;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color
      });
    }
  }

  function updateGame(dt) {
    state.elapsedTime += dt;
    state.cyclotronAngle += dt * 0.45;
    state.pulsePhase += dt * 2.5;

    if (state.current !== GAME_STATES.PLAYING) {
      return;
    }

    // Keyboard rotation
    if (input.keys.has("a") || input.keys.has("arrowleft")) {
      state.player.angle -= state.player.angularSpeed * dt;
      input.pointer.active = false;
    }
    if (input.keys.has("d") || input.keys.has("arrowright")) {
      state.player.angle += state.player.angularSpeed * dt;
      input.pointer.active = false;
    }

    // Pointer tracking
    if (input.pointer.active) {
      state.player.angle = Math.atan2(
        input.pointer.y - CENTER_Y,
        input.pointer.x - CENTER_X
      );
    }

    updatePlayerPosition();

    // Isotope spawning
    state.spawnTimer += dt;
    if (state.spawnTimer >= 0.75) {
      state.spawnTimer = 0;
      spawnIsotope();
    }

    // Update isotopes
    for (let i = state.isotopes.length - 1; i >= 0; i--) {
      const iso = state.isotopes[i];
      iso.x += iso.vx * dt;
      iso.y += iso.vy * dt;

      const distFromCenter = Math.hypot(iso.x - CENTER_X, iso.y - CENTER_Y);
      if (distFromCenter > 340) {
        state.isotopes.splice(i, 1);
      }
    }

    // Update sparks
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) {
        state.sparks.splice(i, 1);
      }
    }

    handleCollisions();

    if (state.stability <= 0) {
      resetSimulation();
      setState(GAME_STATES.MENU);
    }
  }

  /* ========================================================================
     5. RENDERING
     ======================================================================== */
  function renderLabBackground() {
    const bgGrad = ctx.createRadialGradient(
      CENTER_X,
      CENTER_Y,
      40,
      CENTER_X,
      CENTER_Y,
      680
    );
    bgGrad.addColorStop(0, "#0b1e3d");
    bgGrad.addColorStop(0.55, "#061024");
    bgGrad.addColorStop(1, "#030712");

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle scientific grid
    ctx.save();
    ctx.strokeStyle = "rgba(0, 229, 255, 0.06)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x <= LOGICAL_WIDTH; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= LOGICAL_HEIGHT; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderCyclotronDecorations() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    // Outer containment rings
    const rings = [310, 265, 215, 145, 78];
    rings.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx % 2 === 0 ? "rgba(0, 229, 255, 0.24)" : "rgba(56, 139, 255, 0.2)";
      ctx.lineWidth = idx === 0 ? 2.5 : 1.25;
      ctx.stroke();
    });

    // Rotating cyclotron Dee-electrodes & magnetic coils
    ctx.save();
    ctx.rotate(state.cyclotronAngle);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);
      ctx.strokeStyle = "rgba(0, 229, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(90, 0);
      ctx.lineTo(140, 0);
      ctx.stroke();

      ctx.fillStyle = "rgba(0, 229, 255, 0.65)";
      ctx.beginPath();
      ctx.arc(265, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Pulsing core
    const pulse = 0.65 + 0.35 * Math.sin(state.pulsePhase);
    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 48);
    coreGrad.addColorStop(0, `rgba(180, 250, 255, ${0.9 * pulse})`);
    coreGrad.addColorStop(0.45, `rgba(0, 229, 255, ${0.55 * pulse})`);
    coreGrad.addColorStop(1, "rgba(0, 102, 255, 0)");

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderEntities() {
    // Isotopes
    for (const iso of state.isotopes) {
      ctx.save();
      ctx.shadowColor = iso.hue;
      ctx.shadowBlur = 14;
      ctx.fillStyle = iso.hue;
      ctx.beginPath();
      ctx.arc(iso.x, iso.y, iso.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player magnetic collector
    ctx.save();
    ctx.shadowColor = "#00e5ff";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "#80f3ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      CENTER_X,
      CENTER_Y,
      state.player.orbitRadius,
      state.player.angle - state.player.arcWidth / 2,
      state.player.angle + state.player.arcWidth / 2
    );
    ctx.stroke();

    ctx.fillStyle = "#00e5ff";
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y, state.player.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sparks
    for (const s of state.sparks) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function renderHUD() {
    ctx.save();
    ctx.fillStyle = "rgba(6, 16, 36, 0.72)";
    ctx.strokeStyle = "rgba(0, 229, 255, 0.35)";
    ctx.lineWidth = 1;

    // Top-left telemetry panel
    ctx.fillRect(24, 20, 270, 74);
    ctx.strokeRect(24, 20, 270, 74);

    ctx.fillStyle = "#00e5ff";
    ctx.font = "bold 14px Consolas, monospace";
    ctx.fillText("G1646 // ISOTOPE CENTRIFUGE", 38, 44);

    ctx.fillStyle = "#dff6ff";
    ctx.font = "13px Consolas, monospace";
    ctx.fillText(`YIELD SCORE : ${state.score}`, 38, 66);
    ctx.fillText(`CORE STAB.  : ${state.stability}%`, 38, 84);

    // Top-right controls hint
    ctx.fillStyle = "rgba(180, 235, 255, 0.7)";
    ctx.font = "12px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText("MOUSE / A-D: ORBIT   |   P: PAUSE   |   R: RESET", LOGICAL_WIDTH - 28, 42);
    ctx.restore();
  }

  function renderOverlay() {
    if (state.current === GAME_STATES.PLAYING) {
      return;
    }

    ctx.save();
    ctx.fillStyle = "rgba(3, 8, 20, 0.65)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = "center";
    ctx.shadowColor = "#00e5ff";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#e6fbff";
    ctx.font = "bold 42px Consolas, monospace";

    if (state.current === GAME_STATES.MENU) {
      ctx.fillText("G1646: ISOTOPE CENTRIFUGE", CENTER_X, CENTER_Y - 30);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#00e5ff";
      ctx.font = "18px Consolas, monospace";
      ctx.fillText("CLICK OR PRESS ENTER TO INITIALIZE CYCLOTRON", CENTER_X, CENTER_Y + 24);
    } else if (state.current === GAME_STATES.PAUSED) {
      ctx.fillText("CONTAINMENT PAUSED", CENTER_X, CENTER_Y - 12);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#00e5ff";
      ctx.font = "16px Consolas, monospace";
      ctx.fillText("PRESS P OR ESC TO RESUME", CENTER_X, CENTER_Y + 26);
    }

    ctx.restore();
  }

  function render() {
    renderLabBackground();
    renderCyclotronDecorations();
    renderEntities();
    renderHUD();
    renderOverlay();
  }

  /* ========================================================================
     6. GAME LOOP (requestAnimationFrame)
     ======================================================================== */
  let lastTimestamp = 0;

  function gameLoop(timestamp) {
    if (!lastTimestamp) {
      lastTimestamp = timestamp;
    }

    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    updateGame(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  updatePlayerPosition();
  requestAnimationFrame(gameLoop);
})();
