(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Minimal placeholder scene entered after clicking "Start Game".
   * Demonstrates active game state management without implementing gameplay or levels.
   */
  class ForgeReadyScene {
    /**
     * @param {{
     *   config: object,
     *   emberSystem: object,
     *   onReturnHome: () => void
     * }} deps
     */
    constructor({ config, emberSystem, onReturnHome }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.onReturnHome = onReturnHome;

      const cx = config.LOGICAL_WIDTH * 0.5;
      this.backButton = {
        bounds: { x: cx - 125, y: 455, width: 250, height: 54 },
        hovered: false,
        pressed: false,
        hoverAmount: 0,
      };
    }

    onEnter() {
      this.backButton.hovered = false;
      this.backButton.pressed = false;
      this.backButton.hoverAmount = 0;
    }

    /**
     * @param {number} dt
     */
    update(dt) {
      const target = this.backButton.hovered ? 1 : 0;
      this.backButton.hoverAmount += (target - this.backButton.hoverAmount) * Math.min(1, dt * 9);
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {string}
     */
    onPointerMove(x, y) {
      const hit = EmberBobbin.ForgePrimitives.hitTestRect(this.backButton.bounds, x, y);
      this.backButton.hovered = hit;
      if (!hit) {
        this.backButton.pressed = false;
      }
      return hit ? 'pointer' : 'default';
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      if (EmberBobbin.ForgePrimitives.hitTestRect(this.backButton.bounds, x, y)) {
        this.backButton.pressed = true;
      }
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      const wasPressed = this.backButton.pressed;
      this.backButton.pressed = false;

      if (wasPressed && EmberBobbin.ForgePrimitives.hitTestRect(this.backButton.bounds, x, y)) {
        this.onReturnHome();
      }
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.onReturnHome();
      }
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const { LOGICAL_WIDTH: w, LOGICAL_HEIGHT: h } = this.config;
      const primitives = EmberBobbin.ForgePrimitives;

      primitives.drawForgeBackdrop(ctx, w, h, elapsed, this.palette);
      this.emberSystem.renderBackground(ctx, elapsed);

      // Centered forged status plaque
      const cardW = 580;
      const cardH = 270;
      const cardX = (w - cardW) * 0.5;
      const cardY = 200;

      ctx.save();
      primitives.traceChamferedRect(ctx, cardX, cardY, cardW, cardH, 14);
      ctx.fillStyle = 'rgba(20, 12, 9, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `700 32px ${this.fonts.DISPLAY}`;
      ctx.fillStyle = this.palette.ivoryText;
      ctx.fillText('THE HEARTH IS LIT', w * 0.5, 282);

      ctx.font = `400 16px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.ashText;
      ctx.fillText('State switched to PLAYING. Gameplay and levels will be forged next.', w * 0.5, 342);

      ctx.font = `500 12px ${this.fonts.UI}`;
      ctx.fillStyle = 'rgba(196, 180, 165, 0.55)';
      ctx.fillText('ACTIVE STATE: PLAYING   ·   PRESS ESC TO RETURN', w * 0.5, 396);
      ctx.restore();

      primitives.drawForgedButton(ctx, {
        bounds: this.backButton.bounds,
        label: 'RETURN TO HOME',
        hovered: this.backButton.hovered,
        pressed: this.backButton.pressed,
        hoverAmount: this.backButton.hoverAmount,
        elapsed,
        palette: this.palette,
        fonts: this.fonts,
        variant: 'secondary',
      });

      this.emberSystem.renderForeground(ctx, elapsed);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }
  }

  EmberBobbin.ForgeReadyScene = ForgeReadyScene;
})(window);
