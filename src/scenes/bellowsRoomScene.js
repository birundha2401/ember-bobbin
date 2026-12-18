(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Single-screen blacksmith bellows room scene for the PLAYING state.
   * Renders the industrial forge environment and clear central playable area
   * without gameplay mechanics or levels yet.
   */
  class BellowsRoomScene {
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

      this.environment = new EmberBobbin.BellowsRoomEnvironment(config);
      this.conveyorSystem = new EmberBobbin.ConveyorSystem(config, { level: 1 });
      this.charcoalDrafts = new EmberBobbin.CharcoalDraftSystem(config, { level: 1 });
      this.bobbin = new EmberBobbin.CinderHearthBobbin(config, {
        level: 1,
        onValidActivation: () => this.conveyorSystem.registerActivation(),
        onNodeSelect: () => this.charcoalDrafts.notifyReposition(),
      });

      this._pointerPos = { x: -1, y: -1, inside: false };

      // Compact forged Home button docked cleanly in the upper-right girder
      this.homeButton = new EmberBobbin.ForgeButton({
        bounds: { x: 1094, y: 31, width: 118, height: 34 },
        label: 'HOME',
        variant: 'secondary',
        onClick: () => this.onReturnHome(),
      });
    }

    /**
     * Configures all room gameplay systems for a target level (1..5).
     * @param {number} level
     */
    configureForLevel(level) {
      this.conveyorSystem.configureForLevel(level);
      this.charcoalDrafts.configureForLevel(level);
      this.bobbin.loadSeamPattern(level);
    }

    onEnter() {
      this.homeButton.reset();
      this.conveyorSystem.reset();
      this.charcoalDrafts.reset();
      this.bobbin.reset();
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    onExit() {
      this.homeButton.cancelInput();
      this.bobbin.cancelInput();
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    onCancelInput() {
      this.homeButton.cancelInput();
      this.bobbin.cancelInput();
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    /**
     * @param {number} dt
     * @param {number} elapsed
     */
    update(dt, elapsed) {
      this.homeButton.update(dt);
      this.environment.update(dt, elapsed);
      this.conveyorSystem.update(dt);
      this.bobbin.update(dt);

      const draftResult = this.charcoalDrafts.update(dt, elapsed, {
        pointer: this._pointerPos,
        bobbinState: this.bobbin.getState(),
        nodes: this.bobbin.nodes,
      });

      if (draftResult.inDanger) {
        this.bobbin.applyHazardPenalty(
          draftResult.tensionPenalty,
          draftResult.spoolPenalty
        );
      }
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {string}
     */
    onPointerMove(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };

      if (this.bobbin.isInteracting) {
        return this.bobbin.onPointerMove(x, y);
      }

      const buttonCursor = this.homeButton.onPointerMove(x, y);
      if (buttonCursor !== 'default') {
        this.bobbin.onPointerMove(-1, -1);
        return buttonCursor;
      }

      return this.bobbin.onPointerMove(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };
      if (this.homeButton.onPointerDown(x, y)) return;
      this.bobbin.onPointerDown(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };
      this.homeButton.onPointerUp(x, y);
      this.bobbin.onPointerUp(x, y);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.key === 'Escape') {
        if (event.repeat) return;
        event.preventDefault();
        this.homeButton.activate();
        return;
      }

      this.bobbin.onKeyDown(event);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyUp(event) {
      this.bobbin.onKeyUp(event);
    }

    /**
     * Renders the complete single-screen blacksmith bellows room.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const { LOGICAL_WIDTH: w, LOGICAL_HEIGHT: h } = this.config;
      const primitives = EmberBobbin.ForgePrimitives;

      this.environment.renderBackdrop(ctx, elapsed);
      this.emberSystem.renderBackground(ctx, elapsed, 0.42);
      this.environment.renderRoom(ctx, elapsed);
      this.conveyorSystem.render(ctx, elapsed);
      this.bobbin.render(ctx, elapsed);
      this.charcoalDrafts.render(ctx, elapsed);
      this.emberSystem.renderForeground(ctx, elapsed, 0.34);

      this.homeButton.render(ctx, elapsed, this.palette, this.fonts);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }
  }

  EmberBobbin.BellowsRoomScene = BellowsRoomScene;
})(window);
