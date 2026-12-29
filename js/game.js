import { CANVAS_WIDTH, CANVAS_HEIGHT, GAME_STATES } from "./constants.js";
import { CinderHearthLevel } from "./level1.js";

export class Game {
  constructor(canvas, onStateChange) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext("2d");

    this.onStateChange = onStateChange;
    this.state = GAME_STATES.HOME;
    this.level = new CinderHearthLevel();

    this.rafId = null;
    this.lastTimestamp = 0;

    this.render();
  }

  setState(nextState) {
    this.state = nextState;
    if (this.onStateChange) {
      this.onStateChange(nextState);
    }
  }

  start() {
    this.level = new CinderHearthLevel();
    this.setState(GAME_STATES.PLAYING);
    this.startLoop();
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED) return;
    this.setState(GAME_STATES.PLAYING);
    this.startLoop();
  }

  pause() {
    if (this.state !== GAME_STATES.PLAYING) return;
    this.stopLoop();
    this.setState(GAME_STATES.PAUSED);
    this.render();
  }

  goHome() {
    this.stopLoop();
    this.level = new CinderHearthLevel();
    this.setState(GAME_STATES.HOME);
    this.render();
  }

  showControls() {
    this.setState(GAME_STATES.CONTROLS);
  }

  startLoop() {
    this.stopLoop();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  loop(timestamp) {
    if (this.state !== GAME_STATES.PLAYING) return;

    const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;

    this.level.update(dt);
    this.render();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  render() {
    this.ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.level.render(this.ctx);
  }
}
