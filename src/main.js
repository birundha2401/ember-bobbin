(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Application entry point: wires Canvas, State Management, Scenes, Input,
   * and the main requestAnimationFrame rendering loop.
   */
  class EmberBobbinApp {
    /**
     * @param {HTMLCanvasElement} canvasElement
     */
    constructor(canvasElement) {
      const config = EmberBobbin.CONFIG;
      const GameStates = EmberBobbin.GameStates;

      this.config = config;
      this.canvasManager = new EmberBobbin.CanvasManager(canvasElement, config);
      this.stateManager = new EmberBobbin.GameStateManager(GameStates.HOME);
      this.emberSystem = new EmberBobbin.EmberSystem(config);

      this.scenes = {
        [GameStates.HOME]: new EmberBobbin.HomeScene({
          config,
          emberSystem: this.emberSystem,
          onStartGame: () => this.stateManager.transitionTo(GameStates.PLAYING),
        }),
        [GameStates.PLAYING]: new EmberBobbin.ForgeReadyScene({
          config,
          emberSystem: this.emberSystem,
          onReturnHome: () => this.stateManager.transitionTo(GameStates.HOME),
        }),
      };

      this.lastTimestamp = 0;
      this.elapsedTime = 0;
      this._rafId = null;

      this._bindStateEvents();
      this._bindInputEvents(canvasElement);
      this._getActiveScene().onEnter();
    }

    /**
     * @returns {object}
     */
    _getActiveScene() {
      return this.scenes[this.stateManager.currentState];
    }

    /**
     * Subscribes to state changes to run scene lifecycle hooks.
     */
    _bindStateEvents() {
      this.stateManager.subscribe((nextState) => {
        const scene = this.scenes[nextState];
        if (scene && typeof scene.onEnter === 'function') {
          scene.onEnter();
        }
        this.canvasManager.setCursor('default');
      });
    }

    /**
     * Binds pointer and keyboard events mapped through CanvasManager.
     * @param {HTMLCanvasElement} canvas
     */
    _bindInputEvents(canvas) {
      canvas.addEventListener('pointermove', (event) => {
        if (this.stateManager.transition.active) return;
        const { x, y, inside } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        if (!inside) {
          this.canvasManager.setCursor('default');
          return;
        }
        const scene = this._getActiveScene();
        const cursor = scene.onPointerMove ? scene.onPointerMove(x, y) : 'default';
        this.canvasManager.setCursor(cursor || 'default');
      });

      canvas.addEventListener('pointerdown', (event) => {
        if (this.stateManager.transition.active) return;
        const { x, y, inside } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        if (!inside) return;
        const scene = this._getActiveScene();
        if (scene.onPointerDown) {
          scene.onPointerDown(x, y);
        }
      });

      global.addEventListener('pointerup', (event) => {
        if (this.stateManager.transition.active) return;
        const { x, y } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        const scene = this._getActiveScene();
        if (scene.onPointerUp) {
          scene.onPointerUp(x, y);
        }
      });

      canvas.addEventListener('pointerleave', () => {
        const scene = this._getActiveScene();
        if (scene.onPointerMove) {
          scene.onPointerMove(-1, -1);
        }
        this.canvasManager.setCursor('default');
      });

      global.addEventListener('keydown', (event) => {
        if (this.stateManager.transition.active) return;
        const scene = this._getActiveScene();
        if (scene.onKeyDown) {
          scene.onKeyDown(event);
        }
      });
    }

    /**
     * Starts the requestAnimationFrame rendering loop.
     */
    start() {
      if (this._rafId !== null) return;

      const tick = (timestamp) => {
        if (this.lastTimestamp === 0) {
          this.lastTimestamp = timestamp;
        }

        const rawDt = (timestamp - this.lastTimestamp) / 1000;
        this.lastTimestamp = timestamp;
        const dt = Math.min(Math.max(0, rawDt), this.config.MAX_DELTA_TIME);
        this.elapsedTime += dt;

        this._update(dt);
        this._render();

        this._rafId = global.requestAnimationFrame(tick);
      };

      this._rafId = global.requestAnimationFrame(tick);
    }

    /**
     * Advances simulation state for the current frame.
     * @param {number} dt
     */
    _update(dt) {
      this.stateManager.update(dt);
      this.emberSystem.update(dt, this.elapsedTime);

      const scene = this._getActiveScene();
      if (scene && typeof scene.update === 'function') {
        scene.update(dt, this.elapsedTime);
      }
    }

    /**
     * Renders the active scene and any state-transition overlay.
     */
    _render() {
      const ctx = this.canvasManager.beginFrame();
      const scene = this._getActiveScene();

      if (scene && typeof scene.render === 'function') {
        scene.render(ctx, this.elapsedTime);
      }

      this.stateManager.renderTransition(
        ctx,
        this.config.LOGICAL_WIDTH,
        this.config.LOGICAL_HEIGHT
      );
    }
  }

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      throw new Error('Could not find #game-canvas element.');
    }

    const app = new EmberBobbinApp(canvas);
    app.start();

    // Expose read-only reference for debugging/inspection
    EmberBobbin.app = app;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})(window);
