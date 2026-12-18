(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Single-screen blacksmith bellows room scene for the PLAYING state.
   * Supports all five progressive forge levels (Levels 1..5), starting on
   * Level 1: The First Forge by default or any selected level from Home.
   */
  class BellowsRoomScene {
    /**
     * @param {{
     *   config: object,
     *   emberSystem: object,
     *   progression?: object,
     *   onReturnHome: () => boolean | void,
     *   onGrandVictory?: () => boolean | void
     * }} deps
     */
    constructor({ config, emberSystem, progression, onReturnHome, onGrandVictory }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.progression = progression || new EmberBobbin.ProgressionManager(config);
      this.onReturnHome = onReturnHome;
      this.onGrandVictory = onGrandVictory || (() => false);

      this.currentLevel = 1;
      this.pendingLevel = 1;
      this.levelMeta = config.LEVELS[1];
      this.levelElapsed = 0;
      this.levelCompleted = false;
      this.confirmingNextLevel = false;
      this.completionStats = null;
      this.unlockResult = null;

      this.environment = new EmberBobbin.BellowsRoomEnvironment(config);
      this.conveyorSystem = new EmberBobbin.ConveyorSystem(config, { level: 1 });
      this.charcoalDrafts = new EmberBobbin.CharcoalDraftSystem(config, { level: 1 });
      this.bobbin = new EmberBobbin.CinderHearthBobbin(config, {
        level: 1,
        onValidActivation: () => this.conveyorSystem.registerActivation(),
        onNodeSelect: () => this.charcoalDrafts.notifyReposition(),
      });

      this._pointerPos = { x: -1, y: -1, inside: false };

      // Compact forged controls docked cleanly in the upper-right steel girder
      this.restartButton = new EmberBobbin.ForgeButton({
        bounds: { x: 966, y: 31, width: 114, height: 34 },
        label: 'RESTART',
        variant: 'secondary',
        onClick: () => this.restartLevel(),
      });

      this.homeButton = new EmberBobbin.ForgeButton({
        bounds: { x: 1094, y: 31, width: 118, height: 34 },
        label: 'HOME',
        variant: 'secondary',
        onClick: () => this.onReturnHome(),
      });

      // Level completion screen actions
      this.retryButton = new EmberBobbin.ForgeButton({
        bounds: { x: 456, y: 396, width: 174, height: 44 },
        label: 'RETRY',
        variant: 'secondary',
        onClick: () => this.restartLevel(),
      });

      this.continueButton = new EmberBobbin.ForgeButton({
        bounds: { x: 650, y: 396, width: 174, height: 44 },
        label: 'CONTINUE',
        variant: 'primary',
        onClick: () => this._handleContinueClick(),
      });

      // Explicit player confirmation actions before starting the next level
      this.cancelConfirmButton = new EmberBobbin.ForgeButton({
        bounds: { x: 456, y: 396, width: 174, height: 44 },
        label: 'BACK',
        variant: 'secondary',
        onClick: () => this._cancelNextConfirmation(),
      });

      this.confirmStartButton = new EmberBobbin.ForgeButton({
        bounds: { x: 650, y: 396, width: 174, height: 44 },
        label: 'CONFIRM START',
        variant: 'primary',
        onClick: () => this.confirmAdvanceToNextLevel(),
      });
    }

    /**
     * Sets the target level to load the next time this scene is entered,
     * enforcing sequential unlock rules.
     * @param {number} level
     * @returns {boolean} True if requested level is unlocked and staged.
     */
    setStartingLevel(level) {
      const requested = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      if (!this.progression.isLevelUnlocked(requested)) {
        return false;
      }
      this.pendingLevel = requested;
      return true;
    }

    /**
     * Transitions directly to an unlocked target level.
     * @param {number} level
     * @returns {boolean}
     */
    advanceToLevel(level) {
      const target = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      if (!this.progression.isLevelUnlocked(target)) {
        return false;
      }
      this.configureForLevel(target);
      this._pointerPos = { x: -1, y: -1, inside: false };
      return true;
    }

    /**
     * Handles Continue from the Level Completion screen: opens next-level
     * confirmation for Levels 1..4 or enters Grand Victory after Level 5.
     * @returns {boolean}
     */
    _handleContinueClick() {
      if (!this.levelCompleted) return false;

      if (this.currentLevel < 5) {
        this.confirmingNextLevel = true;
        this.cancelConfirmButton.reset();
        this.confirmStartButton.reset();
        this.continueButton.reset();
        return true;
      }

      if (!this.progression.isGrandVictoryUnlocked()) {
        return false;
      }

      return this.onGrandVictory() !== false;
    }

    /**
     * Returns from next-level confirmation back to the Level Completion screen.
     * @returns {boolean}
     */
    _cancelNextConfirmation() {
      this.confirmingNextLevel = false;
      this.retryButton.reset();
      this.continueButton.reset();
      this.cancelConfirmButton.reset();
      this.confirmStartButton.reset();
      return true;
    }

    /**
     * Confirms starting the next sequentially unlocked level after player confirmation.
     * @returns {boolean}
     */
    confirmAdvanceToNextLevel() {
      if (!this.levelCompleted || !this.confirmingNextLevel || this.currentLevel >= 5) {
        return false;
      }
      return this.advanceToLevel(this.currentLevel + 1);
    }

    /**
     * Configures all room gameplay systems for an unlocked target level (1..5).
     * @param {number} level
     */
    configureForLevel(level) {
      const requested = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      const allowed = this.progression.isLevelUnlocked(requested)
        ? requested
        : this.progression.highestUnlockedLevel;

      this.currentLevel = allowed;
      this.pendingLevel = allowed;
      this.levelMeta = this.config.LEVELS[allowed] || this.config.LEVELS[1];
      this.levelElapsed = 0;
      this.levelCompleted = false;
      this.confirmingNextLevel = false;
      this.completionStats = null;
      this.unlockResult = null;

      this.conveyorSystem.configureForLevel(allowed);
      this.charcoalDrafts.configureForLevel(allowed);
      this.bobbin.loadSeamPattern(allowed);

      this.retryButton.reset();
      this.continueButton.reset();
      this.cancelConfirmButton.reset();
      this.confirmStartButton.reset();
      this.restartButton.reset();
    }

    /**
     * Restarts the active level cleanly from the beginning.
     * @returns {boolean}
     */
    restartLevel() {
      this.configureForLevel(this.currentLevel);
      this._pointerPos = { x: -1, y: -1, inside: false };
      return true;
    }

    onEnter() {
      this.homeButton.reset();
      this.restartButton.reset();
      this.configureForLevel(this.pendingLevel || 1);
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    onExit() {
      this._cancelButtons();
      this.bobbin.cancelInput();
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    onCancelInput() {
      this._cancelButtons();
      this.bobbin.cancelInput();
      this._pointerPos = { x: -1, y: -1, inside: false };
    }

    _cancelButtons() {
      this.homeButton.cancelInput();
      this.restartButton.cancelInput();
      this.retryButton.cancelInput();
      this.continueButton.cancelInput();
      this.cancelConfirmButton.cancelInput();
      this.confirmStartButton.cancelInput();
    }

    /**
     * Returns the left/right action button pair for the active overlay stage.
     * @returns {{ left: object, right: object }}
     */
    _getOverlayButtons() {
      if (this.confirmingNextLevel) {
        return { left: this.cancelConfirmButton, right: this.confirmStartButton };
      }
      return { left: this.retryButton, right: this.continueButton };
    }

    /**
     * @param {number} dt
     * @param {number} elapsed
     */
    update(dt, elapsed) {
      this.homeButton.update(dt);
      this.restartButton.update(dt);
      this.environment.update(dt, elapsed);
      this.conveyorSystem.update(dt);

      if (this.levelCompleted) {
        const { left, right } = this._getOverlayButtons();
        left.update(dt);
        right.update(dt);
        this.bobbin.update(dt);
        return;
      }

      this.levelElapsed += dt;
      this.bobbin.update(dt);

      const draftResult = this.charcoalDrafts.update(dt, elapsed, {
        pointer: this._pointerPos,
        bobbinState: this.bobbin.getState(),
        nodes: this.bobbin.nodes,
      });

      if (draftResult.inDanger) {
        this.bobbin.applyHazardPenalty(
          draftResult.tensionPenalty,
          draftResult.spoolPenalty
        );
      }

      if (this.bobbin.seamPattern.isComplete()) {
        this._handleLevelComplete();
      }
    }

    /**
     * Captures completion metrics and triggers celebratory forge sparks.
     */
    _handleLevelComplete() {
      if (this.levelCompleted) return;
      this.levelCompleted = true;
      this.confirmingNextLevel = false;
      this.bobbin.cancelInput();
      this.retryButton.reset();
      this.continueButton.reset();
      this.cancelConfirmButton.reset();
      this.confirmStartButton.reset();

      const patternState = this.bobbin.seamPattern.getState();
      const spoolState = this.bobbin.threadSpool.getState();
      const tensionState = this.bobbin.tensionSystem.getState(spoolState.isEmpty);

      this.completionStats = {
        level: this.currentLevel,
        title: this.levelMeta.title,
        timeSeconds: this.levelElapsed,
        completedSections: patternState.completedCount,
        totalSections: patternState.totalSections,
        remainingSpool: Math.ceil(spoolState.remainingThread),
        maxSpool: Math.round(spoolState.maxCapacity),
        mistakes: patternState.mistakeCount,
        snaps: tensionState.snapCount,
      };

      this.unlockResult = this.progression.recordLevelCompletion(
        this.currentLevel,
        this.completionStats
      );

      for (const node of this.bobbin.nodes) {
        this.emberSystem.emitBurst(node.x, node.y, 18);
      }
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {string}
     */
    onPointerMove(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };

      if (this.levelCompleted) {
        const { left, right } = this._getOverlayButtons();
        const c1 = left.onPointerMove(x, y);
        const c2 = right.onPointerMove(x, y);
        const c3 = this.restartButton.onPointerMove(x, y);
        const c4 = this.homeButton.onPointerMove(x, y);
        return [c1, c2, c3, c4].find((c) => c !== 'default') || 'default';
      }

      if (this.bobbin.isInteracting) {
        return this.bobbin.onPointerMove(x, y);
      }

      const homeCursor = this.homeButton.onPointerMove(x, y);
      const restartCursor = this.restartButton.onPointerMove(x, y);
      const topCursor = homeCursor !== 'default' ? homeCursor : restartCursor;

      if (topCursor !== 'default') {
        this.bobbin.onPointerMove(-1, -1);
        return topCursor;
      }

      return this.bobbin.onPointerMove(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };
      if (this.homeButton.onPointerDown(x, y)) return;
      if (this.restartButton.onPointerDown(x, y)) return;

      if (this.levelCompleted) {
        const { left, right } = this._getOverlayButtons();
        if (left.onPointerDown(x, y)) return;
        right.onPointerDown(x, y);
        return;
      }

      this.bobbin.onPointerDown(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      this._pointerPos = { x, y, inside: x >= 0 && y >= 0 };
      this.homeButton.onPointerUp(x, y);
      this.restartButton.onPointerUp(x, y);

      if (this.levelCompleted) {
        const { left, right } = this._getOverlayButtons();
        left.onPointerUp(x, y);
        right.onPointerUp(x, y);
        return;
      }

      this.bobbin.onPointerUp(x, y);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.key === 'Escape') {
        if (event.repeat) return;
        event.preventDefault();
        if (this.levelCompleted && this.confirmingNextLevel) {
          this.cancelConfirmButton.activate();
        } else {
          this.homeButton.activate();
        }
        return;
      }

      if (event.key === 'r' || event.key === 'R' || event.code === 'KeyR') {
        if (event.repeat) return;
        event.preventDefault();
        this.restartButton.activate();
        return;
      }

      if (this.levelCompleted) {
        if (!event.repeat && event.key === 'Enter') {
          event.preventDefault();
          if (this.confirmingNextLevel) {
            this.confirmStartButton.activate();
          } else {
            this.continueButton.activate();
          }
        }
        return;
      }

      this.bobbin.onKeyDown(event);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyUp(event) {
      if (this.levelCompleted) return;
      this.bobbin.onKeyUp(event);
    }

    /**
     * Returns beginner-friendly contextual control instructions for Level 1.
     * @returns {string}
     */
    _getBeginnerInstruction() {
      const pattern = this.bobbin.seamPattern;
      const spool = this.bobbin.threadSpool;
      const tension = this.bobbin.tensionSystem;

      if (spool.isEmpty()) {
        return 'SPOOL EMPTY — CLICK RESTART OR PRESS R TO TRY AGAIN';
      }
      if (tension.isSnapped) {
        return 'THREAD SNAPPED! RE-THREADING... PAUSE BRIEFLY BETWEEN STITCHES';
      }
      if (this.bobbin.isValidWinding) {
        return 'HOLD UNTIL THE GLOWING WRAP FINISHES — WATCH THE TENSION METER';
      }

      const targetId = pattern.getCurrentTargetNodeId();
      const targetLabel = targetId === 'cinder' ? '[1] CINDER' : '[2] HEARTH';
      const targetKey = targetId === 'cinder' ? '1' : '2';

      if (pattern.getCompletedCount() === 0) {
        if (this.bobbin.selectedNodeId !== targetId) {
          return `STEP 1: CLICK ${targetLabel} (OR PRESS ${targetKey}) TO SELECT IT`;
        }
        return `STEP 1: HOLD CLICK ON ${targetLabel} (OR HOLD SPACE) TO WIND YOUR FIRST STITCH`;
      }

      if (this.bobbin.selectedNodeId !== targetId) {
        return `STITCH COMPLETE! NOW SELECT ${targetLabel} (CLICK OR PRESS ${targetKey} / TAB)`;
      }

      return `NOW HOLD CLICK OR SPACE TO WIND ${targetLabel}`;
    }

    /**
     * Renders the active level badge centered inside the overhead steel girder.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawLevelHeader(ctx) {
      const cx = this.config.LOGICAL_WIDTH * 0.5;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `700 15px ${this.fonts.DISPLAY}`;
      ctx.fillStyle = this.palette.ivoryText;
      ctx.fillText(`LEVEL ${this.currentLevel}  ·  ${this.levelMeta.title}`, cx, 48);
      ctx.restore();
    }

    /**
     * Renders beginner-friendly step instructions inside the Level 1 workbay.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawBeginnerInstruction(ctx, elapsed) {
      if (this.currentLevel !== 1 || this.levelCompleted) return;

      const { x, y, width } = this.config.PLAYABLE_AREA;
      const cx = x + width * 0.5;
      const guideY = y + 186;
      const text = this._getBeginnerInstruction();
      const pulse = 0.78 + 0.22 * Math.sin(elapsed * 4);

      ctx.save();
      ctx.font = `600 11px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255, 224, 158, ${pulse.toFixed(3)})`;
      ctx.fillText(text, cx, guideY);
      ctx.restore();
    }

    /**
     * Renders the forged Level Completion screen or Next-Level Confirmation plaque.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawCompletionOverlay(ctx, elapsed) {
      if (!this.levelCompleted || !this.completionStats) return;

      const pa = this.config.PLAYABLE_AREA;
      const cx = pa.x + pa.width * 0.5;
      const cardW = 496;
      const cardH = 236;
      const cardX = cx - cardW * 0.5;
      const cardY = 228;
      const primitives = EmberBobbin.ForgePrimitives;
      const stats = this.completionStats;

      ctx.save();

      // Soft workbay dim behind completion plaque
      ctx.fillStyle = 'rgba(8, 5, 4, 0.74)';
      ctx.fillRect(pa.x + 2, pa.y + 2, pa.width - 4, pa.height - 4);

      // Forged plaque body
      primitives.traceChamferedRect(ctx, cardX, cardY, cardW, cardH, 12);
      const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      grad.addColorStop(0, '#2b1b14');
      grad.addColorStop(1, '#140c09');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = this.palette.goldTrim;
      ctx.lineWidth = 2;
      ctx.stroke();

      primitives.traceChamferedRect(ctx, cardX + 5, cardY + 5, cardW - 10, cardH - 10, 9);
      ctx.strokeStyle = 'rgba(255, 224, 175, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (this.confirmingNextLevel && this.currentLevel < 5) {
        const nextLevel = this.currentLevel + 1;
        const nextMeta = this.config.LEVELS[nextLevel] || {};

        ctx.font = `700 20px ${this.fonts.DISPLAY}`;
        ctx.fillStyle = this.palette.emberCore;
        ctx.fillText(`BEGIN LEVEL ${nextLevel}?`, cx, cardY + 42);

        ctx.font = `600 12px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.goldTrim;
        ctx.fillText(`${nextMeta.title || ''}  ·  ${nextMeta.subtitle || ''}`, cx, cardY + 72);

        ctx.font = `500 12px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.ashText;
        ctx.fillText('CONFIRM TO IGNITE THE NEXT FORGE STAGE', cx, cardY + 114);

        ctx.restore();

        const { left, right } = this._getOverlayButtons();
        left.render(ctx, elapsed, this.palette, this.fonts);
        right.render(ctx, elapsed, this.palette, this.fonts);
        return;
      }

      ctx.font = `700 18px ${this.fonts.DISPLAY}`;
      ctx.fillStyle = this.palette.emberCore;
      ctx.fillText(`LEVEL ${stats.level}: ${stats.title} COMPLETE`, cx, cardY + 40);

      ctx.font = `600 11px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.goldTrim;
      const unlockBanner =
        stats.level >= 5
          ? 'GRAND VICTORY UNLOCKED  ·  ALL 5 FORGES CONQUERED'
          : this.unlockResult && this.unlockResult.newlyUnlocked
            ? `LEVEL ${stats.level + 1} UNLOCKED  ·  CHOOSE CONTINUE OR RETRY`
            : `SEAM PATTERN FORGED  ·  CHOOSE CONTINUE OR RETRY`;
      ctx.fillText(unlockBanner, cx, cardY + 68);

      // 3-column summary stats
      const statY = cardY + 116;
      const cols = [
        { label: 'SEAM', value: `${stats.completedSections}/${stats.totalSections}` },
        { label: 'SPOOL LEFT', value: `${stats.remainingSpool}/${stats.maxSpool}` },
        { label: 'TIME', value: `${stats.timeSeconds.toFixed(1)}s` },
      ];

      for (let i = 0; i < cols.length; i++) {
        const colX = cardX + 82 + i * 145;
        ctx.font = `600 10px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.ashText;
        ctx.fillText(cols[i].label, colX, statY - 12);

        ctx.font = `700 16px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.ivoryText;
        ctx.fillText(cols[i].value, colX, statY + 9);
      }

      ctx.restore();

      const { left, right } = this._getOverlayButtons();
      left.render(ctx, elapsed, this.palette, this.fonts);
      right.render(ctx, elapsed, this.palette, this.fonts);
    }

    /**
     * Renders the complete single-screen blacksmith bellows room.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const { LOGICAL_WIDTH: w, LOGICAL_HEIGHT: h } = this.config;
      const primitives = EmberBobbin.ForgePrimitives;

      this.environment.renderBackdrop(ctx, elapsed);
      this.emberSystem.renderBackground(ctx, elapsed, 0.42);
      this.environment.renderRoom(ctx, elapsed);
      this.conveyorSystem.render(ctx, elapsed);
      this.bobbin.render(ctx, elapsed);
      this.charcoalDrafts.render(ctx, elapsed);
      this._drawBeginnerInstruction(ctx, elapsed);
      this._drawCompletionOverlay(ctx, elapsed);
      this.emberSystem.renderForeground(ctx, elapsed, 0.34);

      this._drawLevelHeader(ctx);
      this.restartButton.render(ctx, elapsed, this.palette, this.fonts);
      this.homeButton.render(ctx, elapsed, this.palette, this.fonts);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }
  }

  EmberBobbin.BellowsRoomScene = BellowsRoomScene;
})(window);
