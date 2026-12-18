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
   * Manages thread spool supply, per-level capacity configuration (levels 1..5),
   * depletion animation state, and empty-spool winding guards.
   */
  class ThreadSpoolSystem {
    /**
     * @param {object} spoolConfig
     * @param {{ level?: number, capacity?: number }} [options]
     */
    constructor(spoolConfig, options = {}) {
      this.config = spoolConfig;
      this.levelCapacities = spoolConfig.LEVEL_CAPACITIES;
      this.consumptionPerWrap = spoolConfig.CONSUMPTION_PER_WRAP;
      this.lowThresholdRatio = spoolConfig.LOW_THRESHOLD_RATIO;

      this.level = 1;
      this.maxCapacity = this.levelCapacities[1];
      this.remainingThread = this.maxCapacity;
      this.visualRemaining = this.maxCapacity;

      // Depletion & feedback animation state
      this.isDepleting = false;
      this.depletionPulse = 0;
      this.emptyAlertTimer = 0;
      this.drainParticles = [];

      this.configureForLevel(options.level || 1, options.capacity);
    }

    /**
     * Returns configured capacity for a level (1..5).
     * @param {number} level
     * @returns {number}
     */
    getCapacityForLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      return this.levelCapacities[clamped] || this.levelCapacities[1];
    }

    /**
     * Configures spool capacity for a target level (1..5) or custom override.
     * @param {number} level
     * @param {number} [customCapacity]
     */
    configureForLevel(level, customCapacity) {
      const clampedLevel = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      const capacity =
        typeof customCapacity === 'number' && Number.isFinite(customCapacity) && customCapacity > 0
          ? customCapacity
          : this.getCapacityForLevel(clampedLevel);

      this.level = clampedLevel;
      this.maxCapacity = capacity;
      this.consumptionPerWrap =
        (this.config.LEVEL_CONSUMPTION && this.config.LEVEL_CONSUMPTION[clampedLevel]) ||
        this.config.CONSUMPTION_PER_WRAP;
      this.reset();
    }

    /**
     * Refills spool supply to full capacity and clears transient alerts.
     */
    reset() {
      this.remainingThread = this.maxCapacity;
      this.visualRemaining = this.maxCapacity;
      this.isDepleting = false;
      this.depletionPulse = 0;
      this.emptyAlertTimer = 0;
      this.drainParticles = [];
    }

    /**
     * @returns {boolean}
     */
    isEmpty() {
      return this.remainingThread <= 0.0001;
    }

    /**
     * @returns {boolean}
     */
    isLow() {
      return !this.isEmpty() && this.getRatio() <= this.lowThresholdRatio;
    }

    /**
     * @returns {boolean}
     */
    canWind() {
      return !this.isEmpty();
    }

    /**
     * @returns {number} Normalized supply in [0, 1].
     */
    getRatio() {
      if (this.maxCapacity <= 0) return 0;
      return clamp(this.remainingThread / this.maxCapacity, 0, 1);
    }

    /**
     * @returns {number} Smoothly interpolated supply ratio in [0, 1] for animations.
     */
    getVisualRatio() {
      if (this.maxCapacity <= 0) return 0;
      return clamp(this.visualRemaining / this.maxCapacity, 0, 1);
    }

    /**
     * @returns {'EMPTY' | 'LOW' | 'ACTIVE' | 'FULL' | 'READY'}
     */
    getStatus() {
      if (this.isEmpty()) return 'EMPTY';
      if (this.isLow()) return 'LOW';
      if (this.isDepleting) return 'ACTIVE';
      if (this.getRatio() >= 0.999) return 'FULL';
      return 'READY';
    }

    /**
     * Consumes thread supply during active winding.
     * @param {number} amount Thread units to consume.
     * @returns {{ consumed: number, empty: boolean, justEmptied: boolean }}
     */
    consume(amount) {
      if (!Number.isFinite(amount) || amount <= 0 || this.isEmpty()) {
        return {
          consumed: 0,
          empty: this.isEmpty(),
          justEmptied: false,
        };
      }

      const prevRemaining = this.remainingThread;
      this.remainingThread = Math.max(0, prevRemaining - amount);
      const consumed = prevRemaining - this.remainingThread;
      const justEmptied = prevRemaining > 0 && this.isEmpty();

      if (justEmptied) {
        this.emptyAlertTimer = 0.9;
      }

      return {
        consumed,
        empty: this.isEmpty(),
        justEmptied,
      };
    }

    /**
     * Triggers visual alert feedback when the player attempts to wind an empty spool.
     */
    notifyEmptyAttempt() {
      this.emptyAlertTimer = 0.75;
    }

    /**
     * Spawns a subtle depletion spark/filament fleck when thread unwinds from a spool.
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     */
    emitDrainSpark(x, y, radius) {
      if (this.drainParticles.length >= 18) return;
      const angle = Math.random() * Math.PI * 2;
      const speed = 18 + Math.random() * 26;
      this.drainParticles.push({
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        vx: Math.cos(angle) * speed * 0.5,
        vy: -14 - Math.random() * 22,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.65,
        size: 1.3 + Math.random() * 1.4,
      });
    }

    /**
     * Advances spool depletion animations, visual smoothing, and drain sparks.
     * @param {number} dt
     * @param {boolean} isDepleting
     */
    update(dt, isDepleting) {
      this.isDepleting = Boolean(isDepleting) && !this.isEmpty();

      // Smoothly animate visualRemaining toward remainingThread
      const lerpRate = this.isDepleting ? 12 : 8;
      this.visualRemaining +=
        (this.remainingThread - this.visualRemaining) * Math.min(1, dt * lerpRate);
      if (this.isEmpty() && this.visualRemaining < 0.05) {
        this.visualRemaining = 0;
      }

      const targetPulse = this.isDepleting ? 1 : 0;
      this.depletionPulse += (targetPulse - this.depletionPulse) * Math.min(1, dt * 10);

      if (this.emptyAlertTimer > 0) {
        this.emptyAlertTimer = Math.max(0, this.emptyAlertTimer - dt);
      }

      for (let i = this.drainParticles.length - 1; i >= 0; i--) {
        const p = this.drainParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.drainParticles.splice(i, 1);
        }
      }
    }

    /**
     * Renders unwinding depletion sparks emitted from active spools.
     * @param {CanvasRenderingContext2D} ctx
     */
    renderParticles(ctx) {
      if (this.drainParticles.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.drainParticles) {
        const alpha = clamp(p.life / p.maxLife, 0, 1) * 0.85;
        ctx.fillStyle = `rgba(255, 196, 92, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Returns a serializable snapshot of spool supply and status.
     * @returns {object}
     */
    getState() {
      return {
        level: this.level,
        maxCapacity: this.maxCapacity,
        remainingThread: this.remainingThread,
        visualRemaining: this.visualRemaining,
        ratio: this.getRatio(),
        visualRatio: this.getVisualRatio(),
        status: this.getStatus(),
        isEmpty: this.isEmpty(),
        isLow: this.isLow(),
        isDepleting: this.isDepleting,
      };
    }
  }

  EmberBobbin.ThreadSpoolSystem = ThreadSpoolSystem;
})(window);
