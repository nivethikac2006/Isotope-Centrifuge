class SoundFX {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
  }

  tone(freq, duration = 0.14, type = "sine", gainVal = 0.12) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  spin() {
    this.tone(360, 0.08, "triangle", 0.1);
  }

  done() {
    this.tone(540, 0.12, "sine", 0.14);
    setTimeout(() => this.tone(810, 0.18, "sine", 0.14), 70);
  }

  hit() {
    this.tone(100, 0.25, "sawtooth", 0.18);
  }

  win() {
    this.tone(523.3, 0.12, "sine", 0.15);
    setTimeout(() => this.tone(659.3, 0.12, "sine", 0.15), 90);
    setTimeout(() => this.tone(784.0, 0.22, "sine", 0.15), 180);
  }
}

export const sfx = new SoundFX();
