import { CANVAS_WIDTH, CANVAS_HEIGHT, GAME_STATES } from "./constants.js";
import { CinderHearthLevel } from "./level1.js";
import { MoltenFoundryLevel } from "./level2.js";
import { sfx } from "./audio.js";

const LEVELS = [CinderHearthLevel, MoltenFoundryLevel];

export class Game {
  constructor(canvas, onStateChange) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext("2d");

    this.onStateChange = onStateChange;
    this.state = GAME_STATES.HOME;
    this.levelIndex = 0;
    this.level = new LEVELS[this.levelIndex]();

    this.rafId = null;
    this.lastTimestamp = 0;

    this.keys = {
      left: false,
      right: false,
      jump: false,
      windHeld: false,
      unwindHeld: false,
      activeChannel: 1,
    };

    this.bindKeyboard();
    this.render();
  }

  bindKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.keys.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.keys.right = true;
      if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
        if (this.state === GAME_STATES.PLAYING) e.preventDefault();
        this.keys.jump = true;
      }
      if (e.code === "KeyE" || e.code === "Enter") {
        if (this.state === GAME_STATES.PLAYING) e.preventDefault();
        this.keys.windHeld = true;
      }
      if (e.code === "KeyQ" || e.code === "Backspace") {
        if (this.state === GAME_STATES.PLAYING) e.preventDefault();
        this.keys.unwindHeld = true;
      }
      if (e.code === "Digit1") this.keys.activeChannel = 1;
      if (e.code === "Digit2") this.keys.activeChannel = 2;
      if (e.code === "Tab") {
        e.preventDefault();
        this.keys.activeChannel = this.keys.activeChannel === 1 ? 2 : 1;
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.keys.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.keys.right = false;
      if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
        this.keys.jump = false;
      }
      if (e.code === "KeyE" || e.code === "Enter") this.keys.windHeld = false;
      if (e.code === "KeyQ" || e.code === "Backspace") this.keys.unwindHeld = false;
    });
  }

  setState(nextState) {
    this.state = nextState;
    if (this.onStateChange) {
      this.onStateChange(nextState);
    }
  }

  start(levelIndex = this.levelIndex) {
    this.levelIndex = levelIndex;
    this.level = new LEVELS[this.levelIndex]();
    this.setState(GAME_STATES.PLAYING);
    this.startLoop();
  }

  nextLevel() {
    if (this.levelIndex + 1 < LEVELS.length) {
      this.start(this.levelIndex + 1);
    }
  }

  hasNextLevel() {
    return this.levelIndex + 1 < LEVELS.length;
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
    this.levelIndex = 0;
    this.level = new LEVELS[this.levelIndex]();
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

    this.level.update(dt, this.keys);
    if (this.onProgress) {
      this.onProgress(
        this.level.getWoundCount(),
        this.level.getTotalSpools(),
        this.level.tension,
        this.level.score,
        this.level.timeRemaining,
        this.keys.activeChannel,
        this.level.threadRemaining / this.level.maxThread,
        this.level.player.health,
        this.level.player.maxHealth
      );
    }

    if (this.level.completed) {
      sfx.playVictory();
      this.stopLoop();
      this.setState(GAME_STATES.COMPLETED);
    } else if (this.level.gameOver) {
      sfx.playGameOver();
      this.stopLoop();
      this.setState(GAME_STATES.GAME_OVER);
    }

    this.render();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  render() {
    this.ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.level.render(this.ctx);
  }
}
