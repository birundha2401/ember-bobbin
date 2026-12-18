(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Returns a random float in [min, max).
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  /**
   * Manages ambient rising embers, glowing hearth sparks, drifting ash,
   * and burst particles triggered by UI interactions.
   */
  class EmberSystem {
    /**
     * @param {object} config
     */
    constructor(config) {
      this.width = config.LOGICAL_WIDTH;
      this.height = config.LOGICAL_HEIGHT;
      this.palette = config.PALETTE;
      this.counts = config.EMBERS;

      this.backEmbers = [];
      this.frontEmbers = [];
      this.ashMotes = [];
      this.burstSparks = [];

      this._populate();
    }

    /**
     * Seeds initial particles distributed vertically so the first frame is alive.
     */
    _populate() {
      for (let i = 0; i < this.counts.BACKGROUND_COUNT; i++) {
        this.backEmbers.push(this._createEmber('back', true));
      }
      for (let i = 0; i < this.counts.FOREGROUND_COUNT; i++) {
        this.frontEmbers.push(this._createEmber('front', true));
      }
      for (let i = 0; i < this.counts.ASH_COUNT; i++) {
        this.ashMotes.push(this._createAsh(true));
      }
    }

    /**
     * Creates a single rising ember particle.
     * @param {'back' | 'front'} layer
     * @param {boolean} randomY
     * @returns {object}
     */
    _createEmber(layer, randomY = false) {
      const isFront = layer === 'front';
      const heat = Math.random();
      return {
        layer,
        x: randRange(-20, this.width + 20),
        y: randomY ? randRange(0, this.height) : this.height + randRange(8, 60),
        vx: randRange(-14, 18),
        vy: isFront ? randRange(-135, -70) : randRange(-65, -26),
        radius: isFront ? randRange(1.4, 3.1) : randRange(1.8, 4.6),
        alpha: isFront ? randRange(0.55, 0.95) : randRange(0.2, 0.55),
        heat,
        wobbleFreq: randRange(1.2, 3.4),
        wobbleAmp: randRange(10, 34),
        phase: randRange(0, Math.PI * 2),
        flickerSpeed: randRange(4, 11),
      };
    }

    /**
     * Creates a slow drifting dark ash flake.
     * @param {boolean} randomY
     * @returns {object}
     */
    _createAsh(randomY = false) {
      return {
        x: randRange(0, this.width),
        y: randomY ? randRange(0, this.height) : this.height + randRange(10, 40),
        vx: randRange(-12, 16),
        vy: randRange(-28, -12),
        size: randRange(1.2, 2.8),
        alpha: randRange(0.14, 0.34),
        phase: randRange(0, Math.PI * 2),
        rotation: randRange(0, Math.PI * 2),
        rotSpeed: randRange(-1.4, 1.4),
      };
    }

    /**
     * Emits a short radial shower of hot sparks (e.g. on button click).
     * @param {number} x
     * @param {number} y
     * @param {number} [count=24]
     */
    emitBurst(x, y, count = 24) {
      const maxBursts = 120;
      for (let i = 0; i < count; i++) {
        if (this.burstSparks.length >= maxBursts) {
          this.burstSparks.shift();
        }
        const angle = randRange(-Math.PI, 0) + randRange(-0.45, 0.45);
        const speed = randRange(90, 320);
        const life = randRange(0.35, 0.85);
        this.burstSparks.push({
          x: x + randRange(-80, 80),
          y: y + randRange(-16, 16),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          life,
          maxLife: life,
          radius: randRange(1.3, 2.7),
        });
      }
    }

    /**
     * Advances all particle layers.
     * @param {number} dt Delta time in seconds.
     * @param {number} elapsed Total elapsed time in seconds.
     */
    update(dt, elapsed) {
      this._updateEmberList(this.backEmbers, 'back', dt, elapsed);
      this._updateEmberList(this.frontEmbers, 'front', dt, elapsed);

      for (let i = 0; i < this.ashMotes.length; i++) {
        const ash = this.ashMotes[i];
        ash.x += (ash.vx + Math.sin(elapsed * 0.9 + ash.phase) * 14) * dt;
        ash.y += ash.vy * dt;
        ash.rotation += ash.rotSpeed * dt;

        if (ash.y < -20 || ash.x < -40 || ash.x > this.width + 40) {
          this.ashMotes[i] = this._createAsh(false);
        }
      }

      for (let i = this.burstSparks.length - 1; i >= 0; i--) {
        const spark = this.burstSparks[i];
        spark.vy += 260 * dt;
        spark.vx *= 1 - 1.2 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.life -= dt;

        if (spark.life <= 0) {
          this.burstSparks.splice(i, 1);
        }
      }
    }

    /**
     * @param {Array<object>} list
     * @param {'back' | 'front'} layer
     * @param {number} dt
     * @param {number} elapsed
     */
    _updateEmberList(list, layer, dt, elapsed) {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const sway = Math.sin(elapsed * p.wobbleFreq + p.phase) * p.wobbleAmp;
        p.x += (p.vx + sway) * dt;
        p.y += p.vy * dt;

        if (p.y < -30 || p.x < -50 || p.x > this.width + 50) {
          list[i] = this._createEmber(layer, false);
        }
      }
    }

    /**
     * Renders background ash and soft deep-field embers.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     * @param {number} [alphaScale=1]
     */
    renderBackground(ctx, elapsed, alphaScale = 1) {
      ctx.save();
      for (const ash of this.ashMotes) {
        ctx.save();
        ctx.translate(ash.x, ash.y);
        ctx.rotate(ash.rotation);
        ctx.fillStyle = `rgba(110, 92, 82, ${(ash.alpha * alphaScale).toFixed(3)})`;
        ctx.fillRect(-ash.size * 0.5, -ash.size * 0.35, ash.size, ash.size * 0.7);
        ctx.restore();
      }
      ctx.restore();

      this._renderEmberLayer(ctx, this.backEmbers, elapsed, false, alphaScale);
    }

    /**
     * Renders bright foreground sparks and active click-burst sparks.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     * @param {number} [alphaScale=1]
     */
    renderForeground(ctx, elapsed, alphaScale = 1) {
      this._renderEmberLayer(ctx, this.frontEmbers, elapsed, true, alphaScale);

      if (this.burstSparks.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const spark of this.burstSparks) {
        const ratio = Math.max(0, spark.life / spark.maxLife);
        ctx.strokeStyle = `rgba(255, 165, 58, ${(ratio * 0.9).toFixed(3)})`;
        ctx.lineWidth = spark.radius;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(spark.x, spark.y);
        ctx.lineTo(spark.x - spark.vx * 0.032, spark.y - spark.vy * 0.032);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 240, 185, ${ratio.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Renders a layer of glowing embers using additive blending.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<object>} list
     * @param {number} elapsed
     * @param {boolean} withTrail
     * @param {number} [alphaScale=1]
     */
    _renderEmberLayer(ctx, list, elapsed, withTrail, alphaScale = 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const p of list) {
        const heightFade = Math.min(1, Math.max(0, p.y / (this.height * 0.25)));
        const flicker = 0.72 + 0.28 * Math.sin(elapsed * p.flickerSpeed + p.phase);
        const alpha = p.alpha * flicker * heightFade * alphaScale;
        if (alpha <= 0.01) continue;

        const glowRadius = p.radius * (withTrail ? 3.4 : 4.2);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius);

        if (p.heat > 0.65) {
          grad.addColorStop(0, `rgba(255, 238, 178, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(255, 146, 38, ${(alpha * 0.72).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 65, 12, 0)');
        } else {
          grad.addColorStop(0, `rgba(255, 175, 74, ${(alpha * 0.95).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(235, 68, 16, ${(alpha * 0.55).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(140, 20, 4, 0)');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        if (withTrail) {
          ctx.strokeStyle = `rgba(255, 165, 64, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, p.radius * 0.65);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  EmberBobbin.EmberSystem = EmberSystem;
})(window);
