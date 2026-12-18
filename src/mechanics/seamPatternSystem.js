(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Curated seam pattern definitions reusable across all 5 levels.
   * Each level increases pattern length and rhythmic variety.
   */
  const LEVEL_SEAM_PATTERNS = Object.freeze({
    1: Object.freeze({
      level: 1,
      name: 'CINDER WEAVE',
      sequence: Object.freeze(['cinder', 'hearth', 'cinder', 'hearth']),
    }),
    2: Object.freeze({
      level: 2,
      name: 'BURNING BELLOWS WEAVE',
      sequence: Object.freeze(['cinder', 'bellows', 'hearth', 'cinder', 'bellows', 'bellows', 'hearth']),
    }),
    3: Object.freeze({
      level: 3,
      name: 'CROSSWIND WEAVE',
      sequence: Object.freeze(['cinder', 'hearth', 'bellows', 'hearth', 'cinder', 'bellows', 'cinder', 'hearth']),
    }),
    4: Object.freeze({
      level: 4,
      name: 'QUENCHED QUAD LOCK',
      sequence: Object.freeze(['cinder', 'bellows', 'hearth', 'anvil', 'cinder', 'anvil', 'bellows', 'hearth', 'anvil']),
    }),
    5: Object.freeze({
      level: 5,
      name: 'MASTER HEARTH BRAID',
      sequence: Object.freeze([
        'cinder',
        'anvil',
        'bellows',
        'hearth',
        'bellows',
        'anvil',
        'cinder',
        'hearth',
        'anvil',
        'bellows',
      ]),
    }),
  });

  const NODE_DISPLAY_META = Object.freeze({
    cinder: Object.freeze({ shortCode: '1', label: 'CINDER', tileLabel: '1·C' }),
    hearth: Object.freeze({ shortCode: '2', label: 'HEARTH', tileLabel: '2·H' }),
    bellows: Object.freeze({ shortCode: '3', label: 'BELLOWS', tileLabel: '3·B' }),
    anvil: Object.freeze({ shortCode: '4', label: 'ANVIL', tileLabel: '4·A' }),
  });

  /**
   * Deterministic generator for procedural seam patterns when custom lengths or
   * variations are requested.
   * @param {number} seed
   * @returns {() => number}
   */
  function createSeededRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Manages target seam pattern generation, required sequence tracking,
   * completed/remaining section counts, and correct/incorrect feedback.
   */
  class SeamPatternSystem {
    /**
     * @param {{ validNodeIds?: string[], level?: number }} [options]
     */
    constructor(options = {}) {
      this.validNodeIds = Array.isArray(options.validNodeIds) && options.validNodeIds.length > 0
        ? [...options.validNodeIds]
        : ['cinder', 'hearth'];

      this.level = 1;
      this.patternName = '';
      this.sections = [];
      this.currentIndex = 0;
      this.correctCount = 0;
      this.mistakeCount = 0;

      this.feedback = {
        status: 'idle', // 'idle' | 'correct' | 'incorrect' | 'complete'
        message: '',
        timer: 0,
        lastAttemptNodeId: null,
        lastCompletedIndex: -1,
      };

      this.loadLevelPattern(options.level || 1);
    }

    /**
     * Returns a copy of the pattern preset for levels 1..5.
     * Clamps out-of-range level numbers cleanly to 1..5.
     * @param {number} level
     * @returns {{ level: number, name: string, sequence: string[] }}
     */
    static getPresetForLevel(level) {
      const clampedLevel = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      const preset = LEVEL_SEAM_PATTERNS[clampedLevel];
      return {
        level: preset.level,
        name: preset.name,
        sequence: [...preset.sequence],
      };
    }

    /**
     * Generates a valid target seam pattern for a given level (1..5),
     * optionally using procedural generation when `procedural: true` is passed.
     * @param {{ level?: number, length?: number, seed?: number, procedural?: boolean, name?: string }} [opts]
     * @returns {{ level: number, name: string, sequence: string[] }}
     */
    generatePattern(opts = {}) {
      const level = Math.min(5, Math.max(1, Math.floor(Number(opts.level) || 1)));
      if (!opts.procedural && !opts.length) {
        return SeamPatternSystem.getPresetForLevel(level);
      }

      const targetLength = Math.max(2, Math.min(12, Math.floor(opts.length || (2 + level * 2))));
      const rng = createSeededRng(opts.seed || level * 9173);
      const sequence = [];
      let streak = 0;
      let prevId = null;

      for (let i = 0; i < targetLength; i++) {
        let pickIndex = Math.floor(rng() * this.validNodeIds.length);
        let candidate = this.validNodeIds[pickIndex];

        // Cap consecutive same-node repeats at 2 for playable rhythm
        if (candidate === prevId && streak >= 2) {
          candidate = this.validNodeIds[(pickIndex + 1) % this.validNodeIds.length];
        }

        // Ensure patterns never consist solely of one node
        if (i === targetLength - 1 && sequence.every((id) => id === candidate)) {
          candidate = this.validNodeIds.find((id) => id !== candidate) || candidate;
        }

        streak = candidate === prevId ? streak + 1 : 1;
        prevId = candidate;
        sequence.push(candidate);
      }

      return {
        level,
        name: opts.name || `FORGE SEAM L${level}`,
        sequence,
      };
    }

    /**
     * Updates allowed node IDs (e.g., 2 nodes on Level 1, 3 nodes on Levels 2..5).
     * @param {string[]} nodeIds
     */
    setValidNodeIds(nodeIds) {
      if (Array.isArray(nodeIds) && nodeIds.length > 0) {
        this.validNodeIds = [...nodeIds];
      }
    }

    /**
     * Loads the preset seam pattern for a level (1..5) and resets progress.
     * @param {number} level
     */
    loadLevelPattern(level) {
      const pattern = SeamPatternSystem.getPresetForLevel(level);
      for (const id of pattern.sequence) {
        if (!this.validNodeIds.includes(id)) {
          this.validNodeIds.push(id);
        }
      }
      this.setPattern(pattern);
    }

    /**
     * Applies a custom or generated pattern object as the active target pattern.
     * @param {{ level?: number, name?: string, sequence: string[] }} pattern
     */
    setPattern(pattern) {
      if (!pattern || !Array.isArray(pattern.sequence) || pattern.sequence.length === 0) {
        throw new Error('SeamPatternSystem requires a non-empty sequence.');
      }

      for (const nodeId of pattern.sequence) {
        if (!this.validNodeIds.includes(nodeId)) {
          throw new Error(`Unknown nodeId "${nodeId}" in seam pattern.`);
        }
      }

      this.level = pattern.level || 1;
      this.patternName = pattern.name || 'SEAM PATTERN';
      this.currentIndex = 0;
      this.correctCount = 0;
      this.mistakeCount = 0;

      this.sections = pattern.sequence.map((nodeId, index) => {
        const meta = NODE_DISPLAY_META[nodeId] || {
          shortCode: String(index + 1),
          label: nodeId.toUpperCase(),
          tileLabel: nodeId.slice(0, 2).toUpperCase(),
        };
        return {
          index,
          nodeId,
          shortCode: meta.shortCode,
          label: meta.label,
          tileLabel: meta.tileLabel,
          status: index === 0 ? 'current' : 'remaining',
          flash: 0,
        };
      });

      this.feedback = {
        status: 'idle',
        message: '',
        timer: 0,
        lastAttemptNodeId: null,
        lastCompletedIndex: -1,
      };
    }

    /**
     * Resets progress on the currently loaded pattern without advancing levels.
     */
    reset() {
      this.setPattern({
        level: this.level,
        name: this.patternName,
        sequence: this.sections.map((s) => s.nodeId),
      });
    }

    /**
     * @returns {string | null} Next required node ID, or null if pattern is complete.
     */
    getCurrentTargetNodeId() {
      if (this.isComplete()) return null;
      return this.sections[this.currentIndex].nodeId;
    }

    /**
     * @returns {boolean}
     */
    isComplete() {
      return this.sections.length > 0 && this.currentIndex >= this.sections.length;
    }

    /**
     * @returns {number}
     */
    getCompletedCount() {
      return this.currentIndex;
    }

    /**
     * @returns {number}
     */
    getRemainingCount() {
      return Math.max(0, this.sections.length - this.currentIndex);
    }

    /**
     * @returns {Array<object>}
     */
    getCompletedSections() {
      return this.sections.slice(0, this.currentIndex);
    }

    /**
     * @returns {Array<object>}
     */
    getRemainingSections() {
      return this.sections.slice(this.currentIndex);
    }

    /**
     * Returns normalized [0, 1] pattern completion including optional partial wrap fraction.
     * @param {number} [activeWrapFraction=0]
     * @returns {number}
     */
    getProgress(activeWrapFraction = 0) {
      if (this.sections.length === 0) return 0;
      if (this.isComplete()) return 1;
      const partial = Math.max(0, Math.min(1, activeWrapFraction));
      return Math.min(1, (this.currentIndex + partial) / this.sections.length);
    }

    /**
     * Validates whether activating `nodeId` matches the current required pattern section.
     * @param {string | null} nodeId
     * @returns {{ valid: boolean, reason: string | null, expectedNodeId: string | null }}
     */
    validateActivation(nodeId) {
      if (this.isComplete()) {
        return {
          valid: false,
          reason: 'SEAM COMPLETE',
          expectedNodeId: null,
        };
      }

      const expectedNodeId = this.getCurrentTargetNodeId();
      if (!nodeId || !this.validNodeIds.includes(nodeId)) {
        return {
          valid: false,
          reason: 'INVALID NODE',
          expectedNodeId,
        };
      }

      if (nodeId !== expectedNodeId) {
        const meta = NODE_DISPLAY_META[expectedNodeId];
        const expectedLabel = meta ? `[${meta.shortCode}] ${meta.label}` : expectedNodeId.toUpperCase();
        return {
          valid: false,
          reason: `USE ${expectedLabel}`,
          expectedNodeId,
        };
      }

      return {
        valid: true,
        reason: null,
        expectedNodeId,
      };
    }

    /**
     * Records a completed wrap attempt for `nodeId`.
     * Advances completed/remaining sections if valid; records a mistake if invalid.
     * @param {string} nodeId
     * @returns {{ valid: boolean, completed: boolean, patternComplete: boolean, reason: string | null, nextExpectedNodeId: string | null }}
     */
    recordStep(nodeId) {
      const check = this.validateActivation(nodeId);
      if (!check.valid) {
        this.reportInvalid(nodeId, check.reason);
        return {
          valid: false,
          completed: false,
          patternComplete: this.isComplete(),
          reason: check.reason,
          nextExpectedNodeId: check.expectedNodeId,
        };
      }

      const completedIdx = this.currentIndex;
      const section = this.sections[completedIdx];
      section.status = 'completed';
      section.flash = 1;

      this.currentIndex += 1;
      this.correctCount += 1;

      const patternComplete = this.isComplete();
      if (!patternComplete) {
        this.sections[this.currentIndex].status = 'current';
        this.feedback = {
          status: 'correct',
          message: 'STITCH LOCKED',
          timer: 0.75,
          lastAttemptNodeId: nodeId,
          lastCompletedIndex: completedIdx,
        };
      } else {
        this.feedback = {
          status: 'complete',
          message: 'SEAM PATTERN COMPLETE',
          timer: 1.5,
          lastAttemptNodeId: nodeId,
          lastCompletedIndex: completedIdx,
        };
      }

      return {
        valid: true,
        completed: true,
        patternComplete,
        reason: null,
        nextExpectedNodeId: this.getCurrentTargetNodeId(),
      };
    }

    /**
     * Records an invalid sequence attempt and triggers visual feedback.
     * @param {string | null} nodeId
     * @param {string} reason
     */
    reportInvalid(nodeId, reason) {
      this.mistakeCount += 1;
      this.feedback = {
        status: 'incorrect',
        message: reason || 'INVALID SEQUENCE',
        timer: 0.85,
        lastAttemptNodeId: nodeId,
        lastCompletedIndex: -1,
      };
    }

    /**
     * Advances feedback flash timers.
     * @param {number} dt
     */
    update(dt) {
      for (const section of this.sections) {
        if (section.flash > 0) {
          section.flash = Math.max(0, section.flash - dt * 2.4);
        }
      }

      if (this.feedback.timer > 0) {
        this.feedback.timer = Math.max(0, this.feedback.timer - dt);
        if (this.feedback.timer === 0 && this.feedback.status !== 'complete') {
          this.feedback.status = this.isComplete() ? 'complete' : 'idle';
          this.feedback.message = '';
          this.feedback.lastAttemptNodeId = null;
        }
      }
    }

    /**
     * Returns a serializable snapshot of pattern state and section counts.
     * @returns {object}
     */
    getState() {
      return {
        level: this.level,
        patternName: this.patternName,
        totalSections: this.sections.length,
        completedCount: this.getCompletedCount(),
        remainingCount: this.getRemainingCount(),
        currentIndex: this.currentIndex,
        expectedNodeId: this.getCurrentTargetNodeId(),
        isComplete: this.isComplete(),
        correctCount: this.correctCount,
        mistakeCount: this.mistakeCount,
        feedbackStatus: this.feedback.status,
        feedbackMessage: this.feedback.message,
        sections: this.sections.map((s) => ({
          index: s.index,
          nodeId: s.nodeId,
          status: s.status,
        })),
      };
    }
  }

  EmberBobbin.LEVEL_SEAM_PATTERNS = LEVEL_SEAM_PATTERNS;
  EmberBobbin.SeamPatternSystem = SeamPatternSystem;
})(window);
