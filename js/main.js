import { GAME_STATES } from "./constants.js";
import { Game } from "./game.js";

document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  const hudLevel = document.getElementById("hud-level");
  const hudHp = document.getElementById("hud-hp");
  const hudThread = document.getElementById("hud-thread");
  const hudChannel = document.getElementById("hud-channel");
  const hudScore = document.getElementById("hud-score");
  const hudTimer = document.getElementById("hud-timer");
  const hudSpools = document.getElementById("hud-spools");
  const tensionFill = document.getElementById("tension-fill");
  const hudState = document.getElementById("hud-state");

  const homeScreen = document.getElementById("home-screen");
  const controlsScreen = document.getElementById("controls-screen");
  const pauseScreen = document.getElementById("pause-screen");
  const completeScreen = document.getElementById("complete-screen");
  const gameOverScreen = document.getElementById("gameover-screen");

  const pauseStats = document.getElementById("pause-stats");
  const completeKicker = document.getElementById("complete-kicker");
  const completeTitle = document.getElementById("complete-title");
  const completeStats = document.getElementById("complete-stats");
  const gameOverStats = document.getElementById("gameover-stats");

  const playBtn = document.getElementById("play-btn");
  const controlsBtn = document.getElementById("controls-btn");
  const backHomeBtn = document.getElementById("back-home-btn");

  const hudPauseBtn = document.getElementById("hud-pause-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartBtn = document.getElementById("restart-btn");
  const pauseHomeBtn = document.getElementById("pause-home-btn");
  const completeRestartBtn = document.getElementById("complete-restart-btn");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const completeHomeBtn = document.getElementById("complete-home-btn");
  const gameoverRestartBtn = document.getElementById("gameover-restart-btn");
  const gameoverHomeBtn = document.getElementById("gameover-home-btn");

  function formatTime(seconds) {
    const s = Math.ceil(seconds);
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function syncUI(state) {
    hudState.textContent = state;
    hudLevel.textContent = state === GAME_STATES.HOME ? "Forge" : game.level.name;

    homeScreen.classList.toggle("hidden", state !== GAME_STATES.HOME);
    controlsScreen.classList.toggle("hidden", state !== GAME_STATES.CONTROLS);
    pauseScreen.classList.toggle("hidden", state !== GAME_STATES.PAUSED);
    completeScreen.classList.toggle("hidden", state !== GAME_STATES.COMPLETED);
    gameOverScreen.classList.toggle("hidden", state !== GAME_STATES.GAME_OVER);

    const inGame = state === GAME_STATES.PLAYING || state === GAME_STATES.PAUSED;
    hudPauseBtn.disabled = !inGame;
    hudPauseBtn.textContent = state === GAME_STATES.PAUSED ? "Resume" : "Pause";

    if (state === GAME_STATES.PAUSED || state === GAME_STATES.COMPLETED || state === GAME_STATES.GAME_OVER) {
      const displayTime = state === GAME_STATES.GAME_OVER ? "00:00" : formatTime(game.level.timeRemaining);
      const summary = `Score: ${game.level.score}  |  Time: ${displayTime}`;
      pauseStats.textContent = summary;
      completeStats.textContent = summary;
      gameOverStats.textContent = summary;
      const hasNext = game.hasNextLevel();
      nextLevelBtn.classList.toggle("hidden", !hasNext);
      if (state === GAME_STATES.COMPLETED) {
        completeKicker.textContent = hasNext ? "LEVEL COMPLETE" : "GRAND VICTORY!";
        completeTitle.textContent = hasNext ? "Forge Cleared!" : "Master of the Ember Forge!";
      }
    }
  }

  function syncProgress(
    wound,
    total,
    tension = 0,
    score = 0,
    timeRemaining = 90,
    channel = 1,
    threadRatio = 1,
    hp = 3,
    maxHp = 3
  ) {
    hudSpools.textContent = `Spools: ${wound} / ${total}`;
    hudScore.textContent = `Score: ${score}`;
    hudTimer.textContent = `Time: ${formatTime(timeRemaining)}`;
    hudThread.textContent = `Thread: ${Math.round(threadRatio * 100)}%`;
    hudHp.textContent = `HP: ${hp} / ${maxHp}`;
    hudChannel.textContent = channel === 2 ? "Path: 2 (Arc)" : "Path: 1 (Ember)";
    const remainingPct = Math.max(0, Math.min(100, (1 - tension) * 100));
    tensionFill.style.width = `${remainingPct}%`;
  }

  const game = new Game(canvas, syncUI);
  game.onProgress = syncProgress;
  syncUI(GAME_STATES.HOME);
  syncProgress(
    game.level.getWoundCount(),
    game.level.getTotalSpools(),
    game.level.tension,
    game.level.score,
    game.level.timeRemaining
  );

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
  completeRestartBtn.addEventListener("click", () => {
    game.start(game.hasNextLevel() ? game.levelIndex : 0);
  });
  nextLevelBtn.addEventListener("click", () => game.nextLevel());
  completeHomeBtn.addEventListener("click", () => game.goHome());
  gameoverRestartBtn.addEventListener("click", () => game.start());
  gameoverHomeBtn.addEventListener("click", () => game.goHome());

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
