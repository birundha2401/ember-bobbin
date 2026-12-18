(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  const D_MINOR_MOTIF = [146.83, 174.61, 220.0, 261.63, 220.0, 174.61, 164.81, 220.0];

  /**
   * Self-contained Web Audio API synthesizer for Ember Bobbin.
   * Generates warm forge background music, mechanical bobbin winding hum,
   * stitch chimes, thread snapping twangs, conveyor reversal clacks,
   * draft collision warnings, and win/lose stingers with zero external assets.
   */
  class ForgeAudio {
    /**
     * @param {object} [config]
     */
    constructor(config = {}) {
      this.config = config;
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.muted = false;
      this.unlocked = false;
      this.sceneMode = 'HOME'; // 'HOME' | 'PLAYING' | 'VICTORY'

      // Continuous winding hum node refs
      this._windOsc = null;
      this._windFilter = null;
      this._windGain = null;
      this._windingActive = false;

      // Ambient music scheduler state
      this._musicPlaying = false;
      this._droneOscA = null;
      this._droneOscB = null;
      this._droneGain = null;
      this._motifStep = 0;
      this._motifTimer = 0;
      this._draftWarnCooldown = 0;
      this._excessWarnCooldown = 0;
    }

    /**
     * Initializes AudioContext lazily after user interaction.
     * @returns {boolean} True if Web Audio is ready.
     */
    unlock() {
      const AudioCtor = global.AudioContext || global.webkitAudioContext;
      if (typeof AudioCtor !== 'function') {
        this.unlocked = false;
        return false;
      }

      try {
        if (!this.ctx) {
          this.ctx = new AudioCtor();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.muted ? 0 : 0.72;
          this.masterGain.connect(this.ctx.destination);

          this.musicGain = this.ctx.createGain();
          this.musicGain.gain.value = 0.28;
          this.musicGain.connect(this.masterGain);

          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.value = 0.85;
          this.sfxGain.connect(this.masterGain);

          this.noiseBuffer = this._createNoiseBuffer(this.ctx);
        }

        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          this.ctx.resume().catch(() => {});
        }

        this.unlocked = true;
        if (!this._musicPlaying) {
          this.startMusic(this.sceneMode);
        }
        return true;
      } catch (_) {
        this.unlocked = false;
        return false;
      }
    }

    /**
     * Builds one reusable 1.2s white noise buffer for steam/bellows/snap transients.
     * @param {AudioContext} ctx
     * @returns {AudioBuffer | null}
     */
    _createNoiseBuffer(ctx) {
      try {
        const length = Math.floor(ctx.sampleRate * 1.2);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        return buffer;
      } catch (_) {
        return null;
      }
    }

    /**
     * Toggles global mute cleanly and ramps master gain smoothly.
     * @returns {boolean} New muted state.
     */
    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.03);
      }
      return this.muted;
    }

    /**
     * Sets scene context for subtle background music timbre/tempo adjustments.
     * @param {'HOME' | 'PLAYING' | 'VICTORY'} mode
     */
    setSceneMode(mode) {
      this.sceneMode = mode || 'HOME';
      if (!this.unlocked) return;

      if (!this._musicPlaying) {
        this.startMusic(this.sceneMode);
      }

      if (this.ctx && this.musicGain) {
        const now = this.ctx.currentTime;
        const target = mode === 'VICTORY' ? 0.34 : mode === 'PLAYING' ? 0.24 : 0.28;
        this.musicGain.gain.setTargetAtTime(target, now, 0.25);
      }
    }

    /**
     * Starts warm low-key forge drone and soft metallic motif.
     * @param {'HOME' | 'PLAYING' | 'VICTORY'} [mode]
     */
    startMusic(mode) {
      if (mode) {
        this.sceneMode = mode;
      }
      if (!this.ctx || this._musicPlaying) return;

      try {
        const now = this.ctx.currentTime;
        const droneFilter = this.ctx.createBiquadFilter();
        droneFilter.type = 'lowpass';
        droneFilter.frequency.setValueAtTime(220, now);

        this._droneGain = this.ctx.createGain();
        this._droneGain.gain.setValueAtTime(0.0001, now);
        this._droneGain.gain.exponentialRampToValueAtTime(0.14, now + 0.8);

        this._droneOscA = this.ctx.createOscillator();
        this._droneOscA.type = 'triangle';
        this._droneOscA.frequency.setValueAtTime(73.42, now); // D2

        this._droneOscB = this.ctx.createOscillator();
        this._droneOscB.type = 'sine';
        this._droneOscB.frequency.setValueAtTime(110.0, now); // A2

        this._droneOscA.connect(droneFilter);
        this._droneOscB.connect(droneFilter);
        droneFilter.connect(this._droneGain);
        this._droneGain.connect(this.musicGain);

        this._droneOscA.start(now);
        this._droneOscB.start(now);

        this._musicPlaying = true;
        this._motifTimer = 0.2;
      } catch (_) {
        this._musicPlaying = false;
      }
    }

    /**
     * Stops background music and continuous winding loop cleanly.
     */
    stopMusic() {
      this._stopWindingLoop();
      if (!this._musicPlaying) return;
      try {
        if (this._droneOscA) this._droneOscA.stop();
        if (this._droneOscB) this._droneOscB.stop();
      } catch (_) {
        // Ignore stopped oscillator errors
      }
      this._droneOscA = null;
      this._droneOscB = null;
      this._droneGain = null;
      this._musicPlaying = false;
    }

    /**
     * Advances background forge arpeggio motif and warning cooldown timers.
     * Call once per animation frame with delta time in seconds.
     * @param {number} dt
     */
    update(dt) {
      if (this._draftWarnCooldown > 0) {
        this._draftWarnCooldown = Math.max(0, this._draftWarnCooldown - dt);
      }
      if (this._excessWarnCooldown > 0) {
        this._excessWarnCooldown = Math.max(0, this._excessWarnCooldown - dt);
      }

      if (!this.ctx || !this._musicPlaying || this.muted) return;

      const interval = this.sceneMode === 'PLAYING' ? 0.85 : this.sceneMode === 'VICTORY' ? 0.68 : 1.05;
      this._motifTimer -= dt;
      if (this._motifTimer <= 0) {
        this._motifTimer = interval;
        const note = D_MINOR_MOTIF[this._motifStep % D_MINOR_MOTIF.length];
        this._motifStep += 1;
        const freq = this.sceneMode === 'VICTORY' ? note * 1.5 : note;
        this._playMusicPluck(freq, 0.055, 0.72);
      }
    }

    /**
     * Plays a single subtle metallic pluck into musicGain.
     * @param {number} freq
     * @param {number} peakGain
     * @param {number} duration
     */
    _playMusicPluck(freq, peakGain, duration) {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 3.2, now);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.1, now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(now);
      osc.stop(now + duration + 0.04);
    }

    /**
     * Schedules a clean tone envelope on sfxGain.
     * @param {{
     *   freqStart: number,
     *   freqEnd?: number,
     *   type?: OscillatorType,
     *   gain?: number,
     *   duration?: number,
     *   delay?: number
     * }} opts
     */
    _playTone({ freqStart, freqEnd = freqStart, type = 'triangle', gain = 0.14, duration = 0.18, delay = 0 }) {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), start);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), start + duration);
      }

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(amp);
      amp.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    }

    /**
     * Plays filtered noise burst (steam hiss, mechanical whoosh, ember crackle).
     * @param {{
     *   filterType?: BiquadFilterType,
     *   freqStart?: number,
     *   freqEnd?: number,
     *   q?: number,
     *   gain?: number,
     *   duration?: number,
     *   delay?: number
     * }} opts
     */
    _playNoise({
      filterType = 'bandpass',
      freqStart = 1200,
      freqEnd = 600,
      q = 1.6,
      gain = 0.12,
      duration = 0.22,
      delay = 0,
    }) {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
      const start = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(80, freqStart), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), start + duration);

      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      src.connect(filter);
      filter.connect(amp);
      amp.connect(this.sfxGain);
      src.start(start);
      src.stop(start + duration + 0.03);
    }

    /**
     * Updates continuous subtle mechanical bobbin winding whir tied to tension.
     * @param {boolean} active
     * @param {number} [tension=0.5]
     */
    updateWindingLoop(active, tension = 0.5) {
      if (!this.ctx || !this.sfxGain || this.muted) {
        this._stopWindingLoop();
        return;
      }

      const now = this.ctx.currentTime;
      if (active) {
        if (!this._windingActive) {
          try {
            this._windOsc = this.ctx.createOscillator();
            this._windOsc.type = 'sawtooth';
            this._windFilter = this.ctx.createBiquadFilter();
            this._windFilter.type = 'bandpass';
            this._windFilter.Q.value = 3.2;
            this._windGain = this.ctx.createGain();
            this._windGain.gain.setValueAtTime(0.0001, now);

            this._windOsc.connect(this._windFilter);
            this._windFilter.connect(this._windGain);
            this._windGain.connect(this.sfxGain);
            this._windOsc.start(now);
            this._windingActive = true;
          } catch (_) {
            this._windingActive = false;
            return;
          }
        }

        const clampedT = Math.max(0, Math.min(1, tension));
        const freq = 140 + clampedT * 185;
        this._windOsc.frequency.setTargetAtTime(freq, now, 0.04);
        this._windFilter.frequency.setTargetAtTime(freq * 2.4, now, 0.04);
        this._windGain.gain.setTargetAtTime(0.055 + clampedT * 0.035, now, 0.04);
      } else {
        this._stopWindingLoop();
      }
    }

    _stopWindingLoop() {
      if (!this._windingActive) return;
      try {
        if (this._windGain && this.ctx) {
          const now = this.ctx.currentTime;
          this._windGain.gain.setTargetAtTime(0.0001, now, 0.03);
        }
        if (this._windOsc) {
          this._windOsc.stop(this.ctx ? this.ctx.currentTime + 0.08 : 0);
        }
      } catch (_) {
        // Ignore teardown issues
      }
      this._windOsc = null;
      this._windFilter = null;
      this._windGain = null;
      this._windingActive = false;
    }

    /** Subtle forge click feedback for UI buttons. */
    playUiClick() {
      this._playTone({ freqStart: 420, freqEnd: 620, type: 'triangle', gain: 0.1, duration: 0.07 });
    }

    /** Tactile iron detent click when switching bobbin nodes. */
    playNodeSelect() {
      this._playTone({ freqStart: 280, freqEnd: 380, type: 'triangle', gain: 0.09, duration: 0.065 });
    }

    /** Crisp bright metallic stitch completion chime. */
    playWrapComplete() {
      this._playTone({ freqStart: 587.33, freqEnd: 587.33, type: 'sine', gain: 0.13, duration: 0.12 });
      this._playTone({ freqStart: 880.0, freqEnd: 880.0, type: 'triangle', gain: 0.11, duration: 0.18, delay: 0.045 });
    }

    /** Invalid node selection / sequence buzzer pulse. */
    playInvalidAction() {
      this._playTone({ freqStart: 155, freqEnd: 115, type: 'sawtooth', gain: 0.09, duration: 0.14 });
    }

    /** Sharp tension snap twang + high metallic recoil. */
    playThreadSnap() {
      this._stopWindingLoop();
      this._playTone({ freqStart: 780, freqEnd: 118, type: 'sawtooth', gain: 0.22, duration: 0.26 });
      this._playNoise({ filterType: 'highpass', freqStart: 2400, freqEnd: 600, gain: 0.18, duration: 0.16 });
    }

    /** Heavy iron gear clack + directional air-shift whoosh on every 3rd activation. */
    playConveyorReverse(isReversed) {
      this._playTone({ freqStart: 195, freqEnd: 98, type: 'square', gain: 0.13, duration: 0.1 });
      this._playNoise({
        filterType: 'bandpass',
        freqStart: isReversed ? 480 : 1150,
        freqEnd: isReversed ? 1250 : 450,
        q: 2.0,
        gain: 0.16,
        duration: 0.28,
        delay: 0.02,
      });
    }

    /** Throttled cautionary ember crackle + alert ping when colliding with a charcoal draft. */
    playDraftWarning() {
      if (this._draftWarnCooldown > 0) return;
      this._draftWarnCooldown = 0.75;
      this._playNoise({ filterType: 'bandpass', freqStart: 1500, freqEnd: 700, q: 1.5, gain: 0.12, duration: 0.22 });
      this._playTone({ freqStart: 311.13, freqEnd: 277.18, type: 'triangle', gain: 0.08, duration: 0.16 });
    }

    /** Gentle pulse when entering excessive tension without spamming frames. */
    playTensionWarning() {
      if (this._excessWarnCooldown > 0) return;
      this._excessWarnCooldown = 0.6;
      this._playTone({ freqStart: 466.16, freqEnd: 523.25, type: 'sine', gain: 0.06, duration: 0.1 });
    }

    /** Forged bronze chord progression on level completion. */
    playLevelComplete(level = 1) {
      this._stopWindingLoop();
      const notes = level >= 5 ? [293.66, 369.99, 440.0, 587.33, 880.0] : [293.66, 369.99, 440.0, 587.33];
      notes.forEach((freq, idx) => {
        this._playTone({
          freqStart: freq,
          type: 'triangle',
          gain: 0.14,
          duration: 0.34,
          delay: idx * 0.08,
        });
      });
    }

    /** Descending coal-quench failure cadence on level failure. */
    playLevelFailed() {
      this._stopWindingLoop();
      this._playNoise({ filterType: 'lowpass', freqStart: 900, freqEnd: 220, gain: 0.14, duration: 0.4 });
      [261.63, 220.0, 174.61, 146.83].forEach((freq, idx) => {
        this._playTone({
          freqStart: freq,
          type: 'triangle',
          gain: 0.14,
          duration: 0.26,
          delay: idx * 0.11,
        });
      });
    }

    /** Celebratory Grand Victory fanfare after conquering Level 5. */
    playGrandVictory() {
      this._stopWindingLoop();
      [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66].forEach((freq, idx) => {
        this._playTone({
          freqStart: freq,
          type: 'triangle',
          gain: 0.15,
          duration: 0.48,
          delay: idx * 0.09,
        });
      });
    }
  }

  EmberBobbin.ForgeAudio = ForgeAudio;
})(window);
