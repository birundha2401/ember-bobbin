(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Shared dark-forge Canvas drawing primitives used across scenes.
   */
  const ForgePrimitives = {
    /**
     * Checks whether logical coordinates fall inside a rectangular button bounds.
     * @param {{ x: number, y: number, width: number, height: number }} bounds
     * @param {number} px
     * @param {number} py
     * @returns {boolean}
     */
    hitTestRect(bounds, px, py) {
      return (
        px >= bounds.x &&
        px <= bounds.x + bounds.width &&
        py >= bounds.y &&
        py <= bounds.y + bounds.height
      );
    },

    /**
     * Draws a chamfered iron plaque path without filling or stroking it.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} chamfer
     */
    traceChamferedRect(ctx, x, y, w, h, chamfer) {
      const c = Math.min(chamfer, w * 0.25, h * 0.25);
      ctx.beginPath();
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.lineTo(x, y + c);
      ctx.closePath();
    },

    /**
     * Renders the dark blacksmith forge backdrop, hearth furnace glow,
     * subtle masonry/iron silhouette lines, and vignette.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     * @param {number} elapsed
     * @param {object} palette
     */
    drawForgeBackdrop(ctx, width, height, elapsed, palette) {
      // Base dark obsidian gradient
      const baseGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        60,
        width * 0.5,
        height * 0.5,
        width * 0.72
      );
      baseGrad.addColorStop(0, '#1e120d');
      baseGrad.addColorStop(0.52, palette.charcoalForge);
      baseGrad.addColorStop(1, palette.obsidianDeep);
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle dark forged iron wall seams for depth
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 190, 140, 0.025)';
      ctx.lineWidth = 1;
      const rowHeight = 90;
      for (let row = 0; row * rowHeight < height; row++) {
        const y = row * rowHeight;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();

        const offset = (row % 2) * 90;
        for (let x = offset; x < width; x += 180) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowHeight);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Pulsating hearth fire glow rising from the bottom-center forge
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 2.4) + 0.04 * Math.sin(elapsed * 5.7);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const hearthGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 1.06,
        20,
        width * 0.5,
        height * 0.96,
        height * 0.78 * pulse
      );
      hearthGlow.addColorStop(0, 'rgba(255, 148, 42, 0.34)');
      hearthGlow.addColorStop(0.32, 'rgba(220, 68, 14, 0.16)');
      hearthGlow.addColorStop(0.68, 'rgba(110, 22, 6, 0.06)');
      hearthGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hearthGlow;
      ctx.fillRect(0, 0, width, height);

      // Floor coal bed strip at very bottom
      const coalStrip = ctx.createLinearGradient(0, height - 48, 0, height);
      coalStrip.addColorStop(0, 'rgba(255, 90, 20, 0)');
      coalStrip.addColorStop(1, `rgba(255, 108, 28, ${(0.22 * pulse).toFixed(3)})`);
      ctx.fillStyle = coalStrip;
      ctx.fillRect(0, height - 48, width, 48);
      ctx.restore();

      // Edge vignette
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        width * 0.28,
        width * 0.5,
        height * 0.5,
        width * 0.75
      );
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(1, 'rgba(4, 2, 2, 0.72)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
    },

    /**
     * Renders a wrought-iron perimeter border with riveted corner plates.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     * @param {object} palette
     */
    drawForgedFrame(ctx, width, height, palette) {
      const m = 22;
      ctx.save();

      // Outer iron trim
      this.traceChamferedRect(ctx, m, m, width - m * 2, height - m * 2, 14);
      ctx.strokeStyle = 'rgba(120, 96, 80, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner warm bronze hairline
      this.traceChamferedRect(ctx, m + 7, m + 7, width - (m + 7) * 2, height - (m + 7) * 2, 10);
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Corner rivets
      const offset = m + 18;
      const corners = [
        [offset, offset],
        [width - offset, offset],
        [width - offset, height - offset],
        [offset, height - offset],
      ];

      for (const [rx, ry] of corners) {
        this._drawRivet(ctx, rx, ry, 4.2, palette);
      }

      ctx.restore();
    },

    /**
     * Draws a small metallic rivet.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {object} palette
     */
    _drawRivet(ctx, x, y, radius, palette) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.beginPath();
      ctx.arc(x + 1, y + 1.5, radius, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.35, 0.5, x, y, radius);
      grad.addColorStop(0, palette.steelHighlight);
      grad.addColorStop(0.6, palette.ironMid);
      grad.addColorStop(1, palette.ironDark);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    },

    /**
     * Renders an engraved forged-iron interactive button with hover glow and press state.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{
     *   bounds: { x: number, y: number, width: number, height: number },
     *   label: string,
     *   hovered: boolean,
     *   pressed: boolean,
     *   hoverAmount: number,
     *   elapsed: number,
     *   palette: object,
     *   fonts: object,
     *   variant?: 'primary' | 'secondary'
     * }} opts
     */
    drawForgedButton(ctx, opts) {
      const { bounds, label, pressed, hoverAmount, elapsed, palette, fonts, variant = 'primary' } = opts;
      const isPrimary = variant === 'primary';
      const pressY = pressed ? 2 : 0;
      const x = bounds.x;
      const y = bounds.y + pressY;
      const w = bounds.width;
      const h = bounds.height;
      const chamfer = isPrimary ? 10 : 8;

      ctx.save();

      // Ambient ember glow behind button on hover / primary pulse
      const baseGlow = isPrimary ? 0.25 + 0.08 * Math.sin(elapsed * 2.8) : 0.06;
      const glowIntensity = baseGlow + hoverAmount * (isPrimary ? 0.55 : 0.35);

      ctx.shadowColor = `rgba(255, 102, 24, ${glowIntensity.toFixed(3)})`;
      ctx.shadowBlur = isPrimary ? 24 + hoverAmount * 18 : 12 + hoverAmount * 10;
      ctx.shadowOffsetY = pressed ? 2 : 5;

      // Plate body gradient
      this.traceChamferedRect(ctx, x, y, w, h, chamfer);
      const plateGrad = ctx.createLinearGradient(x, y, x, y + h);
      if (isPrimary) {
        plateGrad.addColorStop(0, hoverAmount > 0.2 ? '#4b2a1b' : '#35221a');
        plateGrad.addColorStop(0.5, hoverAmount > 0.2 ? '#2b160f' : '#201410');
        plateGrad.addColorStop(1, '#140c09');
      } else {
        plateGrad.addColorStop(0, '#2a2320');
        plateGrad.addColorStop(1, '#161110');
      }
      ctx.fillStyle = plateGrad;
      ctx.fill();

      // Reset shadow before crisp borders & rivets
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // Outer metallic/ember border
      this.traceChamferedRect(ctx, x, y, w, h, chamfer);
      const borderGrad = ctx.createLinearGradient(x, y, x, y + h);
      if (isPrimary) {
        borderGrad.addColorStop(0, hoverAmount > 0.2 ? '#ffbd69' : palette.goldTrim);
        borderGrad.addColorStop(0.5, hoverAmount > 0.2 ? palette.emberHot : palette.bronzeRim);
        borderGrad.addColorStop(1, '#6c3416');
      } else {
        borderGrad.addColorStop(0, hoverAmount > 0.2 ? palette.goldTrim : palette.ironLight);
        borderGrad.addColorStop(1, palette.ironDark);
      }
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = isPrimary ? 2.2 : 1.5;
      ctx.stroke();

      // Inner bevel highlight
      this.traceChamferedRect(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(4, chamfer - 3));
      ctx.strokeStyle = `rgba(255, 224, 175, ${(0.12 + hoverAmount * 0.22).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Side rivets on primary button
      if (isPrimary) {
        const rivetY = y + h * 0.5;
        this._drawRivet(ctx, x + 18, rivetY, 3.2, palette);
        this._drawRivet(ctx, x + w - 18, rivetY, 3.2, palette);
      }

      // Label text
      ctx.font = `${isPrimary ? '700 20px' : '600 15px'} ${fonts.DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 2);

      ctx.fillStyle = hoverAmount > 0.25 ? palette.emberCore : palette.ivoryText;
      ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);

      ctx.restore();
    },
  };

  /**
   * Reusable Canvas button controller managing hover animation, press state,
   * and click-lock protection against duplicate activation.
   */
  class ForgeButton {
    /**
     * @param {{
     *   bounds: { x: number, y: number, width: number, height: number },
     *   label: string,
     *   variant?: 'primary' | 'secondary',
     *   onClick: () => boolean | void
     * }} options
     */
    constructor({ bounds, label, variant = 'primary', onClick }) {
      this.bounds = bounds;
      this.label = label;
      this.variant = variant;
      this.onClick = onClick;

      this.hovered = false;
      this.pressed = false;
      this.hoverAmount = 0;
      this.locked = false;
    }

    /**
     * Resets transient hover, press, and lock state.
     */
    reset() {
      this.hovered = false;
      this.pressed = false;
      this.hoverAmount = 0;
      this.locked = false;
    }

    /**
     * Clears active press/hover without changing hoverAmount abruptly unless needed.
     */
    cancelInput() {
      this.hovered = false;
      this.pressed = false;
    }

    /**
     * Smoothly interpolates hover glow intensity.
     * @param {number} dt
     */
    update(dt) {
      const target = this.hovered && !this.locked ? 1 : 0;
      this.hoverAmount += (target - this.hoverAmount) * Math.min(1, dt * 9);
    }

    /**
     * Updates hover state from logical pointer coordinates.
     * @param {number} x
     * @param {number} y
     * @returns {string} Desired CSS cursor.
     */
    onPointerMove(x, y) {
      if (this.locked) {
        this.hovered = false;
        this.pressed = false;
        return 'default';
      }

      const hit = ForgePrimitives.hitTestRect(this.bounds, x, y);
      this.hovered = hit;
      if (!hit) {
        this.pressed = false;
      }
      return hit ? 'pointer' : 'default';
    }

    /**
     * Begins press tracking when pointer lands inside button bounds.
     * @param {number} x
     * @param {number} y
     * @returns {boolean} True if hit.
     */
    onPointerDown(x, y) {
      if (this.locked) return false;
      const hit = ForgePrimitives.hitTestRect(this.bounds, x, y);
      if (hit) {
        this.pressed = true;
      }
      return hit;
    }

    /**
     * Completes click if pointer was pressed and released inside button bounds.
     * @param {number} x
     * @param {number} y
     * @returns {boolean} True if activated.
     */
    onPointerUp(x, y) {
      const wasPressed = this.pressed;
      this.pressed = false;

      if (this.locked || !wasPressed) return false;
      if (!ForgePrimitives.hitTestRect(this.bounds, x, y)) return false;

      return this.activate();
    }

    /**
     * Invokes onClick once and locks further activations until reset.
     * @returns {boolean} True if activation succeeded.
     */
    activate() {
      if (this.locked) return false;
      this.locked = true;
      this.pressed = false;

      const accepted = this.onClick ? this.onClick() !== false : true;
      if (!accepted) {
        this.locked = false;
      }
      return accepted;
    }

    /**
     * Renders the button using ForgePrimitives.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     * @param {object} palette
     * @param {object} fonts
     */
    render(ctx, elapsed, palette, fonts) {
      ForgePrimitives.drawForgedButton(ctx, {
        bounds: this.bounds,
        label: this.label,
        hovered: this.hovered,
        pressed: this.pressed,
        hoverAmount: this.hoverAmount,
        elapsed,
        palette,
        fonts,
        variant: this.variant,
      });
    }
  }

  EmberBobbin.ForgePrimitives = ForgePrimitives;
  EmberBobbin.ForgeButton = ForgeButton;
})(window);
