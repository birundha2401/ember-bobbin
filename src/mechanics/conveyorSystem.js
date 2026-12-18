(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Supported conveyor belt movement vectors and opposite directions.
   */
  const ConveyorDirections = Object.freeze({
    right: Object.freeze({ id: 'right', dx: 1, dy: 0, opposite: 'left', horizontal: true }),
    left: Object.freeze({ id: 'left', dx: -1, dy: 0, opposite: 'right', horizontal: true }),
    down: Object.freeze({ id: 'down', dx: 0, dy: 1, opposite: 'up', horizontal: false }),
    up: Object.freeze({ id: 'up', dx: 0, dy: -1, opposite: 'down', horizontal: false }),
  });

  /**
   * Axis-aligned bounding box overlap test.
   * @param {{ x: number, y: number, width: number, height: number }} a
   * @param {{ x: number, y: number, width: number, height: number }} b
   * @returns {boolean}
   */
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  /**
   * Circle vs axis-aligned rectangle intersection test.
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {{ x: number, y: number, width: number, height: number }} rect
   * @returns {boolean}
   */
  function circleIntersectsRect(cx, cy, radius, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= radius * radius;
  }

  /**
   * Wind-driven conveyor system surrounding the bobbin workbay.
   * Supports multiple conveyor directions, moving thread components,
   * collision detection, and reversal every third activation across levels 1..5.
   */
  class ConveyorSystem {
    /**
     * @param {object} config
     * @param {{ level?: number, overrides?: object }} [options]
     */
    constructor(config, options = {}) {
      this.config = config;
      this.conveyorCfg = config.CONVEYOR;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.playableArea = config.PLAYABLE_AREA;

      this.level = 1;
      this.settings = { ...this.conveyorCfg.LEVEL_SETTINGS[1] };
      this.reversalEnabled = false;
      this.reversalInterval = this.conveyorCfg.REVERSAL_INTERVAL;

      this.conveyors = [];
      this.components = [];
      this.activeCollisions = [];
      this.collisionCount = 0;

      this.totalActivations = 0;
      this.activationsSinceReversal = 0;
      this.activationCount = 0;
      this.reversalCount = 0;
      this.isReversed = false;
      this.reversalFlashTimer = 0;
      this.reversalAnimDuration = 0.36;
      this.windGustParticles = [];

      this.configureForLevel(options.level || 1, options.overrides);
    }

    /**
     * Returns level conveyor settings (1..5).
     * @param {number} level
     * @returns {object}
     */
    getSettingsForLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      const preset = this.conveyorCfg.LEVEL_SETTINGS[clamped] || this.conveyorCfg.LEVEL_SETTINGS[1];
      return {
        ...preset,
        tracks: [...preset.tracks],
      };
    }

    /**
     * Configures conveyor lanes, speeds, and thread components for a level (1..5).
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
      this.reversalEnabled =
        typeof this.settings.reversalEnabled === 'boolean'
          ? this.settings.reversalEnabled
          : clamped > 1;
      this.reversalInterval = this.reversalEnabled
        ? Math.max(1, Math.floor(this.settings.reversalInterval || 3))
        : 0;
      this.reset();
    }

    /**
     * Resets conveyor directions, thread components, collision counters, and activation counter.
     */
    reset() {
      this.totalActivations = 0;
      this.activationsSinceReversal = 0;
      this.activationCount = 0;
      this.reversalCount = 0;
      this.isReversed = false;
      this.reversalFlashTimer = 0;
      this.activeCollisions = [];
      this.collisionCount = 0;
      this.windGustParticles = [];

      this.conveyors = [];
      this.components = [];

      const trackIds = this.settings.tracks || ['upper', 'lower'];
      for (const trackId of trackIds) {
        const template = this.conveyorCfg.TRACK_TEMPLATES[trackId];
        if (!template) continue;

        const conveyor = this.addConveyor({
          ...template,
          adjacentToBobbin: true,
          speed: this.settings.speed,
        });

        const count = Math.max(1, this.settings.componentsPerTrack || 2);
        this._populateConveyorComponents(conveyor, count);
      }
    }

    /**
     * Adds a conveyor belt track to the system.
     * @param {{
     *   id: string,
     *   x: number,
     *   y: number,
     *   width: number,
     *   height: number,
     *   direction: 'right' | 'left' | 'up' | 'down',
     *   adjacentToBobbin?: boolean,
     *   speed?: number
     * }} spec
     * @returns {object}
     */
    addConveyor(spec) {
      const dir = ConveyorDirections[spec.direction] || ConveyorDirections.right;
      const conveyor = {
        id: spec.id,
        x: spec.x,
        y: spec.y,
        width: spec.width,
        height: spec.height,
        adjacentToBobbin: spec.adjacentToBobbin !== false,
        baseDirection: dir.id,
        direction: dir.id,
        previousDirection: dir.id,
        speed: typeof spec.speed === 'number' ? spec.speed : this.settings.speed,
        beltOffset: 0,
        pulleyAngle: 0,
        reversalAnimProgress: 1,
        directionRamp: 1,
      };
      this.conveyors.push(conveyor);
      return conveyor;
    }

    /**
     * Sets a conveyor's direction explicitly if valid.
     * @param {string} conveyorId
     * @param {'right' | 'left' | 'up' | 'down'} direction
     * @returns {boolean}
     */
    setConveyorDirection(conveyorId, direction) {
      const dir = ConveyorDirections[direction];
      const conveyor = this.conveyors.find((c) => c.id === conveyorId);
      if (!dir || !conveyor) return false;
      conveyor.direction = dir.id;
      return true;
    }

    /**
     * Seeds evenly spaced thread components on a conveyor track.
     * @param {object} conveyor
     * @param {number} count
     */
    _populateConveyorComponents(conveyor, count) {
      const types = this.conveyorCfg.COMPONENT_TYPES;
      const dir = ConveyorDirections[conveyor.direction];
      const span = dir.horizontal ? conveyor.width : conveyor.height;
      const usableSpan = Math.max(40, span - 36);

      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const offsetAlong = 18 + t * usableSpan;
        const x = dir.horizontal ? conveyor.x + offsetAlong : conveyor.x + conveyor.width * 0.5;
        const y = dir.horizontal ? conveyor.y + conveyor.height * 0.5 : conveyor.y + offsetAlong;

        // Slight speed variation on higher levels to exercise component collision detection
        const speedFactor = this.level >= 4 && i % 2 === 1 ? 1.18 : 1;

        this.spawnComponent({
          conveyorId: conveyor.id,
          type: types[(i + this.conveyors.length) % types.length],
          x,
          y,
          radius: 8.5,
          speedFactor,
        });
      }
    }

    /**
     * Spawns a thread component riding on a conveyor.
     * @param {{
     *   conveyorId: string,
     *   type?: string,
     *   x: number,
     *   y: number,
     *   radius?: number,
     *   speedFactor?: number
     * }} spec
     * @returns {object | null}
     */
    spawnComponent(spec) {
      const conveyor = this.conveyors.find((c) => c.id === spec.conveyorId);
      if (!conveyor) return null;

      const r = spec.radius || 8.5;
      const component = {
        id: `${conveyor.id}-comp-${this.components.length + 1}`,
        conveyorId: conveyor.id,
        type: spec.type || 'spool-bit',
        x: spec.x,
        y: spec.y,
        radius: r,
        width: r * 2,
        height: r * 2,
        speedFactor: spec.speedFactor || 1,
        vx: 0,
        vy: 0,
        colliding: false,
        collisionTimer: 0,
        rotation: 0,
      };
      this.components.push(component);
      return component;
    }

    /**
     * Tracks a valid bobbin activation, triggers conveyor reversal after every
     * third activation, and resets the cycle activation counter cleanly.
     * @returns {{
     *   totalActivations: number,
     *   activationCount: number,
     *   activationsSinceReversal: number,
     *   reversedNow: boolean,
     *   isReversed: boolean,
     *   activationsRemaining: number
     * }}
     */
    registerActivation() {
      this.totalActivations += 1;
      this.activationCount = this.totalActivations;

      if (!this.reversalEnabled || this.reversalInterval <= 0) {
        return {
          totalActivations: this.totalActivations,
          activationCount: this.activationCount,
          activationsSinceReversal: 0,
          reversedNow: false,
          isReversed: false,
          activationsRemaining: 0,
        };
      }

      this.activationsSinceReversal += 1;

      const reversedNow = this.activationsSinceReversal >= this.reversalInterval;
      if (reversedNow) {
        this.activationsSinceReversal = 0;
        this.triggerReversal();
      }

      return {
        totalActivations: this.totalActivations,
        activationCount: this.activationCount,
        activationsSinceReversal: this.activationsSinceReversal,
        reversedNow,
        isReversed: this.isReversed,
        activationsRemaining: this.getActivationsUntilReversal(),
      };
    }

    /**
     * Reverses all adjacent conveyor directions (right <-> left, up <-> down)
     * and initiates smooth animated direction transitions when reversal is enabled.
     */
    triggerReversal() {
      if (!this.reversalEnabled) return;
      this.isReversed = !this.isReversed;
      this.reversalCount += 1;
      this.reversalFlashTimer = 1.05;

      for (const conveyor of this.conveyors) {
        if (!conveyor.adjacentToBobbin) continue;

        const dir = ConveyorDirections[conveyor.direction] || ConveyorDirections.right;
        conveyor.previousDirection = dir.id;
        conveyor.direction = dir.opposite;
        conveyor.reversalAnimProgress = 0;
        conveyor.directionRamp = -1;

        this._emitWindGust(conveyor);
      }
    }

    /**
     * Emits subtle bellows-wind ember streaks along a reversed conveyor track.
     * @param {object} conveyor
     */
    _emitWindGust(conveyor) {
      const dir = ConveyorDirections[conveyor.direction] || ConveyorDirections.right;
      for (let i = 0; i < 6; i++) {
        const px = conveyor.x + Math.random() * conveyor.width;
        const py = conveyor.y + Math.random() * conveyor.height;
        const speed = 95 + Math.random() * 80;
        this.windGustParticles.push({
          x: px,
          y: py,
          vx: dir.dx * speed,
          vy: dir.dy * speed,
          life: 0.35 + Math.random() * 0.2,
          maxLife: 0.55,
          length: 10 + Math.random() * 10,
        });
      }
    }

    /**
     * @returns {number} Number of valid activations remaining until next reversal (0 if disabled).
     */
    getActivationsUntilReversal() {
      if (!this.reversalEnabled || this.reversalInterval <= 0) return 0;
      return Math.max(1, this.reversalInterval - this.activationsSinceReversal);
    }

    /**
     * Returns the axis-aligned bounding box of a thread component.
     * @param {object} comp
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    getComponentBounds(comp) {
      return {
        x: comp.x - comp.radius,
        y: comp.y - comp.radius,
        width: comp.width,
        height: comp.height,
      };
    }

    /**
     * Checks collision between all moving thread components and an external circle.
     * @param {number} cx
     * @param {number} cy
     * @param {number} radius
     * @returns {Array<object>} Colliding thread components.
     */
    checkCircleCollisions(cx, cy, radius) {
      const hits = [];
      for (const comp of this.components) {
        const dx = comp.x - cx;
        const dy = comp.y - cy;
        const minDist = comp.radius + radius;
        if (dx * dx + dy * dy <= minDist * minDist) {
          hits.push(comp);
        }
      }
      return hits;
    }

    /**
     * Checks collision between all moving thread components and an external rectangle.
     * @param {{ x: number, y: number, width: number, height: number }} rect
     * @returns {Array<object>} Colliding thread components.
     */
    checkRectCollisions(rect) {
      const hits = [];
      for (const comp of this.components) {
        if (circleIntersectsRect(comp.x, comp.y, comp.radius, rect)) {
          hits.push(comp);
        }
      }
      return hits;
    }

    /**
     * Checks whether any moving thread components overlap an external bounding box
     * or collide with each other, returning active collision pairs.
     * @returns {Array<{ a: object, b: object, kind: string }>}
     */
    detectCollisions() {
      const collisions = [];
      for (const comp of this.components) {
        comp.colliding = false;
      }

      // 1. Component-to-component collision detection & separation
      for (let i = 0; i < this.components.length; i++) {
        const a = this.components[i];
        const boxA = this.getComponentBounds(a);

        for (let j = i + 1; j < this.components.length; j++) {
          const b = this.components[j];
          const boxB = this.getComponentBounds(b);

          if (!rectsOverlap(boxA, boxB)) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.radius + b.radius;

          if (dist < minDist) {
            const overlap = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;

            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            a.colliding = true;
            b.colliding = true;
            a.collisionTimer = 0.35;
            b.collisionTimer = 0.35;

            collisions.push({ a, b, kind: 'component' });
          }
        }
      }

      // 2. Boundary / track-end collision check against playable area walls
      const pa = this.playableArea;
      for (const comp of this.components) {
        const hitBoundary =
          comp.x - comp.radius < pa.x ||
          comp.x + comp.radius > pa.x + pa.width ||
          comp.y - comp.radius < pa.y ||
          comp.y + comp.radius > pa.y + pa.height;

        if (hitBoundary) {
          comp.colliding = true;
          comp.collisionTimer = 0.25;
          collisions.push({ a: comp, b: pa, kind: 'boundary' });
        }
      }

      this.activeCollisions = collisions;
      if (collisions.length > 0) {
        this.collisionCount += collisions.length;
      }
      return collisions;
    }

    /**
     * Advances wind-driven conveyors, moves thread components along conveyor directions,
     * and resolves collision detection.
     * @param {number} dt
     */
    update(dt) {
      if (this.reversalFlashTimer > 0) {
        this.reversalFlashTimer = Math.max(0, this.reversalFlashTimer - dt);
      }

      for (let i = this.windGustParticles.length - 1; i >= 0; i--) {
        const g = this.windGustParticles[i];
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.life -= dt;
        if (g.life <= 0) {
          this.windGustParticles.splice(i, 1);
        }
      }

      const conveyorById = new Map();
      for (const conveyor of this.conveyors) {
        conveyorById.set(conveyor.id, conveyor);

        if (conveyor.reversalAnimProgress < 1) {
          conveyor.reversalAnimProgress = Math.min(
            1,
            conveyor.reversalAnimProgress + dt / this.reversalAnimDuration
          );
          const t = conveyor.reversalAnimProgress;
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          conveyor.directionRamp = -1 + 2 * eased;
        } else {
          conveyor.directionRamp = 1;
        }

        const dir = ConveyorDirections[conveyor.direction] || ConveyorDirections.right;
        const moveDist = conveyor.speed * conveyor.directionRamp * dt;
        conveyor.beltOffset = (((conveyor.beltOffset + moveDist) % 24) + 24) % 24;
        conveyor.pulleyAngle += ((dir.dx || dir.dy) * moveDist) / 9;
      }

      for (const comp of this.components) {
        if (comp.collisionTimer > 0) {
          comp.collisionTimer = Math.max(0, comp.collisionTimer - dt);
        }

        const conveyor = conveyorById.get(comp.conveyorId);
        if (!conveyor) continue;

        const dir = ConveyorDirections[conveyor.direction] || ConveyorDirections.right;
        const speed = conveyor.speed * comp.speedFactor * conveyor.directionRamp;

        comp.vx = dir.dx * speed;
        comp.vy = dir.dy * speed;
        comp.x += comp.vx * dt;
        comp.y += comp.vy * dt;
        comp.rotation += ((dir.dx + dir.dy) * speed * dt) / comp.radius;

        // Wrap component smoothly along its conveyor track bounds
        const pad = 14;
        if (dir.horizontal) {
          const minX = conveyor.x + pad;
          const maxX = conveyor.x + conveyor.width - pad;
          if (comp.x > maxX) comp.x = minX + (comp.x - maxX);
          if (comp.x < minX) comp.x = maxX - (minX - comp.x);
          comp.y = conveyor.y + conveyor.height * 0.5;
        } else {
          const minY = conveyor.y + pad;
          const maxY = conveyor.y + conveyor.height - pad;
          if (comp.y > maxY) comp.y = minY + (comp.y - maxY);
          if (comp.y < minY) comp.y = maxY - (minY - comp.y);
          comp.x = conveyor.x + conveyor.width * 0.5;
        }
      }

      this.detectCollisions();
    }

    /**
     * Renders wind-driven conveyors, wind-gust reversal streaks, moving thread
     * components, and HUD reversal feedback.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      for (const conveyor of this.conveyors) {
        this._drawConveyor(ctx, conveyor, elapsed);
      }

      this._drawWindGustParticles(ctx);

      for (const comp of this.components) {
        this._drawThreadComponent(ctx, comp);
      }

      this._drawReversalHud(ctx, elapsed);
    }

    /**
     * Renders wind-gust ember streaks emitted during direction reversals.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawWindGustParticles(ctx) {
      if (this.windGustParticles.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const g of this.windGustParticles) {
        const ratio = Math.max(0, g.life / g.maxLife);
        const speed = Math.hypot(g.vx, g.vy) || 1;
        const nx = g.vx / speed;
        const ny = g.vy / speed;

        ctx.strokeStyle = `rgba(255, 198, 98, ${(ratio * 0.75).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(g.x - nx * g.length, g.y - ny * g.length);
        ctx.stroke();
      }
      ctx.restore();
    }

    /**
     * Draws an individual forged-iron wind-driven conveyor track with animated slats,
     * directional wind chevrons, and spinning end rollers.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} conveyor
     * @param {number} elapsed
     */
    _drawConveyor(ctx, conveyor, elapsed) {
      const { x, y, width, height, beltOffset, pulleyAngle } = conveyor;
      const dir = ConveyorDirections[conveyor.direction] || ConveyorDirections.right;
      const isFlash = this.reversalFlashTimer > 0;

      ctx.save();

      // Track casing
      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, x, y, width, height, 6);
      ctx.fillStyle = '#140e0c';
      ctx.fill();
      ctx.strokeStyle = isFlash
        ? `rgba(255, 178, 72, ${(0.55 + 0.35 * Math.sin(elapsed * 20)).toFixed(3)})`
        : this.isReversed
          ? 'rgba(255, 122, 54, 0.44)'
          : 'rgba(216, 155, 75, 0.28)';
      ctx.lineWidth = isFlash ? 1.8 : 1.2;
      ctx.stroke();

      // Moving wind-driven belt slats & directional chevrons clipped inside track
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3, y + 3, width - 6, height - 6);
      ctx.clip();

      const spacing = 24;
      const shift = dir.horizontal ? dir.dx * beltOffset : dir.dy * beltOffset;
      const span = dir.horizontal ? width : height;
      const wrapSpan = span + spacing * 2;

      ctx.strokeStyle = this.isReversed
        ? 'rgba(255, 134, 62, 0.36)'
        : 'rgba(216, 155, 75, 0.24)';
      ctx.lineWidth = 1.6;

      for (let pos = -spacing; pos <= span + spacing; pos += spacing) {
        const p = ((((pos + shift) % wrapSpan) + wrapSpan) % wrapSpan) - spacing;
        const flipScale = conveyor.directionRamp;
        if (dir.horizontal) {
          const cx = x + p;
          const cy = y + height * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx - dir.dx * 4 * flipScale, cy - 5);
          ctx.lineTo(cx + dir.dx * 3 * flipScale, cy);
          ctx.lineTo(cx - dir.dx * 4 * flipScale, cy + 5);
          ctx.stroke();
        } else {
          const cx = x + width * 0.5;
          const cy = y + p;
          ctx.beginPath();
          ctx.moveTo(cx - 5, cy - dir.dy * 4 * flipScale);
          ctx.lineTo(cx, cy + dir.dy * 3 * flipScale);
          ctx.lineTo(cx + 5, cy - dir.dy * 4 * flipScale);
          ctx.stroke();
        }
      }

      // Animated wind-gust sweep wave across track during direction reversal
      if (conveyor.reversalAnimProgress < 1) {
        const waveT = conveyor.reversalAnimProgress;
        const wavePos = dir.horizontal
          ? (dir.dx > 0 ? x + waveT * width : x + (1 - waveT) * width)
          : (dir.dy > 0 ? y + waveT * height : y + (1 - waveT) * height);
        const waveAlpha = Math.sin(waveT * Math.PI) * 0.55;

        ctx.fillStyle = `rgba(255, 214, 128, ${waveAlpha.toFixed(3)})`;
        if (dir.horizontal) {
          ctx.fillRect(wavePos - 14, y + 3, 28, height - 6);
        } else {
          ctx.fillRect(x + 3, wavePos - 14, width - 6, 28);
        }
      }
      ctx.restore();

      // End pulley rollers
      const rollerOffset = 9;
      const rollers = dir.horizontal
        ? [
            [x + rollerOffset, y + height * 0.5],
            [x + width - rollerOffset, y + height * 0.5],
          ]
        : [
            [x + width * 0.5, y + rollerOffset],
            [x + width * 0.5, y + height - rollerOffset],
          ];

      for (const [rx, ry] of rollers) {
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(pulleyAngle);
        ctx.fillStyle = '#2d2522';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.palette.bronzeRim;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 224, 175, 0.5)';
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    /**
     * Draws a moving thread component riding along a conveyor track.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} comp
     */
    _drawThreadComponent(ctx, comp) {
      const hasCollision = comp.colliding || comp.collisionTimer > 0;

      ctx.save();
      ctx.translate(comp.x, comp.y);

      if (hasCollision) {
        ctx.strokeStyle = 'rgba(255, 98, 56, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, comp.radius + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(comp.rotation);

      if (comp.type === 'shuttle') {
        EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, -8, -5.5, 16, 11, 3);
        ctx.fillStyle = '#473a34';
        ctx.fill();
        ctx.strokeStyle = this.palette.goldTrim;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = this.palette.emberHot;
        ctx.fillRect(-3.5, -2.5, 7, 5);
      } else if (comp.type === 'ember-eyelet') {
        ctx.fillStyle = '#332925';
        ctx.beginPath();
        ctx.arc(0, 0, comp.radius - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.palette.emberHot;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = this.palette.emberCore;
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Default: mini ember spool-bit
        ctx.fillStyle = '#e06b1e';
        ctx.beginPath();
        ctx.arc(0, 0, comp.radius - 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.palette.bronzeRim;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = this.palette.emberCore;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
      }

      ctx.restore();
    }

    /**
     * Renders the HUD conveyor reversal indicator with 3 activation pips,
     * current flow direction, countdown, and reversal flash feedback.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawReversalHud(ctx, elapsed) {
      const { x, y, width, height } = this.playableArea;
      const cx = x + width * 0.5;
      const panelW = 548;
      const panelH = 26;
      const panelX = cx - panelW * 0.5;
      const panelY = y + height - 56;

      const remaining = this.getActivationsUntilReversal();
      const isFlash = this.reversalFlashTimer > 0;
      const centerY = panelY + panelH * 0.5;

      ctx.save();

      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, panelX, panelY, panelW, panelH, 5);
      ctx.fillStyle = isFlash ? 'rgba(54, 24, 12, 0.94)' : 'rgba(16, 10, 8, 0.9)';
      ctx.fill();
      ctx.strokeStyle = isFlash
        ? `rgba(255, 198, 92, ${(0.7 + 0.3 * Math.sin(elapsed * 22)).toFixed(3)})`
        : this.isReversed
          ? 'rgba(255, 134, 62, 0.54)'
          : 'rgba(216, 155, 75, 0.28)';
      ctx.lineWidth = isFlash ? 1.6 : 1.1;
      ctx.stroke();

      // Left: Conveyor flow direction label
      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = this.isReversed ? this.palette.emberHot : this.palette.ivoryText;
      const dirLabel = this.isReversed ? '↺ COUNTER-FLOW' : '↻ STEADY FLOW';
      ctx.fillText(`CONVEYORS: ${dirLabel}`, panelX + 14, centerY + 0.5);

      // Center-left: Total conveyor activation counter shown on all five levels
      ctx.textAlign = 'center';
      ctx.fillStyle = this.palette.goldTrim;
      const actLabel = `ACT: ${this.totalActivations}`;
      ctx.fillText(actLabel, this.reversalEnabled ? cx - 22 : cx + 18, centerY + 0.5);

      if (!this.reversalEnabled) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(196, 180, 165, 0.8)';
        ctx.fillText('NO REVERSAL (LVL 1)', panelX + panelW - 14, centerY + 0.5);
        ctx.restore();
        return;
      }

      // Center-right: 3 activation pips tracking progress toward next reversal
      const pipStartX = cx + 28;
      for (let i = 0; i < this.reversalInterval; i++) {
        const px = pipStartX + i * 16;
        const filled = i < this.activationsSinceReversal;

        ctx.beginPath();
        ctx.arc(px, centerY, 4.2, 0, Math.PI * 2);
        if (filled) {
          ctx.fillStyle = this.palette.emberHot;
          ctx.fill();
          ctx.strokeStyle = this.palette.emberCore;
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#120b09';
          ctx.fill();
          ctx.strokeStyle = isFlash ? this.palette.emberCore : 'rgba(185, 174, 164, 0.45)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      // Right: Countdown / reversal flash message
      ctx.textAlign = 'right';
      if (isFlash) {
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * 24);
        ctx.fillStyle = `rgba(255, 240, 185, ${pulse.toFixed(3)})`;
        ctx.fillText(`REVERSED! (#${this.reversalCount})`, panelX + panelW - 14, centerY + 0.5);
      } else {
        ctx.fillStyle = remaining === 1 ? this.palette.emberCore : this.palette.goldTrim;
        ctx.fillText(
          `REV IN ${remaining} (${this.activationsSinceReversal}/${this.reversalInterval})`,
          panelX + panelW - 14,
          centerY + 0.5
        );
      }

      ctx.restore();
    }

    /**
     * Returns a serializable snapshot of conveyor state, directions, components, and collisions.
     * @returns {object}
     */
    getState() {
      return {
        level: this.level,
        reversalEnabled: this.reversalEnabled,
        totalActivations: this.totalActivations,
        activationCount: this.activationCount,
        activationsSinceReversal: this.activationsSinceReversal,
        reversalInterval: this.reversalInterval,
        activationsUntilReversal: this.getActivationsUntilReversal(),
        reversalCount: this.reversalCount,
        isReversed: this.isReversed,
        collisionCount: this.collisionCount,
        activeCollisionCount: this.activeCollisions.length,
        conveyors: this.conveyors.map((c) => ({
          id: c.id,
          direction: c.direction,
          directionRamp: c.directionRamp,
          reversalAnimProgress: c.reversalAnimProgress,
          speed: c.speed,
        })),
        components: this.components.map((comp) => ({
          id: comp.id,
          conveyorId: comp.conveyorId,
          type: comp.type,
          x: comp.x,
          y: comp.y,
          vx: comp.vx,
          vy: comp.vy,
          colliding: comp.colliding,
        })),
      };
    }
  }

  EmberBobbin.ConveyorDirections = ConveyorDirections;
  EmberBobbin.ConveyorSystem = ConveyorSystem;
})(window);
