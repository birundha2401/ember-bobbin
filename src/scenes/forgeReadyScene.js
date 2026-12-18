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
     *   onReturnHome: () => boolean | void
     * }} deps
     */
    constructor({ config, emberSystem, onReturnHome }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.onReturnHome = onReturnHome;

      const cx = config.LOGICAL_WIDTH * 0.5;
      this.backButton = new EmberBobbin.ForgeButton({
        bounds: { x: cx - 125, y: 455, width: 250, height: 54 },
        label: 'RETURN TO HOME',
        variant: 'secondary',
        onClick: () => this.onReturnHome(),
      });
    }

    onEnter() {
      this.backButton.reset();
    }

    onExit() {
      this.backButton.cancelInput();
    }

    onCancelInput() {
      this.backButton.cancelInput();
    }

    /**
     * @param {number} dt
     */
    update(dt) {
      this.backButton.update(dt);
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {string}
     */
    onPointerMove(x, y) {
      return this.backButton.onPointerMove(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      this.backButton.onPointerDown(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      this.backButton.onPointerUp(x, y);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.repeat) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.backButton.activate();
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
      const cardW = 600;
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
      ctx.fillText('THE HEARTH IS LIT', w * 0.5, 280);

      ctx.font = `400 16px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.ashText;
      ctx.fillText('Gameplay screen connected. Mechanics and levels will be forged next.', w * 0.5, 338);

      ctx.font = `500 12px ${this.fonts.UI}`;
      ctx.fillStyle = 'rgba(196, 180, 165, 0.55)';
      ctx.fillText('GAME STATE: PLAYING   ·   PRESS ESC TO RETURN HOME', w * 0.5, 394);
      ctx.restore();

      this.backButton.render(ctx, elapsed, this.palette, this.fonts);

      this.emberSystem.renderForeground(ctx, elapsed);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }
  }

  EmberBobbin.ForgeReadyScene = ForgeReadyScene;
})(window);
