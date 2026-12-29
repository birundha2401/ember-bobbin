const GAME_STATES = {
  IDLE: "Idle",
  RUNNING: "Running",
  PAUSED: "Paused",
};

class GameApp {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.ctx = this.canvas.getContext("2d");

    this.stateLabel = document.getElementById("game-state");
    this.startOverlay = document.getElementById("start-overlay");
    this.startBtn = document.getElementById("start-btn");
    this.pauseBtn = document.getElementById("pause-btn");
    this.resetBtn = document.getElementById("reset-btn");

    this.state = GAME_STATES.IDLE;
    this.rafId = null;
    this.lastTimestamp = 0;

    this.bindEvents();
    this.render();
  }

  bindEvents() {
    this.startBtn.addEventListener("click", () => this.start());
    this.pauseBtn.addEventListener("click", () => this.togglePause());
    this.resetBtn.addEventListener("click", () => this.reset());
  }

  setState(nextState) {
    this.state = nextState;
    this.stateLabel.textContent = nextState;

    const isIdle = nextState === GAME_STATES.IDLE;
    const isPaused = nextState === GAME_STATES.PAUSED;

    this.startOverlay.classList.toggle("hidden", !isIdle);
    this.pauseBtn.disabled = isIdle;
    this.resetBtn.disabled = isIdle;
    this.pauseBtn.textContent = isPaused ? "Resume" : "Pause";
  }

  start() {
    if (this.state === GAME_STATES.RUNNING) return;
    this.setState(GAME_STATES.RUNNING);
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  togglePause() {
    if (this.state === GAME_STATES.RUNNING) {
      this.setState(GAME_STATES.PAUSED);
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.render();
    } else if (this.state === GAME_STATES.PAUSED) {
      this.start();
    }
  }

  reset() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.setState(GAME_STATES.IDLE);
    this.render();
  }

  loop(timestamp) {
    if (this.state !== GAME_STATES.RUNNING) return;

    const deltaSeconds = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    this.update(deltaSeconds);
    this.render();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  update(_dt) {
    // Gameplay update logic will be implemented here.
  }

  render() {
    const { width, height } = this.canvas;
    const ctx = this.ctx;

    ctx.fillStyle = "#0e0c0b";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#a69b90";
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`Ember Bobbin — ${this.state}`, width / 2, height / 2);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new GameApp();
});
