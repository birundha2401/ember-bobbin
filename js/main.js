import { GAME_STATES } from "./constants.js";
import { Game } from "./game.js";

document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  const hudLevel = document.getElementById("hud-level");
  const hudSpools = document.getElementById("hud-spools");
  const tensionFill = document.getElementById("tension-fill");
  const hudState = document.getElementById("hud-state");

  const homeScreen = document.getElementById("home-screen");
  const controlsScreen = document.getElementById("controls-screen");
  const pauseScreen = document.getElementById("pause-screen");

  const playBtn = document.getElementById("play-btn");
  const controlsBtn = document.getElementById("controls-btn");
  const backHomeBtn = document.getElementById("back-home-btn");

  const hudPauseBtn = document.getElementById("hud-pause-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartBtn = document.getElementById("restart-btn");
  const pauseHomeBtn = document.getElementById("pause-home-btn");

  function syncUI(state) {
    hudState.textContent = state;
    hudLevel.textContent = state === GAME_STATES.HOME ? "Forge" : "Level 1: Cinder Hearth";

    homeScreen.classList.toggle("hidden", state !== GAME_STATES.HOME);
    controlsScreen.classList.toggle("hidden", state !== GAME_STATES.CONTROLS);
    pauseScreen.classList.toggle("hidden", state !== GAME_STATES.PAUSED);

    const inGame = state === GAME_STATES.PLAYING || state === GAME_STATES.PAUSED;
    hudPauseBtn.disabled = !inGame;
    hudPauseBtn.textContent = state === GAME_STATES.PAUSED ? "Resume" : "Pause";
  }

  function syncProgress(wound, total, tension = 0) {
    hudSpools.textContent = `Spools: ${wound} / ${total}`;
    const remainingPct = Math.max(0, Math.min(100, (1 - tension) * 100));
    tensionFill.style.width = `${remainingPct}%`;
  }

  const game = new Game(canvas, syncUI);
  game.onProgress = syncProgress;
  syncUI(GAME_STATES.HOME);
  syncProgress(game.level.getWoundCount(), game.level.getTotalSpools(), game.level.tension);

  playBtn.addEventListener("click", () => game.start());
  controlsBtn.addEventListener("click", () => game.showControls());
  backHomeBtn.addEventListener("click", () => game.goHome());

  hudPauseBtn.addEventListener("click", () => {
    if (game.state === GAME_STATES.PLAYING) {
      game.pause();
    } else if (game.state === GAME_STATES.PAUSED) {
      game.resume();
    }
  });

  resumeBtn.addEventListener("click", () => game.resume());
  restartBtn.addEventListener("click", () => game.start());
  pauseHomeBtn.addEventListener("click", () => game.goHome());

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (game.state === GAME_STATES.PLAYING) {
        game.pause();
      } else if (game.state === GAME_STATES.PAUSED) {
        game.resume();
      } else if (game.state === GAME_STATES.CONTROLS) {
        game.goHome();
      }
    }
  });
});
