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
   * Manages moving dying-charcoal draft hazard zones inside the Forge Workbay.
   * Renders swirling smoke and dying ember flecks, detects player collisions,
   * applies tension/spool penalties inside dangerous zones, and supports safe
   * repositioning across Levels 1..5 (with Level 1 having zero active drafts).
   */
  class CharcoalDraftSystem {
    /**
     * @param {object} config
     * @param {{ level?: number, overrides?: object }} [options]
     */
    constructor(config, options = {}) {
      this.config = config;
      this.draftCfg = config.CHARCOAL_DRAFTS;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.playableArea = config.PLAYABLE_AREA;

      this.level = 1;
      this.settings = { ...this.draftCfg.LEVEL_SETTINGS[1] };
      this.drafts = [];
      this.smokePuffs = [];
      this.draftEmbers = [];

      this._spawnTimer = 0;
      this._nextId = 1;

      // Player collision & safe repositioning tracking
      this.inDanger = false;
      this.isSafe = true;
      this.collidingDraftIds = [];
      this.hazardEntryCount = 0;
      this.totalDangerTime = 0;
      this.safeRepositionCount = 0;
      this._safeGraceTimer = 0;
      this._wasInDanger = false;

      this.configureForLevel(options.level || 1, options.overrides);
    }

    /**
     * Returns level draft settings (1..5).
     * @param {number} level
     * @returns {object}
     */
    getSettingsForLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      return { ...(this.draftCfg.LEVEL_SETTINGS[clamped] || this.draftCfg.LEVEL_SETTINGS[1]) };
    }

    /**
     * Configures draft hazard intensity for a target level (1..5).
     * Level 1 always guarantees zero active drafts unless explicitly overridden.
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
     * Clears active drafts, smoke/ember particles, and collision state.
     * For levels with enabled drafts (Levels 2..5), seeds an initial drifting draft.
     */
    reset() {
      this.drafts = [];
      this.smokePuffs = [];
      this.draftEmbers = [];
      this._spawnTimer = 0.4;
      this._nextId = 1;
      this.inDanger = false;
      this.isSafe = true;
      this.collidingDraftIds = [];
      this.hazardEntryCount = 0;
      this.totalDangerTime = 0;
      this.safeRepositionCount = 0;
      this._safeGraceTimer = 0;
      this._wasInDanger = false;

      if (this.settings.enabled && this.settings.maxDrafts > 0) {
        this.spawnDraft();
      }
    }

    /**
     * @returns {boolean} True when drafts are enabled for the current level.
     */
    isEnabled() {
      return Boolean(this.settings.enabled) && this.settings.maxDrafts > 0;
    }

    /**
     * @returns {Array<object>} Drafts currently in active dangerous phase.
     */
    getActiveDrafts() {
      return this.drafts.filter((d) => d.phase === 'active');
    }

    /**
     * Spawns a moving charcoal draft zone along a workbay drift path.
     * @param {{
     *   x?: number,
     *   y?: number,
     *   vx?: number,
     *   vy?: number,
     *   radius?: number,
     *   phase?: 'telegraph' | 'active'
     * }} [spec]
     * @returns {object | null}
     */
    spawnDraft(spec = {}) {
      if (!this.isEnabled() && !spec.force) return null;

      const pa = this.playableArea;
      const radius = spec.radius || this.settings.radius || 52;
      const speed = this.settings.speed || 48;
      const isUnpredictable = Boolean(this.settings.unpredictable);
      const fromLeft =
        typeof spec.vx === 'number'
          ? spec.vx >= 0
          : isUnpredictable
            ? Math.random() < 0.5
            : this._nextId % 2 === 1;

      const minY = pa.y + 180;
      const maxY = pa.y + pa.height - 115;
      const laneFraction = isUnpredictable ? Math.random() : (this._nextId * 0.37) % 1;
      const y = typeof spec.y === 'number' ? spec.y : minY + laneFraction * (maxY - minY);
      const x =
        typeof spec.x === 'number'
          ? spec.x
          : fromLeft
            ? pa.x + radius + 8
            : pa.x + pa.width - radius - 8;

      const angleOffset = isUnpredictable
        ? (Math.random() - 0.5) * 1.15
        : ((this._nextId % 3) - 1) * 0.22;
      const vx = typeof spec.vx === 'number' ? spec.vx : (fromLeft ? 1 : -1) * speed * Math.cos(angleOffset);
      const vy = typeof spec.vy === 'number' ? spec.vy : speed * Math.sin(angleOffset);

      const draft = {
        id: `draft-${this._nextId++}`,
        x,
        y,
        vx,
        vy,
        radius,
        phase: spec.phase || 'telegraph',
        telegraphTimer: spec.phase === 'active' ? 0 : this.draftCfg.TELEGRAPH_DURATION,
        life: this.settings.draftLifetime || 8.0,
        maxLife: this.settings.draftLifetime || 8.0,
        opacity: spec.phase === 'active' ? 1 : 0.35,
        swirlAngle: Math.random() * Math.PI * 2,
        gustTimer: isUnpredictable ? 0.75 + Math.random() * 0.9 : 0,
        gustShifts: 0,
        colliding: false,
      };

      this.drafts.push(draft);
      return draft;
    }

    /**
     * Checks whether a circle overlaps a specific draft zone.
     * @param {number} px
     * @param {number} py
     * @param {number} pRadius
     * @param {object} draft
     * @returns {boolean}
     */
    _circleOverlapsDraft(px, py, pRadius, draft) {
      const dx = px - draft.x;
      const dy = py - draft.y;
      const limit = pRadius + draft.radius;
      return dx * dx + dy * dy <= limit * limit;
    }

    /**
     * Checks whether a bobbin node is currently covered by an active draft.
     * @param {object} node
     * @returns {boolean}
     */
    isNodeInActiveDraft(node) {
      if (!node) return false;
      for (const draft of this.getActiveDrafts()) {
        if (this._circleOverlapsDraft(node.x, node.y, node.outerRadius * 0.55, draft)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Evaluates player collisions with active draft zones using both pointer position
     * (when inside workbay) and active winding node position.
     * @param {{
     *   pointer?: { x: number, y: number, inside: boolean } | null,
     *   bobbinState?: object,
     *   nodes?: Array<object>
     * }} context
     * @returns {{ inDanger: boolean, collidingIds: string[] }}
     */
    detectPlayerCollisions(context = {}) {
      const activeDrafts = this.getActiveDrafts();
      const collidingIds = [];

      for (const draft of this.drafts) {
        draft.colliding = false;
      }

      if (activeDrafts.length === 0) {
        return { inDanger: false, collidingIds };
      }

      const pointer = context.pointer;
      const bobbinState = context.bobbinState;
      const nodes = context.nodes || [];

      const playerTargets = [];

      // Pointer position inside playable area
      if (pointer && pointer.inside && this._isInsidePlayableArea(pointer.x, pointer.y)) {
        playerTargets.push({ x: pointer.x, y: pointer.y, radius: 10 });
      }

      // Active winding node when player is interacting/winding
      if (bobbinState && bobbinState.isInteracting && bobbinState.activeNodeId) {
        const activeNode = nodes.find((n) => n.id === bobbinState.activeNodeId);
        if (activeNode) {
          playerTargets.push({
            x: activeNode.x,
            y: activeNode.y,
            radius: activeNode.outerRadius * 0.68,
          });
        }
      }

      for (const draft of activeDrafts) {
        for (const target of playerTargets) {
          if (this._circleOverlapsDraft(target.x, target.y, target.radius, draft)) {
            draft.colliding = true;
            collidingIds.push(draft.id);
            break;
          }
        }
      }

      return {
        inDanger: collidingIds.length > 0,
        collidingIds,
      };
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    _isInsidePlayableArea(x, y) {
      const pa = this.playableArea;
      return x >= pa.x && x <= pa.x + pa.width && y >= pa.y && y <= pa.y + pa.height;
    }

    /**
     * Notifies the draft system that the player safely repositioned (e.g. switched nodes),
     * granting a brief reposition grace window.
     */
    notifyReposition() {
      this._safeGraceTimer = this.draftCfg.SAFE_REPOSITION_GRACE;
    }

    /**
     * Advances moving drafts, smoke/ember particles, collision checks, and penalty metrics.
     * @param {number} dt
     * @param {number} elapsed
     * @param {object} [playerContext]
     * @returns {{
     *   inDanger: boolean,
     *   isSafe: boolean,
     *   tensionPenalty: number,
     *   spoolPenalty: number,
     *   intensity: number
     * }}
     */
    update(dt, elapsed, playerContext = {}) {
      if (this._safeGraceTimer > 0) {
        this._safeGraceTimer = Math.max(0, this._safeGraceTimer - dt);
      }

      // Level 1 (or disabled): no active drafts and no penalties
      if (!this.isEnabled()) {
        this.drafts = [];
        this.smokePuffs = [];
        this.draftEmbers = [];
        this.inDanger = false;
        this.isSafe = true;
        this.collidingDraftIds = [];
        return {
          inDanger: false,
          isSafe: true,
          tensionPenalty: 0,
          spoolPenalty: 0,
          intensity: 0,
        };
      }

      // Spawn drafts up to level maxDrafts
      if (this.drafts.length < this.settings.maxDrafts) {
        this._spawnTimer -= dt;
        if (this._spawnTimer <= 0) {
          this.spawnDraft();
          this._spawnTimer = this.settings.spawnInterval || 2.0;
        }
      }

      const pa = this.playableArea;
      const minX = pa.x + 28;
      const maxX = pa.x + pa.width - 28;
      const minY = pa.y + 150;
      const maxY = pa.y + pa.height - 90;

      for (let i = this.drafts.length - 1; i >= 0; i--) {
        const d = this.drafts[i];
        d.swirlAngle += dt * (1.2 + this.settings.intensity * 0.9);

        if (d.phase === 'telegraph') {
          d.telegraphTimer -= dt;
          d.opacity = clamp(1 - d.telegraphTimer / this.draftCfg.TELEGRAPH_DURATION, 0.25, 0.65);
          if (d.telegraphTimer <= 0) {
            d.phase = 'active';
            d.opacity = 1;
          }
        } else {
          d.life -= dt;
          if (d.life < 0.8) {
            d.phase = 'dying';
            d.opacity = clamp(d.life / 0.8, 0, 1);
          } else {
            d.opacity = 1;
          }
        }

        // Unpredictable charcoal drafts veer erratically on gust intervals (Levels 4 & 5)
        if (this.settings.unpredictable && d.phase === 'active') {
          d.gustTimer -= dt;
          if (d.gustTimer <= 0) {
            d.gustTimer = 0.75 + Math.random() * 0.95;
            d.gustShifts += 1;
            const currentAngle = Math.atan2(d.vy, d.vx);
            const deltaAngle = (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 1.15);
            const nextSpeed = (this.settings.speed || 64) * (0.85 + Math.random() * 0.45);
            d.vx = Math.cos(currentAngle + deltaAngle) * nextSpeed;
            d.vy = Math.sin(currentAngle + deltaAngle) * nextSpeed;
          }
        }

        // Move draft zone across workbay and bounce gently off inner bounds
        d.x += d.vx * dt;
        d.y += d.vy * dt + Math.sin(elapsed * 2 + i) * 8 * dt;

        if (d.x - d.radius < minX) {
          d.x = minX + d.radius;
          d.vx = Math.abs(d.vx);
        } else if (d.x + d.radius > maxX) {
          d.x = maxX - d.radius;
          d.vx = -Math.abs(d.vx);
        }

        if (d.y - d.radius < minY) {
          d.y = minY + d.radius;
          d.vy = Math.abs(d.vy);
        } else if (d.y + d.radius > maxY) {
          d.y = maxY - d.radius;
          d.vy = -Math.abs(d.vy);
        }

        // Emit smoke puffs and dying charcoal embers from moving draft
        if (Math.random() < (0.35 + this.settings.intensity * 0.45)) {
          this._emitDraftParticles(d);
        }

        if (d.life <= 0) {
          this.drafts.splice(i, 1);
        }
      }

      // Keep multiple drafts separated so players always have room to reposition safely
      for (let i = 0; i < this.drafts.length; i++) {
        for (let j = i + 1; j < this.drafts.length; j++) {
          const a = this.drafts[i];
          const b = this.drafts[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const minGap = (a.radius + b.radius) * 1.65;
          if (dist < minGap) {
            const push = (minGap - dist) * 0.6 * dt;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }

      this._updateParticles(dt);

      // Collision detection against active drafts
      const collision = this.detectPlayerCollisions(playerContext);
      const effectiveDanger = collision.inDanger && this._safeGraceTimer <= 0;

      if (effectiveDanger && !this._wasInDanger) {
        this.hazardEntryCount += 1;
      } else if (!collision.inDanger && this._wasInDanger) {
        this.safeRepositionCount += 1;
      }

      this._wasInDanger = effectiveDanger;
      this.inDanger = effectiveDanger;
      this.isSafe = !effectiveDanger;
      this.collidingDraftIds = collision.collidingIds;

      if (effectiveDanger) {
        this.totalDangerTime += dt;
      }

      return {
        inDanger: effectiveDanger,
        isSafe: !effectiveDanger,
        tensionPenalty: effectiveDanger ? this.settings.tensionPenaltyRate * dt : 0,
        spoolPenalty: effectiveDanger ? this.settings.spoolPenaltyRate * dt : 0,
        intensity: this.settings.intensity,
      };
    }

    /**
     * Emits swirling smoke puffs and dying embers inside a draft zone.
     * @param {object} draft
     */
    _emitDraftParticles(draft) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * draft.radius * 0.72;
      const px = draft.x + Math.cos(angle) * dist;
      const py = draft.y + Math.sin(angle) * dist;

      if (this.smokePuffs.length < 48) {
        this.smokePuffs.push({
          x: px,
          y: py,
          vx: draft.vx * 0.25 + (Math.random() - 0.5) * 18,
          vy: -12 - Math.random() * 18,
          radius: 10 + Math.random() * 14,
          life: 0.75 + Math.random() * 0.45,
          maxLife: 1.2,
          alpha: 0.22 + this.settings.intensity * 0.16,
        });
      }

      if (this.draftEmbers.length < 32 && Math.random() < 0.65) {
        this.draftEmbers.push({
          x: px,
          y: py,
          vx: draft.vx * 0.35 + (Math.random() - 0.5) * 26,
          vy: -18 - Math.random() * 24,
          size: 1.4 + Math.random() * 1.8,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
        });
      }
    }

    /**
     * Advances draft smoke and dying-ember particles.
     * @param {number} dt
     */
    _updateParticles(dt) {
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const s = this.smokePuffs[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.radius += 6 * dt;
        s.life -= dt;
        if (s.life <= 0) {
          this.smokePuffs.splice(i, 1);
        }
      }

      for (let i = this.draftEmbers.length - 1; i >= 0; i--) {
        const e = this.draftEmbers[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.life -= dt;
        if (e.life <= 0) {
          this.draftEmbers.splice(i, 1);
        }
      }
    }

    /**
     * Renders moving charcoal draft zones, smoke clouds, dying embers,
     * and hazard danger/safe status banner.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      if (!this.isEnabled() && this.drafts.length === 0) return;

      this._drawSmokePuffs(ctx);

      for (const draft of this.drafts) {
        this._drawDraftZone(ctx, draft, elapsed);
      }

      this._drawDraftEmbers(ctx);

      if (this.inDanger) {
        this._drawHazardWarning(ctx, elapsed);
      }
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawSmokePuffs(ctx) {
      if (this.smokePuffs.length === 0) return;

      ctx.save();
      for (const s of this.smokePuffs) {
        const ratio = clamp(s.life / s.maxLife, 0, 1);
        const alpha = s.alpha * ratio;
        const grad = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.radius);
        grad.addColorStop(0, `rgba(42, 32, 30, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(26, 20, 19, ${(alpha * 0.65).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(18, 12, 11, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Draws a swirling dying-charcoal draft zone with clear hazard perimeter.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} draft
     * @param {number} elapsed
     */
    _drawDraftZone(ctx, draft, elapsed) {
      const { x, y, radius, phase, opacity, swirlAngle, colliding } = draft;
      const isTelegraph = phase === 'telegraph';

      ctx.save();
      ctx.translate(x, y);

      // Dark smoky ash plume gradient
      const plumeGrad = ctx.createRadialGradient(0, 0, radius * 0.12, 0, 0, radius);
      if (isTelegraph) {
        plumeGrad.addColorStop(0, `rgba(54, 42, 38, ${(0.28 * opacity).toFixed(3)})`);
        plumeGrad.addColorStop(1, 'rgba(20, 14, 12, 0)');
      } else {
        plumeGrad.addColorStop(0, `rgba(38, 22, 18, ${(0.56 * opacity).toFixed(3)})`);
        plumeGrad.addColorStop(0.65, `rgba(88, 32, 18, ${(0.34 * opacity).toFixed(3)})`);
        plumeGrad.addColorStop(1, 'rgba(24, 12, 10, 0)');
      }
      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating inner swirl arcs
      ctx.save();
      ctx.rotate(swirlAngle);
      ctx.strokeStyle = isTelegraph
        ? `rgba(176, 152, 138, ${(0.22 * opacity).toFixed(3)})`
        : `rgba(255, 118, 52, ${(0.32 * opacity).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.45 + i * 0.14), a, a + 1.15);
        ctx.stroke();
      }
      ctx.restore();

      // Hazard perimeter ring
      const pulse = 0.72 + 0.28 * Math.sin(elapsed * (colliding ? 18 : 6));
      ctx.setLineDash(isTelegraph ? [4, 6] : [8, 5]);
      ctx.strokeStyle = colliding
        ? `rgba(255, 78, 48, ${(0.9 * opacity * pulse).toFixed(3)})`
        : isTelegraph
          ? `rgba(185, 165, 150, ${(0.36 * opacity).toFixed(3)})`
          : `rgba(255, 102, 42, ${(0.62 * opacity * pulse).toFixed(3)})`;
      ctx.lineWidth = colliding ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (isTelegraph && this.draftCfg.TELEGRAPH_DURATION > 0) {
        const progress = 1 - clamp(draft.telegraphTimer / this.draftCfg.TELEGRAPH_DURATION, 0, 1);
        ctx.strokeStyle = `rgba(255, 178, 86, ${(0.55 * opacity).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, radius - 5), -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
        ctx.stroke();
      }

      // Small draft label
      ctx.font = `600 9px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colliding
        ? '#ff7d60'
        : isTelegraph
          ? `rgba(196, 180, 165, ${(0.6 * opacity).toFixed(3)})`
          : `rgba(255, 174, 96, ${(0.78 * opacity).toFixed(3)})`;
      ctx.fillText(isTelegraph ? 'DRAFT FORMING' : 'ASH DRAFT', 0, -radius + 11);

      ctx.restore();
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawDraftEmbers(ctx) {
      if (this.draftEmbers.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const e of this.draftEmbers) {
        const ratio = clamp(e.life / e.maxLife, 0, 1);
        ctx.fillStyle = `rgba(255, 128, 42, ${(ratio * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Displays a concise hazard warning when the player is inside an active draft.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawHazardWarning(ctx, elapsed) {
      const { x, y, width, height } = this.playableArea;
      const cx = x + width * 0.5;
      const pillY = y + 186;
      const msg = 'CHARCOAL DRAFT COLLISION · REPOSITION TO SAFE NODE';
      const pulse = 0.74 + 0.26 * Math.sin(elapsed * 20);

      ctx.save();
      // Subtle crimson border warning glow around workbay edge without obstructing nodes
      ctx.strokeStyle = `rgba(255, 82, 52, ${(0.28 + 0.18 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, width - 4, height - 4);

      ctx.font = `700 11px ${this.fonts.UI}`;
      const pillW = Math.min(width - 28, Math.max(300, ctx.measureText(msg).width + 26));
      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, cx - pillW * 0.5, pillY - 11, pillW, 22, 4);
      ctx.fillStyle = 'rgba(34, 11, 9, 0.9)';
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 96, 62, ${(0.75 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255, 134, 102, ${pulse.toFixed(3)})`;
      ctx.fillText(msg, cx, pillY + 0.5);
      ctx.restore();
    }

    /**
     * Returns a serializable snapshot of draft hazard state.
     * @returns {object}
     */
    getState() {
      return {
        level: this.level,
        enabled: this.isEnabled(),
        intensity: this.settings.intensity,
        activeDraftCount: this.getActiveDrafts().length,
        totalDraftCount: this.drafts.length,
        inDanger: this.inDanger,
        isSafe: this.isSafe,
        hazardEntryCount: this.hazardEntryCount,
        safeRepositionCount: this.safeRepositionCount,
        totalDangerTime: this.totalDangerTime,
        collidingDraftIds: [...this.collidingDraftIds],
      };
    }
  }

  EmberBobbin.CharcoalDraftSystem = CharcoalDraftSystem;
})(window);
