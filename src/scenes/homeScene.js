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
     *   stateManager: object,
     *   emberSystem: object,
     *   onStartGame: () => void
     * }} deps
     */
    constructor({ config, emberSystem, onStartGame }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.onStartGame = onStartGame;

      const cx = config.LOGICAL_WIDTH * 0.5;
      this.startButton = {
        bounds: { x: cx - 150, y: 500, width: 300, height: 68 },
        hovered: false,
        pressed: false,
        hoverAmount: 0,
      };
    }

    /**
     * Resets transient interaction state when entering the scene.
     */
    onEnter() {
      this.startButton.hovered = false;
      this.startButton.pressed = false;
      this.startButton.hoverAmount = 0;
    }

    /**
     * Updates hover smoothing and scene animations.
     * @param {number} dt
     */
    update(dt) {
      const target = this.startButton.hovered ? 1 : 0;
      const speed = 9;
      this.startButton.hoverAmount += (target - this.startButton.hoverAmount) * Math.min(1, dt * speed);
    }

    /**
     * Handles pointer movement in logical coordinates.
     * @param {number} x
     * @param {number} y
     * @returns {string} Desired CSS cursor.
     */
    onPointerMove(x, y) {
      const hit = EmberBobbin.ForgePrimitives.hitTestRect(this.startButton.bounds, x, y);
      this.startButton.hovered = hit;
      if (!hit) {
        this.startButton.pressed = false;
      }
      return hit ? 'pointer' : 'default';
    }

    /**
     * Handles pointer press in logical coordinates.
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      if (EmberBobbin.ForgePrimitives.hitTestRect(this.startButton.bounds, x, y)) {
        this.startButton.pressed = true;
      }
    }

    /**
     * Handles pointer release in logical coordinates.
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      const wasPressed = this.startButton.pressed;
      this.startButton.pressed = false;

      if (wasPressed && EmberBobbin.ForgePrimitives.hitTestRect(this.startButton.bounds, x, y)) {
        this._triggerStart();
      }
    }

    /**
     * Handles keyboard shortcuts on the Home Screen.
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this._triggerStart();
      }
    }

    /**
     * Emits a forge spark burst and triggers the Start Game callback.
     */
    _triggerStart() {
      const { x, y, width, height } = this.startButton.bounds;
      this.emberSystem.emitBurst(x + width * 0.5, y + height * 0.5, 28);
      this.onStartGame();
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

      this._drawBlacksmithCrest(ctx, w * 0.5, 198, elapsed);
      this._drawTitleBlock(ctx, w * 0.5, 368, elapsed);

      primitives.drawForgedButton(ctx, {
        bounds: this.startButton.bounds,
        label: 'START GAME',
        hovered: this.startButton.hovered,
        pressed: this.startButton.pressed,
        hoverAmount: this.startButton.hoverAmount,
        elapsed,
        palette: this.palette,
        fonts: this.fonts,
        variant: 'primary',
      });

      this._drawFooterNote(ctx, w * 0.5, 650);

      this.emberSystem.renderForeground(ctx, elapsed);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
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
      ctx.fillText('CLICK START GAME OR PRESS ENTER', cx, y);
      ctx.restore();
    }
  }

  EmberBobbin.HomeScene = HomeScene;
})(window);
