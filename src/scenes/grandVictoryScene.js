(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Dedicated Grand Victory screen unlocked strictly after completing Level 5.
   * Celebrates mastery of all five forge levels with summary records and explicit
   * player navigation back to Home or a fresh Level 1 campaign replay.
   */
  class GrandVictoryScene {
    /**
     * @param {{
     *   config: object,
     *   emberSystem: object,
     *   progression: object,
     *   onReplayCampaign: () => boolean | void,
     *   onReturnHome: () => boolean | void
     * }} deps
     */
    constructor({ config, emberSystem, progression, audio, onReplayCampaign, onReturnHome }) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.emberSystem = emberSystem;
      this.progression = progression;
      this.audio = audio || null;
      this.onReplayCampaign = onReplayCampaign;
      this.onReturnHome = onReturnHome;

      const cx = config.LOGICAL_WIDTH * 0.5;
      this.replayButton = new EmberBobbin.ForgeButton({
        bounds: { x: cx - 236, y: 562, width: 226, height: 48 },
        label: 'REPLAY LEVEL 1',
        variant: 'primary',
        onClick: () => this.onReplayCampaign(),
      });

      this.homeButton = new EmberBobbin.ForgeButton({
        bounds: { x: cx + 10, y: 562, width: 226, height: 48 },
        label: 'HOME',
        variant: 'secondary',
        onClick: () => this.onReturnHome(),
      });
    }

    onEnter() {
      this.replayButton.reset();
      this.homeButton.reset();
      const cx = this.config.LOGICAL_WIDTH * 0.5;
      this.emberSystem.emitBurst(cx, 175, 42);
      if (this.audio) {
        this.audio.playGrandVictory();
      }
    }

    onExit() {
      this.replayButton.cancelInput();
      this.homeButton.cancelInput();
    }

    onCancelInput() {
      this.replayButton.cancelInput();
      this.homeButton.cancelInput();
    }

    /**
     * @param {number} dt
     */
    update(dt) {
      this.replayButton.update(dt);
      this.homeButton.update(dt);
    }

    /**
     * @param {number} x
     * @param {number} y
     * @returns {string}
     */
    onPointerMove(x, y) {
      const c1 = this.replayButton.onPointerMove(x, y);
      const c2 = this.homeButton.onPointerMove(x, y);
      return c1 !== 'default' ? c1 : c2;
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerDown(x, y) {
      if (this.replayButton.onPointerDown(x, y)) return;
      this.homeButton.onPointerDown(x, y);
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    onPointerUp(x, y) {
      this.replayButton.onPointerUp(x, y);
      this.homeButton.onPointerUp(x, y);
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
      if (event.repeat) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.homeButton.activate();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        this.replayButton.activate();
      }
    }

    /**
     * Renders the forged Grand Victory plaque and campaign summary.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const { LOGICAL_WIDTH: w, LOGICAL_HEIGHT: h } = this.config;
      const cx = w * 0.5;
      const primitives = EmberBobbin.ForgePrimitives;

      primitives.drawForgeBackdrop(ctx, w, h, elapsed, this.palette);
      this.emberSystem.renderBackground(ctx, elapsed);

      this._drawVictoryBanner(ctx, cx, elapsed, primitives);
      this._drawMasteryLedger(ctx, cx, primitives);

      this.replayButton.render(ctx, elapsed, this.palette, this.fonts);
      this.homeButton.render(ctx, elapsed, this.palette, this.fonts);

      this.emberSystem.renderForeground(ctx, elapsed);
      primitives.drawForgedFrame(ctx, w, h, this.palette);
    }

    /**
     * Draws the Grand Victory crest halo and engraved header.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {number} elapsed
     * @param {object} primitives
     */
    _drawVictoryBanner(ctx, cx, elapsed, primitives) {
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 2.5);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(cx, 128, 12, cx, 128, 220);
      halo.addColorStop(0, `rgba(255, 220, 120, ${(0.28 * pulse).toFixed(3)})`);
      halo.addColorStop(0.5, `rgba(255, 110, 24, ${(0.14 * pulse).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, 128, 220, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Forged five-star crown row (representing 5 completed forges)
      for (let i = 0; i < 5; i++) {
        const sx = cx + (i - 2) * 28;
        const sy = 86;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = i === 2 ? this.palette.emberCore : this.palette.goldTrim;
        const size = i === 2 ? 10 : 7;
        ctx.fillRect(-size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      ctx.font = `900 54px ${this.fonts.DISPLAY}`;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.fillText('GRAND VICTORY', cx, 134);

      const titleGrad = ctx.createLinearGradient(0, 102, 0, 162);
      titleGrad.addColorStop(0, '#fff7dc');
      titleGrad.addColorStop(0.55, this.palette.goldTrim);
      titleGrad.addColorStop(1, '#a94816');
      ctx.fillStyle = titleGrad;
      ctx.fillText('GRAND VICTORY', cx, 130);

      ctx.font = `600 13px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.emberCore;
      ctx.fillText('MASTER OF ALL FIVE FORGES  ·  ULTIMATE HEARTH SEAM COMPLETE', cx, 174);

      const ruleGrad = ctx.createLinearGradient(cx - 240, 198, cx + 240, 198);
      ruleGrad.addColorStop(0, 'rgba(216, 155, 75, 0)');
      ruleGrad.addColorStop(0.5, 'rgba(255, 194, 96, 0.85)');
      ruleGrad.addColorStop(1, 'rgba(216, 155, 75, 0)');
      ctx.strokeStyle = ruleGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 240, 198);
      ctx.lineTo(cx + 240, 198);
      ctx.stroke();

      primitives._drawRivet(ctx, cx - 246, 198, 3, this.palette);
      primitives._drawRivet(ctx, cx + 246, 198, 3, this.palette);
      ctx.restore();
    }

    /**
     * Draws a summary plaque listing all 5 completed levels and cumulative forge time.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} cx
     * @param {object} primitives
     */
    _drawMasteryLedger(ctx, cx, primitives) {
      const cardW = 680;
      const cardH = 310;
      const cardX = cx - cardW * 0.5;
      const cardY = 224;

      ctx.save();
      primitives.traceChamferedRect(ctx, cardX, cardY, cardW, cardH, 12);
      const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      grad.addColorStop(0, '#291a14');
      grad.addColorStop(1, '#120b09');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = this.palette.goldTrim;
      ctx.lineWidth = 2;
      ctx.stroke();

      primitives.traceChamferedRect(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 9);
      ctx.strokeStyle = 'rgba(255, 224, 175, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `700 13px ${this.fonts.DISPLAY}`;
      ctx.fillStyle = this.palette.goldTrim;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FORGE LEDGER  ·  ALL STAGES CONQUERED', cx, cardY + 30);

      for (let lvl = 1; lvl <= 5; lvl++) {
        const meta = this.config.LEVELS[lvl];
        const rec = this.progression.getLevelRecord(lvl);
        const rowY = cardY + 68 + (lvl - 1) * 40;
        const rowX = cardX + 34;
        const rowW = cardW - 68;

        ctx.fillStyle = lvl % 2 === 1 ? 'rgba(255, 210, 150, 0.05)' : 'rgba(0, 0, 0, 0.18)';
        ctx.fillRect(rowX, rowY - 15, rowW, 30);

        ctx.textAlign = 'left';
        ctx.font = `700 12px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.emberHot;
        ctx.fillText(`LVL ${lvl}`, rowX + 14, rowY);

        ctx.font = `600 13px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.ivoryText;
        ctx.fillText(meta ? meta.title : `LEVEL ${lvl}`, rowX + 74, rowY);

        ctx.textAlign = 'right';
        ctx.font = `600 12px ${this.fonts.UI}`;
        ctx.fillStyle = this.palette.ashText;
        const seamText = rec && rec.totalSections ? `${rec.completedSections}/${rec.totalSections} SEAMS` : 'CLEARED';
        const timeText = rec ? `${rec.bestTimeSeconds.toFixed(1)}s` : '—';
        ctx.fillText(`${seamText}   ·   ${timeText}`, rowX + rowW - 14, rowY);
      }

      const totalTime = this.progression.getTotalBestTime();
      ctx.textAlign = 'center';
      ctx.font = `700 13px ${this.fonts.UI}`;
      ctx.fillStyle = this.palette.emberCore;
      ctx.fillText(`TOTAL CAMPAIGN TIME: ${totalTime.toFixed(1)}s`, cx, cardY + cardH - 28);

      ctx.restore();
    }
  }

  EmberBobbin.GrandVictoryScene = GrandVictoryScene;
})(window);
