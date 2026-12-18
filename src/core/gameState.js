(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Enumerated game states.
   * Gameplay/level states can be added here cleanly as the project grows.
   */
  const GameStates = Object.freeze({
    HOME: 'HOME',
    PLAYING: 'PLAYING',
    VICTORY: 'VICTORY',
  });

  /**
   * Smooth cubic easing in [0, 1].
   * @param {number} t
   * @returns {number}
   */
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /**
   * Manages the active game state, validated transitions, and fade timing.
   */
  class GameStateManager {
    /**
     * @param {string} [initialState=GameStates.HOME]
     */
    constructor(initialState = GameStates.HOME) {
      this._validateState(initialState);
      this.currentState = initialState;
      this.previousState = null;
      this._listeners = new Set();

      this.transition = {
        active: false,
        phase: 'idle', // 'idle' | 'out' | 'in'
        alpha: 0,
        duration: 0.3,
        elapsed: 0,
        targetState: null,
      };
    }

    /**
     * Returns true while a screen transition is in progress.
     * @returns {boolean}
     */
    isTransitioning() {
      return this.transition.active;
    }

    /**
     * Validates that a state key belongs to GameStates.
     * @param {string} state
     */
    _validateState(state) {
      if (!Object.values(GameStates).includes(state)) {
        throw new Error(`Invalid game state: "${state}"`);
      }
    }

    /**
     * Subscribe to state change notifications.
     * @param {(nextState: string, prevState: string | null) => void} listener
     * @returns {() => void} Unsubscribe callback.
     */
    subscribe(listener) {
      this._listeners.add(listener);
      return () => this._listeners.delete(listener);
    }

    /**
     * Immediately transitions to a target state and notifies listeners.
     * @param {string} nextState
     * @returns {boolean} True if state changed.
     */
    setState(nextState) {
      this._validateState(nextState);
      if (nextState === this.currentState) return false;

      this.previousState = this.currentState;
      this.currentState = nextState;

      for (const listener of this._listeners) {
        listener(this.currentState, this.previousState);
      }
      return true;
    }

    /**
     * Starts a smooth fade transition into a target state.
     * Ignores duplicate or conflicting requests while already transitioning
     * or when already in the target state.
     * @param {string} nextState
     * @param {number} [duration=0.3] Half-transition duration in seconds.
     * @returns {boolean} True if transition was started; false if ignored.
     */
    transitionTo(nextState, duration = 0.3) {
      this._validateState(nextState);
      if (this.transition.active || nextState === this.currentState) {
        return false;
      }

      this.transition.active = true;
      this.transition.phase = 'out';
      this.transition.duration = Math.max(0.05, duration);
      this.transition.elapsed = 0;
      this.transition.alpha = 0;
      this.transition.targetState = nextState;
      return true;
    }

    /**
     * Advances active state transition fades.
     * @param {number} dt Delta time in seconds.
     */
    update(dt) {
      const tr = this.transition;
      if (!tr.active) return;

      tr.elapsed += dt;
      const progress = Math.min(1, tr.elapsed / tr.duration);
      const eased = easeInOutCubic(progress);

      if (tr.phase === 'out') {
        tr.alpha = eased;
        if (progress >= 1) {
          this.setState(tr.targetState);
          tr.phase = 'in';
          tr.elapsed = 0;
          tr.alpha = 1;
        }
      } else if (tr.phase === 'in') {
        tr.alpha = 1 - eased;
        if (progress >= 1) {
          tr.active = false;
          tr.phase = 'idle';
          tr.alpha = 0;
          tr.targetState = null;
        }
      }
    }

    /**
     * Renders the transition fade overlay if a transition is active.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     */
    renderTransition(ctx, width, height) {
      if (!this.transition.active || this.transition.alpha <= 0) return;

      const alpha = this.transition.alpha;
      ctx.save();
      ctx.fillStyle = `rgba(8, 5, 4, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);

      // Subtle warm forge ember glow during peak of cross-fade
      const emberGlow = Math.sin(alpha * Math.PI) * 0.14;
      if (emberGlow > 0.005) {
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.65,
          20,
          width * 0.5,
          height * 0.5,
          width * 0.55
        );
        grad.addColorStop(0, `rgba(255, 108, 28, ${emberGlow.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore();
    }
  }

  EmberBobbin.GameStates = GameStates;
  EmberBobbin.GameStateManager = GameStateManager;
})(window);
