(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Blacksmith-themed Home Screen scene featuring a dark forge aesthetic,
   * custom Anvil & Glowing Ember Bobbin crest, engraved title, and Start Game CTA.
   */
  class HomeScene {
    /**
     * @param {{
     *   config: object,
     *   emberSystem: object,
     *   progression?: object,
     *   onStartGame: (level?: number) => boolean | void
     * }} deps
     */
    constructor({ config, emberSystem, progression, audio, onStartGame }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.progression = progression || new EmberBobbin.ProgressionManager(config);
      this.audio = audio || null;
      this.onStartGame = onStartGame;

      this.selectedLevel = 1;
      this._lockedNotice = '';
      this._lockedNoticeTimer = 0;

      const cx = config.LOGICAL_WIDTH * 0.5;
      this.startButton = new EmberBobbin.ForgeButton({
        bounds: { x: cx - 150, y: 492, width: 300, height: 64 },
        label: 'START GAME',
        variant: 'primary',
        onClick: () => this._triggerStart(),
      });

      const btnW = 104;
      const btnH = 32;
      const gap = 10;
      const totalW = btnW * 5 + gap * 4;
      const startX = cx - totalW * 0.5;
      this.levelButtons = [1, 2, 3, 4, 5].map((lvl, index) => {
        const btn = new EmberBobbin.ForgeButton({
          bounds: { x: startX + index * (btnW + gap), y: 576, width: btnW, height: btnH },
          label: `LVL ${lvl}`,
          variant: 'secondary',
          onClick: () => {
            this.selectLevel(lvl);
            return false;
          },
        });
        btn.level = lvl;
        return btn;
      });
    }

    /**
     * Selects a starting level (1..5) from the Home Screen if sequentially unlocked.
     * @param {number} level
     * @returns {boolean} True if level was unlocked and selected.
     */
    selectLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      for (const btn of this.levelButtons) {
        btn.locked = false;
      }

      if (!this.progression.isLevelUnlocked(clamped)) {
        this._lockedNotice = `LOCKED — COMPLETE LEVEL ${clamped - 1} TO UNLOCK LEVEL ${clamped}`;
        this._lockedNoticeTimer = 2.4;
        return false;
      }

      this.selectedLevel = clamped;
      this._lockedNotice = '';
      this._lockedNoticeTimer = 0;
      if (this.audio) {
        this.audio.playUiClick();
      }
      return true;
    }

    /**
     * Resets transient interaction state when entering the scene.
     */
    onEnter() {
      this.startButton.reset();
      for (const btn of this.levelButtons) {
        btn.reset();
      }
      if (!this.progression.isLevelUnlocked(this.selectedLevel)) {
        this.selectedLevel = 1;
      }
      this._lockedNotice = '';
      this._lockedNoticeTimer = 0;
    }

    /**
     * Clears transient hover/press state when leaving the scene.
     */
    onExit() {
      this.startButton.cancelInput();
      for (const btn of this.levelButtons) {
        btn.cancelInput();
      }
    }

    /**
     * Clears active press state on pointer cancellation or window blur.
     */
    onCancelInput() {
      this.startButton.cancelInput();
      for (const btn of this.levelButtons) {
        btn.cancelInput();
      }
    }

    /**
     * Updates hover smoothing and scene animations.
     * @param {number} dt
     */
    update(dt) {
      this.startButton.update(dt);
      for (const btn of this.levelButtons) {
        if (this.progression.isLevelUnlocked(btn.level)) {
          btn.update(dt);
        } else {
          btn.hovered = false;
          btn.pressed = false;
          btn.hoverAmount = 0;
        }
      }
      if (this._lockedNoticeTimer > 0) {
        this._lockedNoticeTimer = Math.max(0, this._lockedNoticeTimer - dt);
        if (this._lockedNoticeTimer === 0) {
          this._lockedNotice = '';
        }
      }
    }

    /**
     * Handles pointer movement in logical coordinates.
     * @param {number} x
     * @param {number} y
     * @returns {string} Desired CSS cursor.
     */
    onPointerMove(x, y) {
      let cursor = this.startButton.onPointerMove(x, y);
      for (const btn of this.levelButtons) {
        if (!this.progression.isLevelUnlocked(btn.level)) {
          btn.hovered = false;
          btn.pressed = false;
          if (
            cursor === 'default' &&
            EmberBobbin.ForgePrimitives.hitTestRect(btn.bounds, x, y)
          ) {
            cursor = 'not-allowed';
          }
          continue;
        }
        const btnCursor = btn.onPointerMove(x, y);
        if (cursor === 'default' && btnCursor !== 'default') {
          cursor = btnCursor;
        }
      }
      return cursor;
    }

    /**
     * Handles pointer press in logical coordinates.
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      if (this.startButton.onPointerDown(x, y)) return;
      for (const btn of this.levelButtons) {
        if (btn.onPointerDown(x, y)) return;
      }
    }

    /**
     * Handles pointer release in logical coordinates.
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      this.startButton.onPointerUp(x, y);
      for (const btn of this.levelButtons) {
        btn.onPointerUp(x, y);
      }
    }

    /**
     * Handles keyboard shortcuts on the Home Screen.
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.repeat) return;
      if (event.key >= '1' && event.key <= '5') {
        event.preventDefault();
        this.selectLevel(Number(event.key));
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.startButton.activate();
      }
    }

    /**
     * Emits a forge spark burst and triggers the Start Game transition.
     * @returns {boolean} True if transition started.
     */
    _triggerStart() {
      const started = this.onStartGame(this.selectedLevel) !== false;
      if (!started) return false;

      if (this.audio) {
        this.audio.playUiClick();
      }
      const { x, y, width, height } = this.startButton.bounds;
      this.emberSystem.emitBurst(x + width * 0.5, y + height * 0.5, 28);
      return true;
    }

    /**
     * Renders the complete blacksmith Home Screen.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const { LOGICAL_WIDTH: w, LOGICAL_HEIGHT: h } = this.config;
      const primitives = EmberBobbin.ForgePrimitives;

      primitives.drawForgeBackdrop(ctx, w, h, elapsed, this.palette);
      this.emberSystem.renderBackground(ctx, elapsed);

      this._drawBlacksmithCrest(ctx, w * 0.5, 194, elapsed);
      this._drawTitleBlock(ctx, w * 0.5, 362, elapsed);

      this.startButton.render(ctx, elapsed, this.palette, this.fonts);
      this._drawLevelSelector(ctx, w * 0.5, elapsed, primitives);

      this._drawFooterNote(ctx, w * 0.5, 658);

      this.emberSystem.renderForeground(ctx, elapsed);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }

    /**
     * Renders the 5-level selector strip and active level brief.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {number} elapsed
     * @param {object} primitives
     */
    _drawLevelSelector(ctx, cx, elapsed, primitives) {
      for (const btn of this.levelButtons) {
        const unlocked = this.progression.isLevelUnlocked(btn.level);
        const completed = this.progression.isLevelCompleted(btn.level);
        const { x, y, width, height } = btn.bounds;

        if (!unlocked) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          btn.render(ctx, elapsed, this.palette, this.fonts);
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = this.palette.ashText;
          ctx.lineWidth = 1.4;
          // Minimal forged padlock icon on left edge of locked pill
          ctx.strokeRect(x + 9, y + height * 0.5 - 2, 7, 6);
          ctx.beginPath();
          ctx.arc(x + 12.5, y + height * 0.5 - 2, 2.5, Math.PI, 0);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        btn.render(ctx, elapsed, this.palette, this.fonts);
        if (btn.level === this.selectedLevel) {
          ctx.save();
          primitives.traceChamferedRect(ctx, x - 2, y - 2, width + 4, height + 4, 9);
          ctx.strokeStyle = this.palette.emberHot;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = this.palette.emberCore;
          ctx.beginPath();
          ctx.arc(x + 12, y + height * 0.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (completed) {
          ctx.save();
          ctx.translate(x + width - 12, y + height * 0.5);
          ctx.rotate(Math.PI * 0.25);
          ctx.fillStyle = this.palette.goldTrim;
          ctx.fillRect(-3, -3, 6, 6);
          ctx.restore();
        }
      }

      const meta = this.config.LEVELS[this.selectedLevel] || this.config.LEVELS[1];
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 12px ${this.fonts.UI}`;
      if (this._lockedNotice) {
        ctx.fillStyle = this.palette.emberHot;
        ctx.fillText(this._lockedNotice, cx, 628);
      } else {
        const victoryTag = this.progression.isGrandVictoryUnlocked() ? '  ·  GRAND VICTORY EARNED' : '';
        ctx.fillStyle = this.palette.goldTrim;
        ctx.fillText(`LEVEL ${meta.id}: ${meta.title}  ·  ${meta.subtitle}${victoryTag}`, cx, 628);
      }
      ctx.restore();
    }

    /**
     * Draws a stylized blacksmith emblem: an iron anvil beneath a glowing
     * molten-thread bobbin crest, framed by a subtle forge halo.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {number} cy
     * @param {number} elapsed
     */
    _drawBlacksmithCrest(ctx, cx, cy, elapsed) {
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 2.6);

      ctx.save();
      ctx.translate(cx, cy);

      // Warm radial halo behind the emblem
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(0, -10, 8, 0, -6, 138);
      halo.addColorStop(0, `rgba(255, 145, 42, ${(0.28 * pulse).toFixed(3)})`);
      halo.addColorStop(0.5, `rgba(215, 64, 14, ${(0.12 * pulse).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -6, 138, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle forged ring behind emblem
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -10, 86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(120, 104, 96, 0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, -10, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bobbin (spool) floating slightly above the anvil face
      const bobY = -36 + Math.sin(elapsed * 1.8) * 2.5;
      this._drawEmberBobbinSpool(ctx, 0, bobY, pulse);

      // Forged Anvil silhouette below the bobbin
      this._drawAnvil(ctx, 0, 46);

      ctx.restore();
    }

    /**
     * Draws a forged iron & bronze bobbin wound with glowing ember thread.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} pulse
     */
    _drawEmberBobbinSpool(ctx, x, y, pulse) {
      ctx.save();
      ctx.translate(x, y);

      // Molten thread core wound around the spool
      const threadGrad = ctx.createLinearGradient(-22, -24, 22, 24);
      threadGrad.addColorStop(0, '#ff771c');
      threadGrad.addColorStop(0.5, '#ffdf88');
      threadGrad.addColorStop(1, '#d93d08');

      ctx.fillStyle = threadGrad;
      ctx.fillRect(-19, -24, 38, 48);

      // Individual glowing filament wraps
      ctx.strokeStyle = `rgba(255, 244, 198, ${(0.72 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      for (let wy = -18; wy <= 18; wy += 6) {
        ctx.beginPath();
        ctx.moveTo(-19, wy - 1.5);
        ctx.lineTo(19, wy + 1.5);
        ctx.stroke();
      }

      // Top & bottom iron/bronze bobbin flanges
      const flangeGrad = ctx.createLinearGradient(-34, 0, 34, 0);
      flangeGrad.addColorStop(0, '#2a2422');
      flangeGrad.addColorStop(0.3, '#6b5e58');
      flangeGrad.addColorStop(0.5, '#b89468');
      flangeGrad.addColorStop(0.75, '#594e49');
      flangeGrad.addColorStop(1, '#221d1b');

      for (const fy of [-29, 21]) {
        ctx.fillStyle = flangeGrad;
        EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, -32, fy, 64, 9, 3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 195, 120, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Center axle pin
      ctx.fillStyle = '#8b7e76';
      ctx.fillRect(-5, -36, 10, 7);
      ctx.fillRect(-5, 30, 10, 7);

      // Unwinding glowing ember thread tail curving down toward anvil
      ctx.strokeStyle = `rgba(255, 168, 56, ${(0.85 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(19, 14);
      ctx.bezierCurveTo(38, 18, 42, 34, 24, 44);
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws a crisp blacksmith anvil silhouette with subtle molten rim highlight.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     */
    _drawAnvil(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);

      const ironGrad = ctx.createLinearGradient(0, -18, 0, 32);
      ironGrad.addColorStop(0, '#5a504b');
      ironGrad.addColorStop(0.38, '#2d2624');
      ironGrad.addColorStop(1, '#161110');

      ctx.beginPath();
      // Anvil horn (left) -> flat face -> heel (right) -> waist -> base
      ctx.moveTo(-66, -6);
      ctx.quadraticCurveTo(-48, -15, -28, -15);
      ctx.lineTo(44, -15);
      ctx.lineTo(54, -8);
      ctx.lineTo(40, -1);
      ctx.lineTo(24, 1);
      ctx.quadraticCurveTo(18, 12, 26, 22);
      ctx.lineTo(42, 28);
      ctx.lineTo(42, 34);
      ctx.lineTo(-42, 34);
      ctx.lineTo(-42, 28);
      ctx.lineTo(-26, 22);
      ctx.quadraticCurveTo(-18, 12, -24, 1);
      ctx.quadraticCurveTo(-42, -1, -66, -6);
      ctx.closePath();

      ctx.fillStyle = ironGrad;
      ctx.fill();

      // Top hot edge reflection from the glowing bobbin above
      ctx.strokeStyle = 'rgba(255, 166, 72, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-58, -7);
      ctx.quadraticCurveTo(-42, -14.5, -28, -14.5);
      ctx.lineTo(44, -14.5);
      ctx.stroke();

      // Subtle outline
      ctx.strokeStyle = 'rgba(185, 174, 164, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws the metallic engraved EMBER BOBBIN title, forged divider, and tagline.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {number} cy
     * @param {number} elapsed
     */
    _drawTitleBlock(ctx, cx, cy, elapsed) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const title = 'EMBER BOBBIN';
      ctx.font = `900 76px ${this.fonts.DISPLAY}`;

      // Deep forge shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(title, cx, cy + 5);

      // Soft warm ember back-glow
      const glowPulse = 0.34 + 0.1 * Math.sin(elapsed * 2.2);
      ctx.save();
      ctx.shadowColor = `rgba(255, 96, 22, ${glowPulse.toFixed(3)})`;
      ctx.shadowBlur = 28;
      ctx.fillStyle = 'rgba(255, 120, 32, 0.25)';
      ctx.fillText(title, cx, cy);
      ctx.restore();

      // Brushed steel-to-molten-gold vertical gradient fill
      const textGrad = ctx.createLinearGradient(0, cy - 40, 0, cy + 36);
      textGrad.addColorStop(0, '#fff7ea');
      textGrad.addColorStop(0.45, '#e0cfc0');
      textGrad.addColorStop(0.75, '#d88b43');
      textGrad.addColorStop(1, '#9d4316');

      ctx.fillStyle = textGrad;
      ctx.fillText(title, cx, cy);

      // Crisp dark metallic outline
      ctx.strokeStyle = 'rgba(24, 12, 8, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.strokeText(title, cx, cy);

      // Forged divider rule with glowing diamond centerpiece
      const ruleY = cy + 52;
      const ruleGrad = ctx.createLinearGradient(cx - 230, ruleY, cx + 230, ruleY);
      ruleGrad.addColorStop(0, 'rgba(216, 155, 75, 0)');
      ruleGrad.addColorStop(0.25, 'rgba(216, 155, 75, 0.55)');
      ruleGrad.addColorStop(0.5, 'rgba(255, 188, 92, 0.9)');
      ruleGrad.addColorStop(0.75, 'rgba(216, 155, 75, 0.55)');
      ruleGrad.addColorStop(1, 'rgba(216, 155, 75, 0)');

      ctx.strokeStyle = ruleGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 230, ruleY);
      ctx.lineTo(cx - 16, ruleY);
      ctx.moveTo(cx + 16, ruleY);
      ctx.lineTo(cx + 230, ruleY);
      ctx.stroke();

      // Glowing centerpiece diamond
      ctx.save();
      ctx.translate(cx, ruleY);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = this.palette.emberHot;
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.fillStyle = this.palette.emberCore;
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();

      // Subtitle
      ctx.font = `600 14px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.ashText;
      ctx.fillText('FORGE   ·   THREAD   ·   TEMPER', cx, cy + 82);

      ctx.restore();
    }

    /**
     * Draws subtle foundry instructions along the bottom of the Home Screen.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {number} y
     */
    _drawFooterNote(ctx, cx, y) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `500 12px ${this.fonts.UI}`;
      ctx.fillStyle = 'rgba(196, 180, 165, 0.55)';
      ctx.fillText('CLICK START GAME OR PRESS ENTER  ·  KEYS 1–5 SELECT LEVEL', cx, y);
      ctx.restore();
    }
  }

  EmberBobbin.HomeScene = HomeScene;
})(window);
