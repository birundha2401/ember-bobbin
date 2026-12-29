class SoundFX {
  constructor() {
    this.ctx = null;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playTone(freq, duration, type = "sine", volume = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playSpoolComplete() {
    this.playTone(523.25, 0.12, "triangle", 0.14);
    setTimeout(() => this.playTone(659.25, 0.18, "triangle", 0.14), 90);
  }

  playSnap() {
    this.playTone(180, 0.18, "sawtooth", 0.16);
  }

  playDamage() {
    this.playTone(110, 0.22, "square", 0.15);
  }

  playVictory() {
    this.playTone(523.25, 0.12, "triangle", 0.14);
    setTimeout(() => this.playTone(659.25, 0.12, "triangle", 0.14), 100);
    setTimeout(() => this.playTone(783.99, 0.25, "triangle", 0.16), 200);
  }

  playGameOver() {
    this.playTone(293.66, 0.18, "sawtooth", 0.12);
    setTimeout(() => this.playTone(220.0, 0.28, "sawtooth", 0.14), 160);
  }
}

export const sfx = new SoundFX();
