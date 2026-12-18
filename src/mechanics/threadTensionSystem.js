(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Clamps a numeric value to [min, max].
   * @param {number} value
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Manages thread tension build-up during winding, safe tension range,
   * excessive tension penalties, thread snapping at the limit, and recovery,
   * configurable for all five levels.
   */
  class ThreadTensionSystem {
    /**
     * @param {object} tensionConfig
     * @param {{ level?: number, overrides?: object }} [options]
     */
    constructor(tensionConfig, options = {}) {
      this.config = tensionConfig;
      this.levelSettings = tensionConfig.LEVEL_SETTINGS;

      this.level = 1;
      this.settings = { ...this.levelSettings[1] };
      this.tension = this.settings.baseTension;

      this.isSnapped = false;
      this.snapRecoveryTimer = 0;
      this.snapCount = 0;
      this.excessiveDuration = 0;
      this.penaltyEvents = 0;
      this._wasExcessive = false;
      this.snapSparks = [];

      this.configureForLevel(options.level || 1, options.overrides);
    }

    /**
     * Returns a copy of tension settings for a level (1..5).
     * @param {number} level
     * @returns {object}
     */
    getSettingsForLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      return { ...(this.levelSettings[clamped] || this.levelSettings[1]) };
    }

    /**
     * Configures tension parameters for a target level (1..5) with optional overrides.
     * @param {number} level
     * @param {object} [overrides]
     */
    configureForLevel(level, overrides) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      this.level = clamped;
      this.settings = {
        ...this.getSettingsForLevel(clamped),
        ...(overrides && typeof overrides === 'object' ? overrides : {}),
      };
      this.reset();
    }

    /**
     * Resets tension to baseline and clears snap/penalty counters.
     */
    reset() {
      this.tension = this.settings.baseTension;
      this.isSnapped = false;
      this.snapRecoveryTimer = 0;
      this.snapCount = 0;
      this.excessiveDuration = 0;
      this.penaltyEvents = 0;
      this._wasExcessive = false;
      this.snapSparks = [];
    }

    /**
     * @returns {boolean} True if tension is within [safeMin, safeMax].
     */
    isInSafeRange() {
      return !this.isSnapped && this.tension >= this.settings.safeMin && this.tension <= this.settings.safeMax;
    }

    /**
     * @returns {boolean} True if tension exceeds safeMax without having snapped yet.
     */
    isExcessive() {
      return !this.isSnapped && this.tension > this.settings.safeMax;
    }

    /**
     * @returns {boolean} True if thread is intact and ready to wind.
     */
    canWind() {
      return !this.isSnapped;
    }

    /**
     * Returns winding efficiency multiplier and spool wear multiplier based on current tension zone.
     * @returns {{ speedScale: number, wearScale: number, penalized: boolean }}
     */
    getModifiers() {
      if (this.isSnapped) {
        return { speedScale: 0, wearScale: 0, penalized: true };
      }
      if (this.isExcessive()) {
        return {
          speedScale: this.settings.excessSpeedScale,
          wearScale: this.settings.excessWearScale,
          penalized: true,
        };
      }
      return { speedScale: 1, wearScale: 1, penalized: false };
    }

    /**
     * Returns current zone status for HUD display.
     * @returns {'SNAPPED' | 'EXCESS' | 'SAFE' | 'SLACK' | 'NONE'}
     */
    getStatus(isSpoolEmpty = false) {
      if (this.isSnapped) return 'SNAPPED';
      if (isSpoolEmpty) return 'NONE';
      if (this.isExcessive()) return 'EXCESS';
      if (this.isInSafeRange()) return 'SAFE';
      return 'SLACK';
    }

    /**
     * Returns normalized [0, 1] recovery progress while re-threading after a snap.
     * @returns {number}
     */
    getRecoveryProgress() {
      if (!this.isSnapped || this.settings.snapCooldown <= 0) return 1;
      return clamp(1 - this.snapRecoveryTimer / this.settings.snapCooldown, 0, 1);
    }

    /**
     * Triggers a thread snap, emits sparks, and initiates recovery cooldown.
     * @param {number} [snapX]
     * @param {number} [snapY]
     */
    triggerSnap(snapX = 640, snapY = 364) {
      if (this.isSnapped) return;
      this.isSnapped = true;
      this.tension = 0;
      this.snapCount += 1;
      this.snapRecoveryTimer = this.settings.snapCooldown;
      this._wasExcessive = false;
      this._emitSnapBurst(snapX, snapY);
    }

    /**
     * Emits radial snap sparks when thread exceeds its limit.
     * @param {number} x
     * @param {number} y
     */
    _emitSnapBurst(x, y) {
      const maxSparks = 54;
      for (let i = 0; i < 18; i++) {
        if (this.snapSparks.length >= maxSparks) {
          this.snapSparks.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const speed = 55 + Math.random() * 145;
        this.snapSparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          radius: 1.5 + Math.random() * 1.8,
        });
      }
    }

    /**
     * Updates tension build-up, excessive tension penalties, snapping, and recovery.
     * @param {number} dt
     * @param {{
     *   isWinding: boolean,
     *   dragStep?: number,
     *   isSpoolEmpty?: boolean,
     *   snapCenterX?: number,
     *   snapCenterY?: number
     * }} input
     * @returns {{ snappedNow: boolean, recoveredNow: boolean, penalized: boolean }}
     */
    update(dt, input) {
      const {
        isWinding = false,
        dragStep = 0,
        isSpoolEmpty = false,
        snapCenterX = 640,
        snapCenterY = 364,
      } = input || {};

      // Advance snap sparks
      for (let i = this.snapSparks.length - 1; i >= 0; i--) {
        const s = this.snapSparks[i];
        s.vy += 240 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) {
          this.snapSparks.splice(i, 1);
        }
      }

      let snappedNow = false;
      let recoveredNow = false;

      if (this.isSnapped) {
        this.tension = 0;
        if (!isSpoolEmpty) {
          this.snapRecoveryTimer = Math.max(0, this.snapRecoveryTimer - dt);
          if (this.snapRecoveryTimer === 0) {
            this.isSnapped = false;
            this.tension = this.settings.baseTension;
            recoveredNow = true;
          }
        }
        return { snappedNow, recoveredNow, penalized: true };
      }

      if (isSpoolEmpty) {
        this.tension = Math.max(0, this.tension - this.settings.coolRate * 2 * dt);
        this._wasExcessive = false;
        return { snappedNow, recoveredNow, penalized: false };
      }

      if (isWinding) {
        const dragBoost = dragStep > 0 ? dragStep * this.settings.dragMultiplier : 0;
        this.tension += this.settings.riseRate * dt + dragBoost;
      } else {
        // Recover smoothly back toward baseTension when player pauses winding
        const base = this.settings.baseTension;
        if (this.tension > base) {
          this.tension = Math.max(base, this.tension - this.settings.coolRate * dt);
        } else if (this.tension < base) {
          this.tension = Math.min(base, this.tension + this.settings.coolRate * dt);
        }
      }

      this.tension = clamp(this.tension, 0, 1);

      if (this.tension >= this.settings.snapLimit) {
        this.triggerSnap(snapCenterX, snapCenterY);
        snappedNow = true;
        return { snappedNow, recoveredNow, penalized: true };
      }

      const excessive = this.isExcessive();
      if (excessive) {
        this.excessiveDuration += dt;
        if (!this._wasExcessive) {
          this.penaltyEvents += 1;
        }
      }
      this._wasExcessive = excessive;

      return { snappedNow, recoveredNow, penalized: excessive };
    }

    /**
     * Renders snap burst sparks when the thread snaps.
     * @param {CanvasRenderingContext2D} ctx
     */
    renderParticles(ctx) {
      if (this.snapSparks.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.snapSparks) {
        const alpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle = `rgba(255, 130, 56, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Returns a serializable snapshot of thread tension state.
     * @param {boolean} [isSpoolEmpty=false]
     * @returns {object}
     */
    getState(isSpoolEmpty = false) {
      return {
        level: this.level,
        tension: this.tension,
        status: this.getStatus(isSpoolEmpty),
        safeMin: this.settings.safeMin,
        safeMax: this.settings.safeMax,
        snapLimit: this.settings.snapLimit,
        isInSafeRange: this.isInSafeRange(),
        isExcessive: this.isExcessive(),
        isSnapped: this.isSnapped,
        snapRecoveryTimer: this.snapRecoveryTimer,
        recoveryProgress: this.getRecoveryProgress(),
        snapCount: this.snapCount,
        excessiveDuration: this.excessiveDuration,
        penaltyEvents: this.penaltyEvents,
      };
    }
  }

  EmberBobbin.ThreadTensionSystem = ThreadTensionSystem;
})(window);
