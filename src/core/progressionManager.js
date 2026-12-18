(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Manages sequential unlocking across Levels 1..5, per-level completion records,
   * and gating for Grand Victory (strictly unlocked only upon completing Level 5).
   */
  class ProgressionManager {
    /**
     * @param {object} config
     */
    constructor(config) {
      this.config = config;
      const levelKeys = config && config.LEVELS ? Object.keys(config.LEVELS).map(Number) : [1, 2, 3, 4, 5];
      this.maxLevel = Math.max(...levelKeys);
      this.reset();
    }

    /**
     * Resets progression to the initial state (only Level 1 unlocked, Grand Victory locked).
     */
    reset() {
      this.highestUnlockedLevel = 1;
      this.completedLevels = new Set();
      this.levelRecords = {};
      this.grandVictoryUnlocked = false;
    }

    /**
     * Normalizes an arbitrary numeric level into an integer or null if invalid.
     * @param {number} level
     * @returns {number | null}
     */
    _normalizeLevel(level) {
      const n = Math.floor(Number(level));
      if (!Number.isFinite(n) || n < 1 || n > this.maxLevel) {
        return null;
      }
      return n;
    }

    /**
     * @param {number} level
     * @returns {boolean} True if `level` has been unlocked sequentially.
     */
    isLevelUnlocked(level) {
      const n = this._normalizeLevel(level);
      if (n === null) return false;
      return n <= this.highestUnlockedLevel;
    }

    /**
     * @param {number} level
     * @returns {boolean} True if `level` has been completed at least once.
     */
    isLevelCompleted(level) {
      const n = this._normalizeLevel(level);
      if (n === null) return false;
      return this.completedLevels.has(n);
    }

    /**
     * @returns {boolean} True only after completing Level 5.
     */
    isGrandVictoryUnlocked() {
      return this.grandVictoryUnlocked === true && this.completedLevels.has(this.maxLevel);
    }

    /**
     * @param {number} level
     * @returns {object | null} Stored best completion metrics for `level`.
     */
    getLevelRecord(level) {
      const n = this._normalizeLevel(level);
      if (n === null) return null;
      return this.levelRecords[n] || null;
    }

    /**
     * Records verified completion of an unlocked level, sequentially unlocking
     * the next level or unlocking Grand Victory only after Level 5.
     * @param {number} level
     * @param {object} [stats]
     * @returns {{
     *   accepted: boolean,
     *   completedLevel: number | null,
     *   unlockedLevel: number | null,
     *   newlyUnlocked: boolean,
     *   grandVictoryUnlocked: boolean
     * }}
     */
    recordLevelCompletion(level, stats = {}) {
      const n = this._normalizeLevel(level);
      if (n === null || !this.isLevelUnlocked(n)) {
        return {
          accepted: false,
          completedLevel: null,
          unlockedLevel: null,
          newlyUnlocked: false,
          grandVictoryUnlocked: this.isGrandVictoryUnlocked(),
        };
      }

      this.completedLevels.add(n);

      const prev = this.levelRecords[n];
      const timeSeconds = Number.isFinite(stats.timeSeconds) ? stats.timeSeconds : 0;
      const remainingSpool = Number.isFinite(stats.remainingSpool) ? stats.remainingSpool : 0;

      if (!prev || timeSeconds < prev.bestTimeSeconds) {
        this.levelRecords[n] = {
          level: n,
          title: stats.title || (this.config.LEVELS[n] ? this.config.LEVELS[n].title : `LEVEL ${n}`),
          bestTimeSeconds: timeSeconds,
          lastTimeSeconds: timeSeconds,
          remainingSpool,
          maxSpool: Number.isFinite(stats.maxSpool) ? stats.maxSpool : 0,
          completedSections: Number.isFinite(stats.completedSections) ? stats.completedSections : 0,
          totalSections: Number.isFinite(stats.totalSections) ? stats.totalSections : 0,
        };
      } else {
        this.levelRecords[n] = {
          ...prev,
          lastTimeSeconds: timeSeconds,
          remainingSpool: Math.max(prev.remainingSpool, remainingSpool),
        };
      }

      let unlockedLevel = null;
      let newlyUnlocked = false;
      if (n < this.maxLevel) {
        unlockedLevel = n + 1;
        if (unlockedLevel > this.highestUnlockedLevel) {
          this.highestUnlockedLevel = unlockedLevel;
          newlyUnlocked = true;
        }
      } else if (n === this.maxLevel) {
        this.grandVictoryUnlocked = true;
      }

      return {
        accepted: true,
        completedLevel: n,
        unlockedLevel,
        newlyUnlocked,
        grandVictoryUnlocked: this.isGrandVictoryUnlocked(),
      };
    }

    /**
     * Returns total recorded time across all completed levels.
     * @returns {number}
     */
    getTotalBestTime() {
      let total = 0;
      for (let lvl = 1; lvl <= this.maxLevel; lvl++) {
        if (this.levelRecords[lvl]) {
          total += this.levelRecords[lvl].bestTimeSeconds || 0;
        }
      }
      return total;
    }

    /**
     * @returns {object} Read-only snapshot of progression state.
     */
    getSnapshot() {
      return {
        maxLevel: this.maxLevel,
        highestUnlockedLevel: this.highestUnlockedLevel,
        completedLevels: Array.from(this.completedLevels).sort((a, b) => a - b),
        grandVictoryUnlocked: this.isGrandVictoryUnlocked(),
        levelRecords: { ...this.levelRecords },
      };
    }
  }

  EmberBobbin.ProgressionManager = ProgressionManager;
})(window);
