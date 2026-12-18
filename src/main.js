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
      this.progression = new EmberBobbin.ProgressionManager(config);
      this.audio = new EmberBobbin.ForgeAudio(config);
      this.emberSystem = new EmberBobbin.EmberSystem(config);

      this.scenes = {
        [GameStates.HOME]: new EmberBobbin.HomeScene({
          config,
          emberSystem: this.emberSystem,
          progression: this.progression,
          audio: this.audio,
          onStartGame: (selectedLevel = 1) => this.startLevel(selectedLevel),
        }),
        [GameStates.PLAYING]: new EmberBobbin.BellowsRoomScene({
          config,
          emberSystem: this.emberSystem,
          progression: this.progression,
          audio: this.audio,
          isTransitioning: () => this.stateManager.isTransitioning(),
          onReturnHome: () => this.stateManager.transitionTo(GameStates.HOME),
          onGrandVictory: () => this.enterGrandVictory(),
        }),
        [GameStates.VICTORY]: new EmberBobbin.GrandVictoryScene({
          config,
          emberSystem: this.emberSystem,
          progression: this.progression,
          audio: this.audio,
          onReplayCampaign: () => this.startLevel(1),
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
     * Starts gameplay on an unlocked target level.
     * @param {number} [level=1]
     * @returns {boolean}
     */
    startLevel(level = 1) {
      if (!this.progression.isLevelUnlocked(level)) {
        return false;
      }
      const playingScene = this.scenes[EmberBobbin.GameStates.PLAYING];
      if (playingScene && typeof playingScene.setStartingLevel === 'function') {
        if (!playingScene.setStartingLevel(level)) {
          return false;
        }
      }
      return this.stateManager.transitionTo(EmberBobbin.GameStates.PLAYING);
    }

    /**
     * Transitions to the Grand Victory screen only if Level 5 has been completed.
     * @returns {boolean}
     */
    enterGrandVictory() {
      if (!this.progression.isGrandVictoryUnlocked()) {
        return false;
      }
      return this.stateManager.transitionTo(EmberBobbin.GameStates.VICTORY);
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
      this.stateManager.subscribe((nextState, prevState) => {
        const previousScene = prevState ? this.scenes[prevState] : null;
        if (previousScene && typeof previousScene.onExit === 'function') {
          previousScene.onExit();
        }

        const nextScene = this.scenes[nextState];
        if (nextScene && typeof nextScene.onEnter === 'function') {
          nextScene.onEnter();
        }

        if (this.audio) {
          this.audio.updateWindingLoop(false);
          this.audio.setSceneMode(nextState);
        }

        this.canvasManager.setCursor('default');
      });
    }

    /**
     * Binds pointer and keyboard events mapped through CanvasManager.
     * @param {HTMLCanvasElement} canvas
     */
    _bindInputEvents(canvas) {
      const cancelSceneInput = () => {
        const scene = this._getActiveScene();
        if (scene && typeof scene.onCancelInput === 'function') {
          scene.onCancelInput();
        }
        this.canvasManager.setCursor('default');
      };

      canvas.addEventListener('pointermove', (event) => {
        if (this.stateManager.isTransitioning()) {
          this.canvasManager.setCursor('default');
          return;
        }
        const { x, y, inside } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        if (!inside) {
          cancelSceneInput();
          return;
        }
        const scene = this._getActiveScene();
        const cursor = scene.onPointerMove ? scene.onPointerMove(x, y) : 'default';
        this.canvasManager.setCursor(cursor || 'default');
      });

      canvas.addEventListener('pointerdown', (event) => {
        this.audio.unlock();
        if (this.stateManager.isTransitioning()) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        const { x, y, inside } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        if (!inside) return;
        const scene = this._getActiveScene();
        if (scene.onPointerDown) {
          scene.onPointerDown(x, y);
        }
      });

      global.addEventListener('pointerup', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (this.stateManager.isTransitioning()) {
          cancelSceneInput();
          return;
        }
        const { x, y } = this.canvasManager.clientToLogical(event.clientX, event.clientY);
        const scene = this._getActiveScene();
        if (scene.onPointerUp) {
          scene.onPointerUp(x, y);
        }
      });

      canvas.addEventListener('pointerleave', cancelSceneInput);
      canvas.addEventListener('pointercancel', cancelSceneInput);
      global.addEventListener('blur', cancelSceneInput);

      global.addEventListener('keydown', (event) => {
        this.audio.unlock();
        if (!event.repeat && (event.key === 'm' || event.key === 'M' || event.code === 'KeyM')) {
          this.audio.toggleMute();
          return;
        }
        if (this.stateManager.isTransitioning()) return;
        const scene = this._getActiveScene();
        if (scene.onKeyDown) {
          scene.onKeyDown(event);
        }
      });

      global.addEventListener('keyup', (event) => {
        if (this.stateManager.isTransitioning()) {
          cancelSceneInput();
          return;
        }
        const scene = this._getActiveScene();
        if (scene.onKeyUp) {
          scene.onKeyUp(event);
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
      this.audio.update(dt);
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
