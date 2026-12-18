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
  });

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
        duration: 0.28,
        elapsed: 0,
        targetState: null,
      };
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
     */
    setState(nextState) {
      this._validateState(nextState);
      if (nextState === this.currentState) return;

      this.previousState = this.currentState;
      this.currentState = nextState;

      for (const listener of this._listeners) {
        listener(this.currentState, this.previousState);
      }
    }

    /**
     * Starts a smooth fade transition into a target state.
     * @param {string} nextState
     * @param {number} [duration=0.28] Half-transition duration in seconds.
     */
    transitionTo(nextState, duration = 0.28) {
      this._validateState(nextState);
      if (nextState === this.currentState && !this.transition.active) return;
      if (this.transition.active && this.transition.targetState === nextState) return;

      this.transition.active = true;
      this.transition.phase = 'out';
      this.transition.duration = Math.max(0.05, duration);
      this.transition.elapsed = 0;
      this.transition.targetState = nextState;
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

      if (tr.phase === 'out') {
        tr.alpha = progress;
        if (progress >= 1) {
          this.setState(tr.targetState);
          tr.phase = 'in';
          tr.elapsed = 0;
          tr.alpha = 1;
        }
      } else if (tr.phase === 'in') {
        tr.alpha = 1 - progress;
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

      ctx.save();
      ctx.fillStyle = `rgba(8, 5, 4, ${this.transition.alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  EmberBobbin.GameStates = GameStates;
  EmberBobbin.GameStateManager = GameStateManager;
})(window);
