/* ==========================================================================
   G1646: ISOTOPE CENTRIFUGE
   Core 2D HTML5 Canvas Game Foundation + Futuristic Main Menu & Screens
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
     AUDIO ENGINE (Web Audio API — Synthesized Sci-Fi SFX)
     ======================================================================== */
  const sound = {
    enabled: true,
    ctx: null,

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    },

    playTone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null) {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },

    hover() {
      this.playTone(540, 0.05, "sine", 0.03, 680);
    },
    click() {
      this.playTone(420, 0.09, "triangle", 0.08, 840);
    },
    collect() {
      this.playTone(620, 0.12, "sine", 0.08, 1040);
    },
    bell() {
      this.playTone(880, 0.22, "sine", 0.07, 1320);
      this.playTone(1318.5, 0.18, "triangle", 0.05, 1760);
    },
    chord() {
      // Rich harmonic chord for challenging Level 2+
      [261.63, 311.13, 392.0, 493.88].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.28, "triangle", 0.045), idx * 25);
      });
    },
    hazard() {
      this.playTone(190, 0.2, "sawtooth", 0.09, 75);
    },
    levelComplete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.22, "triangle", 0.07), idx * 70);
      });
    },
    gameOver() {
      [260, 210, 150].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.24, "sawtooth", 0.07, f * 0.75), idx * 90);
      });
    }
  };

  /* ========================================================================
     1. STATE MANAGEMENT
     ======================================================================== */
  const SCREENS = Object.freeze({
    MAIN_MENU: "MAIN_MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    INSTRUCTIONS: "INSTRUCTIONS",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER"
  });

  const LEVELS = [
    { id: 1, name: "TUTORIAL: TRAINING LAB", isTutorial: true, targetOres: 5, speedMul: 0.75, spawnRate: 1.05, volatileChance: 0, gateCount: 0, extraTokens: false, windEnabled: false, counterweightEnabled: false, color: "#22c55e" },
    { id: 2, name: "SECTOR I: HARMONIC GAUNTLET", isTutorial: false, targetOres: 10, speedMul: 1.25, spawnRate: 0.62, pressureRateMul: 1.35, volatileChance: 0.38, gateCount: 3, extraTokens: true, windEnabled: true, counterweightEnabled: true, color: "#00e5ff" },
    { id: 3, name: "SECTOR II: BETA FLUX", isTutorial: false, targetOres: 12, speedMul: 1.25, spawnRate: 0.62, volatileChance: 0.34, gateCount: 4, extraTokens: true, windEnabled: true, counterweightEnabled: true, color: "#a855f7" },
    { id: 4, name: "SECTOR III: SINGULARITY", isTutorial: false, targetOres: 20, speedMul: 1.65, spawnRate: 0.38, pressureRateMul: 1.4, volatileChance: 0.44, gateCount: 4, extraTokens: true, windEnabled: true, counterweightEnabled: true, color: "#ff8c00" }
  ];

  const state = {
    current: SCREENS.MAIN_MENU,
    elapsedTime: 0,
    score: 0,
    stability: 100,
    pressure: 20,             // 0% - 100% central pressure gauge
    collectedCounts: {
      light: 0,
      medium: 0,
      heavy: 0
    },
    currentLevel: 1,
    cyclotronAngle: 0,
    secondaryAngle: 0,
    pulsePhase: 0,
    spawnTimer: 0,
    halfLife: 14,             // seconds for energy intensity to halve
    decayTimer: 0,            // synchronized with gameplay dt
    decayIntensity: 1.0,      // 0.5^(decayTimer / halfLife)
    centrifugeRig: {
      x: CENTER_X,
      y: CENTER_Y,
      containmentRadius: 275,
      outerCollectorRadius: 318,
      drumOrbitRadius: 175,
      drumCount: 4,
      drumRadius: 28,
      drums: [],
      collectorRings: [
        { id: "light-ring", acceptedCategory: "light", label: "LIGHT", radius: 296, color: "#00e5ff", glowTimer: 0, warningTimer: 0 },
        { id: "medium-ring", acceptedCategory: "medium", label: "MEDIUM", radius: 314, color: "#a855f7", glowTimer: 0, warningTimer: 0 },
        { id: "heavy-ring", acceptedCategory: "heavy", label: "HEAVY", radius: 332, color: "#ff8c00", glowTimer: 0, warningTimer: 0 }
      ],
      angle: 0,
      rotationSpeed: 0,         // current angular velocity (rad/s, signed)
      speedSetting: 1.0,        // adjustable speed multiplier (0.4 - 1.5)
      maxRotationSpeed: 3.2,    // configured speed limit (rad/s)
      acceleration: 6.5,        // angular acceleration (rad/s^2)
      damping: 3.0,             // smooth deceleration when no input
      rotationDirection: 1,     // 1 = clockwise, -1 = counterclockwise
      alignmentQuality: 1.0,    // 0 (poor) to 1 (good)
      operatingState: "ACTIVE"  // "ACTIVE" | "CRITICAL"
    },
    transition: {
      active: false,
      alpha: 0,
      phase: "idle", // "out" | "in" | "idle"
      targetScreen: null,
      onComplete: null
    },
    player: {
      angle: 0,
      orbitRadius: 215,
      arcWidth: 0.42,
      angularSpeed: 3.4,
      x: CENTER_X + 215,
      y: CENTER_Y,
      radius: 16,
      trailHitCooldown: 0
    },
    isotopes: [],
    sparks: [],
    tokens: [],
    gates: [],
    hazards: {
      wind: { active: false, vx: 0, vy: 0, timer: 0 },
      counterweight: { active: false, angle: 0, torque: 0 }
    },
    bgParticles: []
  };

  function initBgParticles() {
    const colors = ["#00e5ff", "#a855f7", "#ff8c00", "#38bdf8"];
    state.bgParticles = Array.from({ length: 55 }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      vx: (Math.random() - 0.5) * 26,
      vy: (Math.random() - 0.5) * 26,
      radius: 1.2 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.55,
      color: colors[Math.floor(Math.random() * colors.length)],
      phase: Math.random() * Math.PI * 2
    }));
  }

  function transitionTo(targetScreen, onComplete = null) {
    if (state.transition.active) return;
    state.transition.active = true;
    state.transition.phase = "out";
    state.transition.alpha = 0;
    state.transition.targetScreen = targetScreen;
    state.transition.onComplete = onComplete;
  }

  function startLevel(levelNumber) {
    state.currentLevel = levelNumber;
    resetSimulation();
    transitionTo(SCREENS.PLAYING);
  }

  let nextOreId = 1;

  function createOreParticle(spec, maxRadius) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * maxRadius;
    return {
      id: `ore-${nextOreId++}`,
      category: spec.category,
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      density: spec.density,
      color: spec.color,
      radius: spec.radius,
      behavior: spec.behavior,
      collected: false
    };
  }

  function initCentrifugeDrums() {
    const rig = state.centrifugeRig;
    nextOreId = 1;

    const oreCategories = {
      light: { category: "light", density: 0.35, color: "#00e5ff", radius: 2.6, behavior: "inner_buoyant" },
      medium: { category: "medium", density: 0.68, color: "#a855f7", radius: 3.2, behavior: "orbital_drift" },
      heavy: { category: "heavy", density: 1.0, color: "#ff8c00", radius: 3.8, behavior: "outer_centrifugal" }
    };
    const categoryKeys = ["light", "medium", "heavy"];
    const maxR = rig.drumRadius - 6;

    rig.drums = Array.from({ length: rig.drumCount }, (_, drumIndex) => {
      // Controlled random generation: guarantee 3 of each category + 3 weighted random ores
      const ores = [
        createOreParticle(oreCategories.light, maxR),
        createOreParticle(oreCategories.light, maxR),
        createOreParticle(oreCategories.light, maxR),
        createOreParticle(oreCategories.medium, maxR),
        createOreParticle(oreCategories.medium, maxR),
        createOreParticle(oreCategories.medium, maxR),
        createOreParticle(oreCategories.heavy, maxR),
        createOreParticle(oreCategories.heavy, maxR),
        createOreParticle(oreCategories.heavy, maxR)
      ];

      for (let i = 0; i < 3; i++) {
        const pick = oreCategories[categoryKeys[Math.floor(Math.random() * categoryKeys.length)]];
        ores.push(createOreParticle(pick, maxR));
      }

      return { index: drumIndex, ores };
    });
  }

  function resetSimulation() {
    state.score = 0;
    state.stability = 100;
    state.pressure = 20;
    state.collectedCounts = { light: 0, medium: 0, heavy: 0 };
    state.spawnTimer = 0;
    state.decayTimer = 0;
    state.decayIntensity = 1.0;
    state.isotopes = [];
    state.sparks = [];
    state.tokens = [];

    const lvl = LEVELS[state.currentLevel - 1] || LEVELS[0];
    state.gates = Array.from({ length: lvl.gateCount || 0 }, (_, idx) => ({
      angle: (idx * Math.PI * 2) / lvl.gateCount,
      radius: 245,
      arcSpan: 0.36
    }));

    state.hazards.wind = { active: !!lvl.windEnabled, vx: 18, vy: -8, timer: 0 };
    state.hazards.counterweight = { active: !!lvl.counterweightEnabled, angle: 0, torque: 0.45 };
    state.player.angle = 0;
    state.centrifugeRig.angle = 0;
    state.centrifugeRig.rotationDirection = 1;
    state.centrifugeRig.rotationSpeed = 0;
    state.centrifugeRig.speedSetting = 1.0;
    state.centrifugeRig.alignmentQuality = 1.0;
    state.centrifugeRig.maxRotationSpeed = 3.2 * ((LEVELS[state.currentLevel - 1] || LEVELS[0]).speedMul);
    state.centrifugeRig.operatingState = "ACTIVE";
    initCentrifugeDrums();
    updatePlayerPosition();
  }

  /* ========================================================================
     UI BUTTON DEFINITIONS & HOVER STATE
     ======================================================================== */
  function getMenuButtons() {
    const btnW = 320;
    const btnH = 54;
    const startX = CENTER_X - btnW / 2;
    return [
      {
        id: "play",
        label: "PLAY",
        sub: "INITIALIZE LEVEL 1",
        x: startX,
        y: 280,
        w: btnW,
        h: btnH,
        accent: "#00e5ff",
        action: () => startLevel(1)
      },
      {
        id: "levels",
        label: "LEVEL SELECTION",
        sub: "CHOOSE CONTAINMENT SECTOR",
        x: startX,
        y: 352,
        w: btnW,
        h: btnH,
        accent: "#a855f7",
        action: () => transitionTo(SCREENS.LEVEL_SELECT)
      },
      {
        id: "instructions",
        label: "INSTRUCTIONS",
        sub: "LAB PROTOCOLS & CONTROLS",
        x: startX,
        y: 424,
        w: btnW,
        h: btnH,
        accent: "#ff8c00",
        action: () => transitionTo(SCREENS.INSTRUCTIONS)
      },
      {
        id: "sound",
        label: `SOUND: ${sound.enabled ? "ON" : "OFF"}`,
        sub: "AUDIO TELEMETRY",
        x: startX,
        y: 496,
        w: btnW,
        h: btnH,
        accent: sound.enabled ? "#00e5ff" : "#64748b",
        action: () => {
          sound.enabled = !sound.enabled;
          if (sound.enabled) sound.click();
        }
      }
    ];
  }

  function getLevelSelectButtons() {
    const cards = LEVELS.map((lvl, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      return {
        id: `level-${lvl.id}`,
        label: `LEVEL ${lvl.id}`,
        sub: lvl.name,
        x: CENTER_X - 310 + col * 320,
        y: 250 + row * 125,
        w: 300,
        h: 100,
        accent: lvl.color,
        action: () => startLevel(lvl.id)
      };
    });

    cards.push({
      id: "back",
      label: "BACK TO MENU",
      sub: "",
      x: CENTER_X - 140,
      y: 540,
      w: 280,
      h: 50,
      accent: "#00e5ff",
      action: () => transitionTo(SCREENS.MAIN_MENU)
    });
    return cards;
  }

  function getInstructionButtons() {
    return [
      {
        id: "back",
        label: "BACK TO MENU",
        sub: "",
        x: CENTER_X - 140,
        y: 575,
        w: 280,
        h: 50,
        accent: "#00e5ff",
        action: () => transitionTo(SCREENS.MAIN_MENU)
      }
    ];
  }

  function getPauseButtons() {
    return [
      {
        id: "resume",
        label: "RESUME",
        sub: "CONTINUE CONTAINMENT",
        x: CENTER_X - 150,
        y: 310,
        w: 300,
        h: 54,
        accent: "#00e5ff",
        action: () => transitionTo(SCREENS.PLAYING)
      },
      {
        id: "restart",
        label: "RESTART LEVEL",
        sub: "RESET SECTOR",
        x: CENTER_X - 150,
        y: 380,
        w: 300,
        h: 54,
        accent: "#a855f7",
        action: () => startLevel(state.currentLevel)
      },
      {
        id: "menu",
        label: "MAIN MENU",
        sub: "ABORT TO LAB HUB",
        x: CENTER_X - 150,
        y: 450,
        w: 300,
        h: 54,
        accent: "#ff8c00",
        action: () => transitionTo(SCREENS.MAIN_MENU, () => resetSimulation())
      }
    ];
  }

  function getLevelCompleteButtons() {
    const hasNext = state.currentLevel < LEVELS.length;
    const buttons = [];
    if (hasNext) {
      buttons.push({
        id: "next-level",
        label: "CONTINUE",
        sub: `ADVANCE TO LEVEL ${state.currentLevel + 1}`,
        x: CENTER_X - 150,
        y: 320,
        w: 300,
        h: 54,
        accent: "#00e5ff",
        action: () => startLevel(state.currentLevel + 1)
      });
    }
    buttons.push({
      id: "replay",
      label: "RESTART",
      sub: "REPLAY SECTOR",
      x: CENTER_X - 150,
      y: hasNext ? 390 : 320,
      w: 300,
      h: 54,
      accent: "#a855f7",
      action: () => startLevel(state.currentLevel)
    });
    buttons.push({
      id: "menu",
      label: "MAIN MENU",
      sub: "RETURN TO LAB HUB",
      x: CENTER_X - 150,
      y: hasNext ? 460 : 390,
      w: 300,
      h: 54,
      accent: "#ff8c00",
      action: () => transitionTo(SCREENS.MAIN_MENU, () => resetSimulation())
    });
    return buttons;
  }

  function getGameOverButtons() {
    return [
      {
        id: "retry",
        label: "RETRY LEVEL",
        sub: "REINITIALIZE SECTOR",
        x: CENTER_X - 150,
        y: 330,
        w: 300,
        h: 54,
        accent: "#00e5ff",
        action: () => startLevel(state.currentLevel)
      },
      {
        id: "menu",
        label: "MAIN MENU",
        sub: "RETURN TO LAB HUB",
        x: CENTER_X - 150,
        y: 400,
        w: 300,
        h: 54,
        accent: "#ff8c00",
        action: () => transitionTo(SCREENS.MAIN_MENU, () => resetSimulation())
      }
    ];
  }

  function getActiveButtons() {
    if (state.current === SCREENS.MAIN_MENU) return getMenuButtons();
    if (state.current === SCREENS.LEVEL_SELECT) return getLevelSelectButtons();
    if (state.current === SCREENS.INSTRUCTIONS) return getInstructionButtons();
    if (state.current === SCREENS.PAUSED) return getPauseButtons();
    if (state.current === SCREENS.LEVEL_COMPLETE) return getLevelCompleteButtons();
    if (state.current === SCREENS.GAME_OVER) return getGameOverButtons();
    return [];
  }

  const buttonHoverProgress = new Map();

  /* ========================================================================
     2. INPUT HANDLING
     ======================================================================== */
  const input = {
    keys: new Set(),
    pointer: {
      active: false,
      dragging: false,
      lastAngle: 0,
      x: CENTER_X,
      y: CENTER_Y
    },
    hoveredButtonId: null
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

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    input.keys.add(key);

    if (key === "enter" && state.current === SCREENS.MAIN_MENU) {
      sound.click();
      startLevel(1);
    } else if (key === "p" || key === "escape") {
      if (state.current === SCREENS.PLAYING) {
        transitionTo(SCREENS.PAUSED);
      } else if (state.current === SCREENS.PAUSED) {
        transitionTo(SCREENS.PLAYING);
      } else if (state.current === SCREENS.LEVEL_SELECT || state.current === SCREENS.INSTRUCTIONS) {
        sound.click();
        transitionTo(SCREENS.MAIN_MENU);
      }
    } else if (key === " " && state.current === SCREENS.PLAYING) {
      state.centrifugeRig.rotationDirection *= -1;
      sound.click();
    } else if (key === "r" && (state.current === SCREENS.PLAYING || state.current === SCREENS.PAUSED || state.current === SCREENS.GAME_OVER)) {
      startLevel(state.currentLevel);
    } else if (key === "m" && (state.current === SCREENS.PAUSED || state.current === SCREENS.LEVEL_COMPLETE || state.current === SCREENS.GAME_OVER)) {
      transitionTo(SCREENS.MAIN_MENU, () => resetSimulation());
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

    if (input.pointer.dragging && state.current === SCREENS.PLAYING) {
      const currentAngle = Math.atan2(coords.y - CENTER_Y, coords.x - CENTER_X);
      let delta = currentAngle - input.pointer.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;

      const rig = state.centrifugeRig;
      rig.rotationSpeed = Math.max(
        -rig.maxRotationSpeed,
        Math.min(rig.maxRotationSpeed, rig.rotationSpeed + delta * 18)
      );
      if (Math.abs(rig.rotationSpeed) > 0.01) {
        rig.rotationDirection = rig.rotationSpeed >= 0 ? 1 : -1;
      }
      input.pointer.lastAngle = currentAngle;
    }

    const buttons = getActiveButtons();
    let foundId = null;
    for (const btn of buttons) {
      if (pointInRect(coords.x, coords.y, btn)) {
        foundId = btn.id;
        break;
      }
    }

    if (foundId && foundId !== input.hoveredButtonId) {
      sound.hover();
    }
    input.hoveredButtonId = foundId;
    canvas.style.cursor = foundId ? "pointer" : input.pointer.dragging ? "grabbing" : "crosshair";
  });

  canvas.addEventListener("mousedown", (event) => {
    const coords = toLogicalCoords(event.clientX, event.clientY);
    const buttons = getActiveButtons();
    for (const btn of buttons) {
      if (pointInRect(coords.x, coords.y, btn)) {
        sound.click();
        btn.action();
        return;
      }
    }

    if (state.current === SCREENS.PLAYING) {
      input.pointer.dragging = true;
      input.pointer.lastAngle = Math.atan2(coords.y - CENTER_Y, coords.x - CENTER_X);
      canvas.style.cursor = "grabbing";
    }
  });

  window.addEventListener("mouseup", () => {
    if (input.pointer.dragging) {
      input.pointer.dragging = false;
      canvas.style.cursor = input.hoveredButtonId ? "pointer" : "crosshair";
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
    const collectors = state.centrifugeRig.collectorRings;
    const lvl = LEVELS[state.currentLevel - 1] || LEVELS[0];

    for (let i = state.isotopes.length - 1; i >= 0; i--) {
      const iso = state.isotopes[i];

      // Moving decaying particle trail collision (blocks player & applies penalty, disabled in tutorial)
      if (!lvl.isTutorial && state.player.trailHitCooldown <= 0 && iso.trail && iso.trail.length > 0) {
        for (const pt of iso.trail) {
          const dx = state.player.x - pt.x;
          const dy = state.player.y - pt.y;
          const hitR = state.player.radius + iso.radius * 0.65;
          if (dx * dx + dy * dy <= hitR * hitR) {
            state.player.trailHitCooldown = 0.5;
            state.player.angle -= Math.sign(state.centrifugeRig.rotationDirection || 1) * 0.14;
            updatePlayerPosition();
            state.pressure = Math.min(100, state.pressure + 10);
            state.stability = Math.max(0, state.stability - 8);
            sound.hazard();
            spawnSparks(state.player.x, state.player.y, "#ff4d6d", 10);
            break;
          }
        }
      }

      // Player orbital collector interception
      if (circlesCollide(state.player, iso)) {
        if (iso.type === "stable") {
          state.score += 100;
          state.stability = Math.min(100, state.stability + 2);
          state.collectedCounts.light += 1;
          sound.collect();
          spawnSparks(iso.x, iso.y, "#00e5ff", 10);
        } else {
          state.stability = Math.max(0, state.stability - 15);
          state.pressure = Math.min(100, state.pressure + 14);
          sound.hazard();
          spawnSparks(iso.x, iso.y, "#ff8c00", 14);
        }
        state.isotopes.splice(i, 1);
        continue;
      }

      // Outer collector ring detection
      const dist = Math.hypot(iso.x - CENTER_X, iso.y - CENTER_Y);
      for (const ring of collectors) {
        if (Math.abs(dist - ring.radius) <= iso.radius + 4) {
          if (iso.category === ring.acceptedCategory) {
            state.collectedCounts[iso.category] += 1;
            state.score += 100;
            ring.glowTimer = 0.35;
            sound.collect();
            spawnSparks(iso.x, iso.y, ring.color, 12);
          } else {
            state.stability = Math.max(0, state.stability - 10);
            state.pressure = Math.min(100, state.pressure + 12);
            ring.warningTimer = 0.45;
            sound.hazard();
            spawnSparks(iso.x, iso.y, "#ff4d6d", 12);
          }
          state.isotopes.splice(i, 1);
          break;
        }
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
    const lvl = LEVELS[state.currentLevel - 1] || LEVELS[0];
    const angle = Math.random() * Math.PI * 2;
    const speed = (115 + Math.random() * 85) * lvl.speedMul;
    const roll = Math.random();

    let type = "stable";
    let category = "light";
    let hue = "#00e5ff";
    let radius = 8;

    if (roll < lvl.volatileChance) {
      type = "volatile";
      category = "heavy";
      hue = "#ff8c00";
      radius = 10;
    } else if (roll < lvl.volatileChance + 0.25) {
      type = "heavy";
      category = "medium";
      hue = "#a855f7";
      radius = 11;
    }

    state.isotopes.push({
      x: CENTER_X + Math.cos(angle) * 56,
      y: CENTER_Y + Math.sin(angle) * 56,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      type,
      category,
      hue,
      trail: []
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

  function updateTransition(dt) {
    const t = state.transition;
    if (!t.active) return;

    const speed = 3.2;
    if (t.phase === "out") {
      t.alpha = Math.min(1, t.alpha + dt * speed);
      if (t.alpha >= 1) {
        state.current = t.targetScreen;
        if (t.onComplete) t.onComplete();
        t.phase = "in";
      }
    } else if (t.phase === "in") {
      t.alpha = Math.max(0, t.alpha - dt * speed);
      if (t.alpha <= 0) {
        t.active = false;
        t.phase = "idle";
      }
    }
  }

  function updateBackgroundParticles(dt) {
    for (const p of state.bgParticles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.phase += dt * 2.2;

      if (p.x < 0) p.x = LOGICAL_WIDTH;
      if (p.x > LOGICAL_WIDTH) p.x = 0;
      if (p.y < 0) p.y = LOGICAL_HEIGHT;
      if (p.y > LOGICAL_HEIGHT) p.y = 0;
    }
  }

  function updateButtonAnimations(dt) {
    const buttons = getActiveButtons();
    for (const btn of buttons) {
      const current = buttonHoverProgress.get(btn.id) || 0;
      const target = input.hoveredButtonId === btn.id ? 1 : 0;
      const next = current + (target - current) * Math.min(1, dt * 12);
      buttonHoverProgress.set(btn.id, next);
    }
  }

  function updateDrumPhysics(dt) {
    const rig = state.centrifugeRig;
    const spinStrength = Math.abs(rig.rotationSpeed);
    const maxR = rig.drumRadius - 4;

    for (const drum of rig.drums) {
      const drumAngle = rig.angle + (drum.index * Math.PI * 2) / rig.drumCount;
      const drumWorldX = rig.x + Math.cos(drumAngle) * rig.drumOrbitRadius;
      const drumWorldY = rig.y + Math.sin(drumAngle) * rig.drumOrbitRadius;

      for (const ore of drum.ores) {
        if (ore.collected) continue;

        const dist = Math.hypot(ore.x, ore.y) || 0.001;
        const nx = ore.x / dist;
        const ny = ore.y / dist;

        // Centrifugal acceleration pushes heavier ores outward; lighter ores stay closer to center
        const centrifugal = spinStrength * spinStrength * ore.density * 26;
        const inwardRestoring = (1.15 - ore.density) * 18;
        const netRadialAccel = centrifugal - inwardRestoring;

        ore.ax = nx * netRadialAccel + (Math.random() - 0.5) * 6;
        ore.ay = ny * netRadialAccel + (Math.random() - 0.5) * 6;

        ore.vx = (ore.vx + ore.ax * dt) * 0.9;
        ore.vy = (ore.vy + ore.ay * dt) * 0.9;

        ore.x += ore.vx * dt;
        ore.y += ore.vy * dt;

        // Keep ore particles inside the drum boundary
        const newDist = Math.hypot(ore.x, ore.y);
        if (newDist > maxR) {
          const clampScale = maxR / newDist;
          ore.x *= clampScale;
          ore.y *= clampScale;
          ore.vx *= -0.35;
          ore.vy *= -0.35;
        }

        // Separation detection when rig is actively spinning
        if (spinStrength >= 1.1) {
          const normR = Math.min(1, newDist / maxR);
          const inTargetZone =
            (ore.category === "light" && normR <= 0.48) ||
            (ore.category === "medium" && normR > 0.42 && normR < 0.82) ||
            (ore.category === "heavy" && normR >= 0.78);

          if (inTargetZone && Math.random() < dt * 0.65) {
            ore.collected = true;
            state.collectedCounts[ore.category] += 1;
            state.score += 100;
            state.stability = Math.min(100, state.stability + 1);
            sound.collect();
            spawnSparks(drumWorldX + ore.x, drumWorldY + ore.y, ore.color, 8);
          }
        }
      }
    }
  }

  function updateGame(dt) {
    updateButtonAnimations(dt);
    updateTransition(dt);

    // Freeze all gameplay animations, centrifuge rotation, and particle movement when paused
    if (state.current === SCREENS.PAUSED) {
      return;
    }

    state.elapsedTime += dt;
    state.cyclotronAngle += dt * 0.45;
    state.secondaryAngle -= dt * 0.32;
    state.pulsePhase += dt * 2.5;

    // Update centrifuge rig rotation & operating state
    const rig = state.centrifugeRig;
    if (state.current === SCREENS.PLAYING) {
      rig.operatingState = state.stability <= 40 ? "CRITICAL" : "ACTIVE";

      let accelInput = 0;
      if (input.keys.has("a") || input.keys.has("arrowleft")) accelInput -= 1;
      if (input.keys.has("d") || input.keys.has("arrowright")) accelInput += 1;

      // Speed adjustment controls (W/S or Up/Down arrows)
      if (input.keys.has("w") || input.keys.has("arrowup")) {
        rig.speedSetting = Math.min(1.5, rig.speedSetting + 0.6 * dt);
      }
      if (input.keys.has("s") || input.keys.has("arrowdown")) {
        rig.speedSetting = Math.max(0.4, rig.speedSetting - 0.6 * dt);
      }

      const effectiveMax = rig.maxRotationSpeed * rig.speedSetting;

      if (accelInput !== 0) {
        rig.rotationSpeed += accelInput * rig.acceleration * rig.speedSetting * dt;
      } else if (!input.pointer.dragging) {
        // Smooth damping when no rotation input is active
        const damp = rig.damping * dt;
        if (Math.abs(rig.rotationSpeed) <= damp) {
          rig.rotationSpeed = 0;
        } else {
          rig.rotationSpeed -= Math.sign(rig.rotationSpeed) * damp;
        }
      }

      // Clamp to configured speed limits
      rig.rotationSpeed = Math.max(
        -effectiveMax,
        Math.min(effectiveMax, rig.rotationSpeed)
      );

      if (Math.abs(rig.rotationSpeed) > 0.01) {
        rig.rotationDirection = rig.rotationSpeed >= 0 ? 1 : -1;
      }

      rig.angle += rig.rotationSpeed * dt;
      updateDrumPhysics(dt);

      // Compute alignment between player collector and nearest centrifuge drum
      let minAngleDiff = Math.PI;
      for (let i = 0; i < rig.drumCount; i++) {
        const drumAngle = rig.angle + (i * Math.PI * 2) / rig.drumCount;
        let diff = Math.abs(Math.atan2(
          Math.sin(state.player.angle - drumAngle),
          Math.cos(state.player.angle - drumAngle)
        ));
        if (diff < minAngleDiff) minAngleDiff = diff;
      }
      rig.alignmentQuality = Math.max(0, 1 - minAngleDiff / (Math.PI / 4));

      for (const ring of rig.collectorRings) {
        if (ring.glowTimer > 0) ring.glowTimer = Math.max(0, ring.glowTimer - dt);
        if (ring.warningTimer > 0) ring.warningTimer = Math.max(0, ring.warningTimer - dt);
      }

      // Central pressure dynamics: overspeed + alignment quality
      const pMul = lvl.pressureRateMul || 1.0;
      const overspeedThreshold = rig.maxRotationSpeed * 0.82;
      if (Math.abs(rig.rotationSpeed) > overspeedThreshold) {
        state.pressure = Math.min(100, state.pressure + 11 * pMul * dt);
      } else {
        state.pressure = Math.max(0, state.pressure - 5.5 * dt);
      }

      if (rig.alignmentQuality >= 0.65) {
        state.pressure = Math.max(0, state.pressure - 3.5 * dt);
      } else if (rig.alignmentQuality < 0.35) {
        state.pressure = Math.min(100, state.pressure + 3.0 * dt);
      }

      // Keep pressure low in Tutorial Level
      if ((LEVELS[state.currentLevel - 1] || LEVELS[0]).isTutorial) {
        state.pressure = Math.min(35, state.pressure);
      }
    } else {
      rig.angle += 0.35 * rig.rotationDirection * dt;
    }

    updateBackgroundParticles(dt);

    if (state.current !== SCREENS.PLAYING) {
      return;
    }

    if (state.player.trailHitCooldown > 0) {
      state.player.trailHitCooldown = Math.max(0, state.player.trailHitCooldown - dt);
    }

    // Synchronize half-life decay with gameplay time
    state.decayTimer += dt;
    state.decayIntensity = Math.max(0.15, Math.pow(0.5, state.decayTimer / state.halfLife));

    if (input.keys.has("a") || input.keys.has("arrowleft")) {
      state.player.angle -= state.player.angularSpeed * dt;
      input.pointer.active = false;
    }
    if (input.keys.has("d") || input.keys.has("arrowright")) {
      state.player.angle += state.player.angularSpeed * dt;
      input.pointer.active = false;
    }
    if (input.pointer.active) {
      state.player.angle = Math.atan2(
        input.pointer.y - CENTER_Y,
        input.pointer.x - CENTER_X
      );
    }

    updatePlayerPosition();

    const lvl = LEVELS[state.currentLevel - 1] || LEVELS[0];
    state.spawnTimer += dt;
    if (state.spawnTimer >= lvl.spawnRate) {
      state.spawnTimer = 0;
      spawnIsotope();
      if (lvl.extraTokens && Math.random() < 0.35) {
        const a = Math.random() * Math.PI * 2;
        const r = 130 + Math.random() * 110;
        state.tokens.push({
          x: CENTER_X + Math.cos(a) * r,
          y: CENTER_Y + Math.sin(a) * r,
          radius: 9,
          life: 6.0
        });
      }
    }

    // Update gates & prepared wind/counterweight hazards
    for (const g of state.gates) {
      g.angle += 0.55 * dt;
    }
    if (state.hazards.wind.active) {
      state.hazards.wind.timer += dt;
      state.hazards.wind.vx = Math.cos(state.hazards.wind.timer * 0.7) * 22;
      state.hazards.wind.vy = Math.sin(state.hazards.wind.timer * 0.7) * 14;
    }
    if (state.hazards.counterweight.active) {
      state.hazards.counterweight.angle -= 0.75 * dt;
    }

    for (let i = state.tokens.length - 1; i >= 0; i--) {
      const tok = state.tokens[i];
      tok.life -= dt;
      if (circlesCollide(state.player, tok)) {
        state.score += 150;
        sound.bell();
        if (state.currentLevel >= 2) sound.chord();
        spawnSparks(tok.x, tok.y, "#facc15", 12);
        state.tokens.splice(i, 1);
      } else if (tok.life <= 0) {
        state.tokens.splice(i, 1);
      }
    }

    for (let i = state.isotopes.length - 1; i >= 0; i--) {
      const iso = state.isotopes[i];
      iso.trail.push({ x: iso.x, y: iso.y });
      if (iso.trail.length > 8) iso.trail.shift();

      iso.x += iso.vx * dt;
      iso.y += iso.vy * dt;
      if (Math.hypot(iso.x - CENTER_X, iso.y - CENTER_Y) > 340) {
        state.isotopes.splice(i, 1);
      }
    }

    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) state.sparks.splice(i, 1);
    }

    handleCollisions();

    const totalCollected =
      state.collectedCounts.light +
      state.collectedCounts.medium +
      state.collectedCounts.heavy;

    if (state.stability <= 0 || state.pressure >= 100) {
      sound.gameOver();
      transitionTo(SCREENS.GAME_OVER);
    } else if (totalCollected >= lvl.targetOres) {
      sound.levelComplete();
      transitionTo(SCREENS.LEVEL_COMPLETE);
    }
  }

  /* ========================================================================
     5. RENDERING
     ======================================================================== */
  function renderLabBackground() {
    const bgGrad = ctx.createRadialGradient(CENTER_X, CENTER_Y, 40, CENTER_X, CENTER_Y, 700);
    bgGrad.addColorStop(0, "#101c42");
    bgGrad.addColorStop(0.5, "#070f28");
    bgGrad.addColorStop(1, "#030714");

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Scientific grid
    ctx.save();
    ctx.strokeStyle = "rgba(0, 229, 255, 0.055)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= LOGICAL_WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= LOGICAL_HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }
    ctx.restore();

    // Animated glowing particles
    ctx.save();
    for (const p of state.bgParticles) {
      const twinkle = 0.65 + 0.35 * Math.sin(p.phase);
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderCyclotronDecorations() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    // Containment rings (cyan, purple, orange accents)
    const ringSpecs = [
      { r: 315, color: "rgba(0, 229, 255, 0.22)", width: 2 },
      { r: 270, color: "rgba(168, 85, 247, 0.24)", width: 1.5 },
      { r: 215, color: "rgba(0, 229, 255, 0.28)", width: 1.5 },
      { r: 150, color: "rgba(255, 140, 0, 0.2)", width: 1.25 },
      { r: 82, color: "rgba(0, 229, 255, 0.32)", width: 1.5 }
    ];

    for (const ring of ringSpecs) {
      ctx.beginPath();
      ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width;
      ctx.stroke();
    }

    // Primary rotating cyclotron coils
    ctx.save();
    ctx.rotate(state.cyclotronAngle);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.strokeStyle = i % 2 === 0 ? "rgba(0, 229, 255, 0.38)" : "rgba(168, 85, 247, 0.38)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(92, 0);
      ctx.lineTo(142, 0);
      ctx.stroke();

      ctx.fillStyle = i % 2 === 0 ? "#00e5ff" : "#ff8c00";
      ctx.beginPath();
      ctx.arc(270, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Counter-rotating dashed orbital ring
    ctx.save();
    ctx.rotate(state.secondaryAngle);
    ctx.setLineDash([14, 18]);
    ctx.strokeStyle = "rgba(255, 140, 0, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 292, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Pulsing core
    const pulse = 0.65 + 0.35 * Math.sin(state.pulsePhase);
    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    coreGrad.addColorStop(0, `rgba(210, 252, 255, ${0.95 * pulse})`);
    coreGrad.addColorStop(0.45, `rgba(0, 229, 255, ${0.55 * pulse})`);
    coreGrad.addColorStop(0.8, `rgba(168, 85, 247, ${0.25 * pulse})`);
    coreGrad.addColorStop(1, "rgba(0, 102, 255, 0)");

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderButton(btn) {
    const hover = buttonHoverProgress.get(btn.id) || 0;
    const scale = 1 + hover * 0.035;
    const cx = btn.x + btn.w / 2;
    const cy = btn.y + btn.h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    ctx.shadowColor = btn.accent;
    ctx.shadowBlur = 8 + hover * 18;

    ctx.fillStyle = `rgba(8, 18, 42, ${0.78 + hover * 0.16})`;
    ctx.strokeStyle = btn.accent;
    ctx.lineWidth = 1.5 + hover * 1.2;

    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillStyle = "#eafaff";
    ctx.font = "bold 20px Consolas, monospace";
    ctx.fillText(btn.label, cx, btn.sub ? btn.y + 28 : cy + 7);

    if (btn.sub) {
      ctx.fillStyle = btn.accent;
      ctx.font = "11px Consolas, monospace";
      ctx.fillText(btn.sub, cx, btn.y + 44);
    }

    ctx.restore();
  }

  function renderMainMenu() {
    ctx.save();
    ctx.fillStyle = "rgba(3, 8, 22, 0.52)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Title block
    ctx.textAlign = "center";
    ctx.fillStyle = "#a855f7";
    ctx.font = "bold 14px Consolas, monospace";
    ctx.fillText("LABORATORY CONTAINMENT SYSTEM // G1646", CENTER_X, 132);

    ctx.shadowColor = "#00e5ff";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#e6fbff";
    ctx.font = "bold 52px Consolas, monospace";
    ctx.fillText("ISOTOPE CENTRIFUGE", CENTER_X, 188);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ff8c00";
    ctx.font = "14px Consolas, monospace";
    ctx.fillText("STABILIZE THE CYCLOTRON • HARVEST PURE ISOTOPES", CENTER_X, 222);
    ctx.restore();

    for (const btn of getMenuButtons()) {
      renderButton(btn);
    }
  }

  function renderLevelSelect() {
    ctx.save();
    ctx.fillStyle = "rgba(3, 8, 22, 0.68)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = "center";
    ctx.shadowColor = "#a855f7";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#f3e8ff";
    ctx.font = "bold 38px Consolas, monospace";
    ctx.fillText("LEVEL SELECTION", CENTER_X, 160);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#00e5ff";
    ctx.font = "14px Consolas, monospace";
    ctx.fillText("SELECT A CONTAINMENT SECTOR TO INITIALIZE", CENTER_X, 198);
    ctx.restore();

    for (const btn of getLevelSelectButtons()) {
      renderButton(btn);
    }
  }

  function renderInstructions() {
    ctx.save();
    ctx.fillStyle = "rgba(3, 8, 22, 0.74)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = "center";
    ctx.shadowColor = "#ff8c00";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#fff7ed";
    ctx.font = "bold 38px Consolas, monospace";
    ctx.fillText("LAB PROTOCOLS & CONTROLS", CENTER_X, 150);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(10, 22, 50, 0.85)";
    ctx.strokeStyle = "rgba(0, 229, 255, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(CENTER_X - 360, 195, 720, 330, 12);
    ctx.fill();
    ctx.stroke();

    const lines = [
      { text: "1. ORBITAL CONTROL: Move your Mouse or press A / D (Arrow Keys) to rotate.", color: "#dff6ff" },
      { text: "2. STABLE ISOTOPES (CYAN): Intercept to gain +100 Yield Score & +2% Stability.", color: "#00e5ff" },
      { text: "3. VOLATILE ISOTOPES (ORANGE): Avoid! Impacts drain -15% Core Stability.", color: "#ff8c00" },
      { text: "4. SYSTEM SHORTCUTS: Press P or ESC to Pause, R to Reset Sector.", color: "#a855f7" },
      { text: "5. OBJECTIVE: Maintain Core Stability above 0% while maximizing yield.", color: "#dff6ff" }
    ];

    ctx.textAlign = "left";
    ctx.font = "17px Consolas, monospace";
    lines.forEach((line, idx) => {
      ctx.fillStyle = line.color;
      ctx.fillText(line.text, CENTER_X - 320, 255 + idx * 54);
    });
    ctx.restore();

    for (const btn of getInstructionButtons()) {
      renderButton(btn);
    }
  }

  function renderMetallicPlatforms() {
    const platforms = [
      { x: 24, y: 120, w: 170, h: 480 },
      { x: LOGICAL_WIDTH - 194, y: 120, w: 170, h: 480 }
    ];

    for (const p of platforms) {
      ctx.save();
      const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
      grad.addColorStop(0, "rgba(18, 30, 56, 0.88)");
      grad.addColorStop(1, "rgba(8, 14, 30, 0.92)");
      ctx.fillStyle = grad;
      ctx.strokeStyle = "rgba(0, 229, 255, 0.28)";
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 10);
      ctx.fill();
      ctx.stroke();

      // Metallic trim & rivets
      ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
      for (let ry = p.y + 18; ry <= p.y + p.h - 18; ry += 44) {
        ctx.beginPath();
        ctx.arc(p.x + 12, ry, 2.5, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 12, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function renderEnergyLines() {
    ctx.save();
    const conduits = [
      { x1: 194, y1: 220, x2: CENTER_X - 285, y2: 260, color: "#00e5ff" },
      { x1: 194, y1: 500, x2: CENTER_X - 285, y2: 460, color: "#a855f7" },
      { x1: LOGICAL_WIDTH - 194, y1: 220, x2: CENTER_X + 285, y2: 260, color: "#00e5ff" },
      { x1: LOGICAL_WIDTH - 194, y1: 500, x2: CENTER_X + 285, y2: 460, color: "#a855f7" }
    ];

    for (const c of conduits) {
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo((c.x1 + c.x2) / 2, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderDensityDrums() {
    const drumPositions = [
      { x: 109, y: 240, fill: 0.72, color: "#00e5ff", label: "DRUM A1" },
      { x: 109, y: 460, fill: 0.54, color: "#a855f7", label: "DRUM A2" },
      { x: LOGICAL_WIDTH - 109, y: 240, fill: 0.65, color: "#00e5ff", label: "DRUM B1" },
      { x: LOGICAL_WIDTH - 109, y: 460, fill: 0.82, color: "#ff8c00", label: "DRUM B2" }
    ];

    for (const d of drumPositions) {
      ctx.save();
      ctx.fillStyle = "rgba(6, 14, 32, 0.9)";
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(d.x - 42, d.y - 64, 84, 128, 8);
      ctx.fill();
      ctx.stroke();

      // Animated density level
      const wave = 0.04 * Math.sin(state.pulsePhase + d.x);
      const levelH = 104 * Math.min(1, Math.max(0.1, d.fill + wave));
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(d.x - 34, d.y + 52 - levelH, 68, levelH);
      ctx.globalAlpha = 1;

      ctx.fillStyle = "#dff6ff";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(d.label, d.x, d.y - 44);
      ctx.restore();
    }
  }

  function renderCentralPressureGauge() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);

    const p = Math.max(0, Math.min(100, state.pressure));
    const ratio = p / 100;
    const isCritical = p >= 80;
    const pulse = isCritical ? 0.55 + 0.45 * Math.sin(state.pulsePhase * 3.2) : 1;

    // Outer gauge housing
    ctx.fillStyle = "rgba(5, 12, 28, 0.94)";
    ctx.strokeStyle = isCritical ? `rgba(239, 68, 68, ${pulse})` : "#00e5ff";
    ctx.lineWidth = isCritical ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Background zone arcs: Green (0-50%), Yellow (50-80%), Red (80-100%)
    const startA = -Math.PI * 0.75;
    const totalA = Math.PI * 1.5;
    const zones = [
      { from: 0, to: 0.5, color: "rgba(34, 197, 94, 0.25)" },
      { from: 0.5, to: 0.8, color: "rgba(234, 179, 8, 0.25)" },
      { from: 0.8, to: 1.0, color: "rgba(239, 68, 68, 0.3)" }
    ];
    for (const z of zones) {
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 40, startA + totalA * z.from, startA + totalA * z.to);
      ctx.stroke();
    }

    // Active pressure arc
    const gaugeColor = p < 50 ? "#22c55e" : p < 80 ? "#eab308" : "#ef4444";
    ctx.strokeStyle = gaugeColor;
    ctx.shadowColor = gaugeColor;
    ctx.shadowBlur = isCritical ? 18 * pulse : 12;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 40, startA, startA + totalA * ratio);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillStyle = isCritical ? "#fecaca" : "#eafaff";
    ctx.font = "bold 15px Consolas, monospace";
    ctx.fillText(`${Math.round(p)}%`, 0, 5);
    ctx.fillStyle = gaugeColor;
    ctx.font = "bold 9px Consolas, monospace";
    ctx.fillText("PRESSURE", 0, 20);

    ctx.restore();
  }

  function renderOuterCollectorRings() {
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);
    for (let i = 0; i < 6; i++) {
      const start = (i * Math.PI) / 3 + state.cyclotronAngle * 0.25;
      ctx.strokeStyle = i % 2 === 0 ? "rgba(0, 229, 255, 0.55)" : "rgba(168, 85, 247, 0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 315, start, start + 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderCentrifugeRig() {
    const rig = state.centrifugeRig;
    const isCritical = rig.operatingState === "CRITICAL";
    const primaryGlow = isCritical ? "#ff8c00" : "#00e5ff";

    ctx.save();
    ctx.translate(rig.x, rig.y);

    // Three clearly distinguishable outer collector rings (light, medium, heavy)
    const activeRoutes = state.decayIntensity >= 0.5 ? 6 : 4;
    rig.collectorRings.forEach((ring, rIdx) => {
      const isWarning = ring.warningTimer > 0;
      const isGlowing = ring.glowTimer > 0;
      const ringColor = isWarning ? "#ff4d6d" : ring.color;

      for (let i = 0; i < 6; i++) {
        const start = (i * Math.PI) / 3 + rig.angle * (0.25 + rIdx * 0.1);
        const routeAvailable = i < activeRoutes;
        ctx.save();
        ctx.shadowColor = isWarning || isGlowing ? ringColor : routeAvailable ? ringColor : "#334155";
        ctx.shadowBlur = isWarning ? 22 : isGlowing ? 20 : routeAvailable ? 8 * state.decayIntensity : 0;
        ctx.strokeStyle = routeAvailable ? ringColor : "rgba(100, 116, 139, 0.25)";
        ctx.lineWidth = isWarning || isGlowing ? 5.5 : routeAvailable ? 3.5 : 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, start, start + 0.68);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Large circular containment ring
    ctx.save();
    ctx.shadowColor = primaryGlow;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = primaryGlow;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, rig.containmentRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Rotating density drums & central axis spokes
    ctx.save();
    ctx.rotate(rig.angle);
    for (let i = 0; i < rig.drumCount; i++) {
      const theta = (i * Math.PI * 2) / rig.drumCount;
      const dx = Math.cos(theta) * rig.drumOrbitRadius;
      const dy = Math.sin(theta) * rig.drumOrbitRadius;

      // Axis spoke + alignment guide beam toward outer collector rings
      const aligned = rig.alignmentQuality >= 0.65;
      ctx.strokeStyle = aligned ? "rgba(34, 197, 94, 0.45)" : "rgba(0, 229, 255, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dx, dy);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = aligned ? "rgba(34, 197, 94, 0.55)" : "rgba(255, 140, 0, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(Math.cos(theta) * 332, Math.sin(theta) * 332);
      ctx.stroke();
      ctx.restore();

      // Rotating density drum
      ctx.save();
      ctx.translate(dx, dy);
      ctx.shadowColor = i % 2 === 0 ? "#00e5ff" : "#a855f7";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "rgba(8, 18, 42, 0.92)";
      ctx.strokeStyle = i % 2 === 0 ? "#00e5ff" : "#a855f7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rig.drumRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner separation zone ring (visualizes light vs heavy stratification)
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 140, 0, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, rig.drumRadius * 0.52, 0, Math.PI * 2);
      ctx.stroke();

      // Mixed ore particles inside the drum
      const drum = rig.drums[i];
      if (drum) {
        for (const ore of drum.ores) {
          if (ore.collected) continue;
          ctx.save();
          ctx.shadowColor = ore.color;
          ctx.shadowBlur = 6;
          ctx.fillStyle = ore.color;
          ctx.beginPath();
          ctx.arc(ore.x, ore.y, ore.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ctx.restore();

    // Central axis hub
    ctx.save();
    ctx.shadowColor = primaryGlow;
    ctx.shadowBlur = 20;
    ctx.fillStyle = "rgba(6, 16, 36, 0.95)";
    ctx.strokeStyle = primaryGlow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function renderGameplay() {
    renderMetallicPlatforms();
    renderEnergyLines();
    renderDensityDrums();
    renderCentrifugeRig();
    renderCentralPressureGauge();

    // Multiple containment gates (Level 2+)
    for (const g of state.gates) {
      ctx.save();
      ctx.strokeStyle = "#facc15";
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(CENTER_X, CENTER_Y, g.radius, g.angle - g.arcSpan / 2, g.angle + g.arcSpan / 2);
      ctx.stroke();
      ctx.restore();
    }

    // Extra bonus tokens (Level 2+)
    for (const tok of state.tokens) {
      ctx.save();
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(tok.x, tok.y, tok.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mixed ore / isotope particles with moving particle trails
    for (const iso of state.isotopes) {
      if (iso.trail && iso.trail.length > 1) {
        for (let t = 0; t < iso.trail.length; t++) {
          const pt = iso.trail[t];
          ctx.save();
          ctx.globalAlpha = ((t + 1) / iso.trail.length) * 0.35 * state.decayIntensity;
          ctx.fillStyle = iso.hue;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, iso.radius * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.globalAlpha = 0.45 + 0.55 * state.decayIntensity;
      ctx.shadowColor = iso.hue;
      ctx.shadowBlur = 14 * state.decayIntensity;
      ctx.fillStyle = iso.hue;
      ctx.beginPath();
      ctx.arc(iso.x, iso.y, iso.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player orbital collector
    ctx.save();
    ctx.shadowColor = "#00e5ff";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "#80f3ff";
    ctx.lineWidth = 3.5;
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
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Scientific HUD & orange warning indicator
    ctx.save();
    ctx.fillStyle = "rgba(6, 16, 36, 0.82)";
    ctx.strokeStyle = "rgba(0, 229, 255, 0.38)";
    ctx.lineWidth = 1;
    ctx.fillRect(24, 20, 305, 134);
    ctx.strokeRect(24, 20, 305, 134);

    ctx.fillStyle = "#00e5ff";
    ctx.font = "bold 14px Consolas, monospace";
    ctx.fillText(`G1646 // LEVEL ${state.currentLevel}`, 38, 44);

    ctx.fillStyle = "#dff6ff";
    ctx.font = "13px Consolas, monospace";
    ctx.fillText(`SCORE       : ${state.score}`, 38, 68);
    ctx.fillText(`PRESSURE    : ${Math.round(state.pressure)}%`, 38, 90);

    const rig = state.centrifugeRig;
    const dirLabel = Math.abs(rig.rotationSpeed) < 0.02 ? "IDLE" : rig.rotationDirection > 0 ? "CW" : "CCW";
    ctx.fillStyle = "#a855f7";
    ctx.fillText(
      `RIG ROTATION: ${dirLabel} (${Math.abs(rig.rotationSpeed).toFixed(2)} rad/s)`,
      38,
      112
    );

    const decayPct = Math.round(state.decayIntensity * 100);
    ctx.fillStyle = decayPct >= 50 ? "#00e5ff" : "#ff8c00";
    ctx.fillText(`HALF-LIFE   : ${decayPct}% (T½ ${state.halfLife}s)`, 38, 134);

    // Collected ore counters & progress bar
    const lvl = LEVELS[state.currentLevel - 1] || LEVELS[0];
    const totalCollected =
      state.collectedCounts.light +
      state.collectedCounts.medium +
      state.collectedCounts.heavy;
    const progress = Math.min(1, totalCollected / lvl.targetOres);

    ctx.fillStyle = "rgba(6, 16, 36, 0.82)";
    ctx.strokeStyle = "rgba(168, 85, 247, 0.45)";
    ctx.fillRect(24, 164, 305, 68);
    ctx.strokeRect(24, 164, 305, 68);
    ctx.font = "bold 12px Consolas, monospace";
    ctx.fillStyle = "#00e5ff";
    ctx.fillText(`LIGHT: ${state.collectedCounts.light}`, 38, 186);
    ctx.fillStyle = "#a855f7";
    ctx.fillText(`MED: ${state.collectedCounts.medium}`, 132, 186);
    ctx.fillStyle = "#ff8c00";
    ctx.fillText(`HEAVY: ${state.collectedCounts.heavy}`, 220, 186);

    ctx.fillStyle = "#dff6ff";
    ctx.font = "11px Consolas, monospace";
    ctx.fillText(`TARGET: ${totalCollected} / ${lvl.targetOres} ORES`, 38, 206);

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fillRect(38, 213, 276, 8);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(38, 213, 276 * progress, 8);

    if (state.pressure >= 80) {
      const flash = 0.5 + 0.5 * Math.sin(state.pulsePhase * 4);
      ctx.fillStyle = `rgba(239, 68, 68, ${flash})`;
      ctx.font = "bold 14px Consolas, monospace";
      ctx.fillText("! CRITICAL REDLINE: PRESSURE APPROACHING 100% !", CENTER_X - 195, 42);
    } else if (state.stability <= 40) {
      ctx.fillStyle = "#ff8c00";
      ctx.font = "bold 13px Consolas, monospace";
      ctx.fillText("! WARNING: CORE STABILITY CRITICAL !", CENTER_X - 135, 42);
    }

    ctx.fillStyle = "rgba(180, 235, 255, 0.75)";
    ctx.font = "12px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText("A/D or DRAG: ANGLE  |  W/S: SPEED  |  P: PAUSE  |  R: RESET", LOGICAL_WIDTH - 28, 42);

    if ((LEVELS[state.currentLevel - 1] || LEVELS[0]).isTutorial) {
      ctx.fillStyle = "rgba(6, 16, 36, 0.86)";
      ctx.strokeStyle = "rgba(34, 197, 94, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(CENTER_X - 340, LOGICAL_HEIGHT - 64, 680, 44);
      ctx.strokeRect(CENTER_X - 340, LOGICAL_HEIGHT - 64, 680, 44);

      ctx.textAlign = "center";
      ctx.fillStyle = "#86efac";
      ctx.font = "bold 13px Consolas, monospace";
      ctx.fillText(
        "TUTORIAL: Use A/D or Drag to spin • W/S for speed • Align green beams to separate ores!",
        CENTER_X,
        LOGICAL_HEIGHT - 37
      );
    }
    ctx.restore();

    if (state.current === SCREENS.PAUSED) {
      ctx.save();
      ctx.fillStyle = "rgba(3, 8, 20, 0.72)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.textAlign = "center";
      ctx.shadowColor = "#00e5ff";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#e6fbff";
      ctx.font = "bold 40px Consolas, monospace";
      ctx.fillText("CONTAINMENT PAUSED", CENTER_X, 240);
      ctx.restore();

      for (const btn of getPauseButtons()) {
        renderButton(btn);
      }
    } else if (state.current === SCREENS.LEVEL_COMPLETE) {
      ctx.save();
      ctx.fillStyle = "rgba(3, 8, 20, 0.76)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.textAlign = "center";
      ctx.shadowColor = "#00e5ff";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#e6fbff";
      ctx.font = "bold 42px Consolas, monospace";
      ctx.fillText(`LEVEL ${state.currentLevel} COMPLETE`, CENTER_X, 230);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#00e5ff";
      ctx.font = "16px Consolas, monospace";
      ctx.fillText(`YIELD SCORE: ${state.score}  •  STABILITY: ${state.stability}%`, CENTER_X, 272);
      ctx.restore();

      for (const btn of getLevelCompleteButtons()) {
        renderButton(btn);
      }
    } else if (state.current === SCREENS.GAME_OVER) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 4, 12, 0.78)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.textAlign = "center";
      ctx.shadowColor = "#ff8c00";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#fff7ed";
      ctx.font = "bold 44px Consolas, monospace";
      ctx.fillText("CORE BREACH // GAME OVER", CENTER_X, 235);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff8c00";
      ctx.font = "16px Consolas, monospace";
      ctx.fillText(`FINAL YIELD SCORE: ${state.score}`, CENTER_X, 278);
      ctx.restore();

      for (const btn of getGameOverButtons()) {
        renderButton(btn);
      }
    }
  }

  function renderTransitionOverlay() {
    if (!state.transition.active || state.transition.alpha <= 0) return;
    ctx.save();
    ctx.fillStyle = `rgba(3, 7, 20, ${state.transition.alpha})`;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();
  }

  function render() {
    renderLabBackground();
    renderCyclotronDecorations();

    if (state.current === SCREENS.MAIN_MENU) {
      renderMainMenu();
    } else if (state.current === SCREENS.LEVEL_SELECT) {
      renderLevelSelect();
    } else if (state.current === SCREENS.INSTRUCTIONS) {
      renderInstructions();
    } else {
      renderGameplay();
    }

    renderTransitionOverlay();
  }

  /* ========================================================================
     6. GAME LOOP (requestAnimationFrame)
     ======================================================================== */
  let lastTimestamp = 0;

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    updateGame(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  initBgParticles();
  initCentrifugeDrums();
  updatePlayerPosition();
  requestAnimationFrame(gameLoop);
})();
