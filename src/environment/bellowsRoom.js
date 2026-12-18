(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Deterministic pseudo-random generator (Mulberry32) so charcoal chunks,
   * brickwork, and rivets stay consistent across frames and reloads.
   * @param {number} seed
   * @returns {() => number}
   */
  function createSeededRandom(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Renders the single-screen blacksmith bellows room environment:
   * industrial structure, furnace & forge, leather bellows, glowing charcoal beds,
   * subtle hearth ember particles, and the central playable bay.
   */
  class BellowsRoomEnvironment {
    /**
     * @param {object} config
     */
    constructor(config) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.width = config.LOGICAL_WIDTH;
      this.height = config.LOGICAL_HEIGHT;
      this.playableArea = config.PLAYABLE_AREA;

      this._rng = createSeededRandom(48271);
      this._hearthCoals = this._buildCoalCluster(192, 304, 488, 520, 22);
      this._troughCoals = this._buildCoalCluster(360, 920, 614, 650, 58);
      this._hearthSparks = this._buildHearthSparks(26);
      this._chimneySmoke = this._buildChimneySmoke(14);
    }

    /**
     * Seeds smooth furnace flue & hearth smoke wisps drifting outside the workbay.
     * @param {number} count
     * @returns {Array<object>}
     */
    _buildChimneySmoke(count) {
      const puffs = [];
      for (let i = 0; i < count; i++) {
        puffs.push(this._resetSmokePuff({}, true));
      }
      return puffs;
    }

    /**
     * Initializes or recycles one chimney/hearth smoke puff.
     * @param {object} puff
     * @param {boolean} randomProgress
     * @returns {object}
     */
    _resetSmokePuff(puff, randomProgress = false) {
      puff.x = 124 + Math.random() * 44;
      puff.y = randomProgress ? 78 + Math.random() * 140 : 210 + Math.random() * 18;
      puff.vx = 5 + (Math.random() - 0.5) * 9;
      puff.vy = -(16 + Math.random() * 14);
      puff.radius = 12 + Math.random() * 14;
      puff.life = randomProgress ? Math.random() * 3.4 : 2.6 + Math.random() * 1.4;
      puff.maxLife = 3.8;
      puff.phase = Math.random() * Math.PI * 2;
      puff.alpha = 0.08 + Math.random() * 0.07;
      return puff;
    }

    /**
     * Generates deterministic faceted charcoal chunks within a rectangular region.
     * @param {number} minX
     * @param {number} maxX
     * @param {number} minY
     * @param {number} maxY
     * @param {number} count
     * @returns {Array<object>}
     */
    _buildCoalCluster(minX, maxX, minY, maxY, count) {
      const coals = [];
      for (let i = 0; i < count; i++) {
        const cx = minX + ((i + 0.5) / count) * (maxX - minX) + (this._rng() - 0.5) * 14;
        const cy = minY + this._rng() * (maxY - minY);
        const rx = 8 + this._rng() * 11;
        const ry = 5 + this._rng() * 6;
        const vertices = [];
        const sides = 5 + Math.floor(this._rng() * 3);

        for (let s = 0; s < sides; s++) {
          const angle = (s / sides) * Math.PI * 2 + (this._rng() - 0.5) * 0.35;
          const dist = 0.72 + this._rng() * 0.38;
          vertices.push({
            x: cx + Math.cos(angle) * rx * dist,
            y: cy + Math.sin(angle) * ry * dist,
          });
        }

        coals.push({
          cx,
          cy,
          rx,
          ry,
          vertices,
          heat: 0.35 + this._rng() * 0.65,
          pulseSpeed: 1.4 + this._rng() * 2.4,
          phase: this._rng() * Math.PI * 2,
          shade: Math.floor(14 + this._rng() * 14),
        });
      }
      return coals;
    }

    /**
     * Seeds subtle localized embers rising from the forge hearth and charcoal trough.
     * @param {number} count
     * @returns {Array<object>}
     */
    _buildHearthSparks(count) {
      const sparks = [];
      for (let i = 0; i < count; i++) {
        sparks.push(this._resetHearthSpark({}, true));
      }
      return sparks;
    }

    /**
     * Initializes or recycles a single localized hearth spark.
     * @param {object} spark
     * @param {boolean} randomProgress
     * @returns {object}
     */
    _resetHearthSpark(spark, randomProgress = false) {
      const fromFurnaceHearth = Math.random() < 0.38;
      const startX = fromFurnaceHearth
        ? 195 + Math.random() * 110
        : 365 + Math.random() * 550;
      const startY = fromFurnaceHearth
        ? 495 + Math.random() * 20
        : 616 + Math.random() * 26;

      spark.x = startX;
      spark.y = startY;
      spark.vx = (Math.random() - 0.45) * 14;
      spark.vy = -(18 + Math.random() * 28);
      spark.life = randomProgress ? Math.random() * 2.2 : 1.4 + Math.random() * 1.4;
      spark.maxLife = 2.2;
      spark.radius = 1 + Math.random() * 1.4;
      spark.phase = Math.random() * Math.PI * 2;
      return spark;
    }

    /**
     * Advances localized hearth spark particles.
     * @param {number} dt
     * @param {number} elapsed
     */
    update(dt, elapsed) {
      for (let i = 0; i < this._hearthSparks.length; i++) {
        const s = this._hearthSparks[i];
        s.x += (s.vx + Math.sin(elapsed * 2.1 + s.phase) * 9) * dt;
        s.y += s.vy * dt;
        s.life -= dt;

        if (s.life <= 0) {
          this._resetHearthSpark(s, false);
        }
      }

      for (let i = 0; i < this._chimneySmoke.length; i++) {
        const p = this._chimneySmoke[i];
        p.x += (p.vx + Math.sin(elapsed * 1.1 + p.phase) * 6) * dt;
        p.y += p.vy * dt;
        p.radius += 3.5 * dt;
        p.life -= dt;

        if (p.life <= 0 || p.y < 64) {
          this._resetSmokePuff(p, false);
        }
      }
    }

    /**
     * Renders the backdrop layer (industrial workshop walls, beams, rear tuyere pipe).
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    renderBackdrop(ctx, elapsed) {
      this._drawIndustrialBackground(ctx, elapsed);
      this._drawTuyereManifold(ctx);
      this._drawWorkshopProps(ctx);
    }

    /**
     * Renders foreground room machinery, charcoal beds, subtle local sparks,
     * and the clear central playable area.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    renderRoom(ctx, elapsed) {
      this._drawFloorAndCharcoalBed(ctx, elapsed);
      this._drawChimneySmoke(ctx);
      this._drawFurnaceAndForge(ctx, elapsed);
      this._drawBellows(ctx, elapsed);
      this._drawHearthSparks(ctx, elapsed);
      this._drawPlayableArea(ctx, elapsed);
    }

    /**
     * Draws smooth rising furnace smoke puffs along the left chimney hood.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawChimneySmoke(ctx) {
      if (this._chimneySmoke.length === 0) return;

      ctx.save();
      for (const p of this._chimneySmoke) {
        const ratio = Math.max(0, Math.min(1, p.life / p.maxLife));
        const fade = Math.sin(ratio * Math.PI);
        const alpha = p.alpha * fade;
        if (alpha <= 0.004) continue;

        const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius);
        grad.addColorStop(0, `rgba(68, 52, 46, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(38, 28, 25, ${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(18, 12, 10, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Draws industrial masonry walls, steel columns, overhead gantry I-beams,
     * and warm overhead lantern pools.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawIndustrialBackground(ctx, elapsed) {
      const w = this.width;
      const h = this.height;

      // Deep soot-slate workshop wall gradient
      const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
      wallGrad.addColorStop(0, '#0a0707');
      wallGrad.addColorStop(0.45, '#140d0b');
      wallGrad.addColorStop(1, '#0b0706');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle industrial brick wall pattern
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 200, 155, 0.028)';
      ctx.lineWidth = 1;
      const brickH = 38;
      const brickW = 92;
      for (let row = 1; row < 16; row++) {
        const y = row * brickH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        const xOffset = (row % 2) * (brickW * 0.5);
        for (let x = xOffset; x < w; x += brickW) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + brickH);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Warm ambient bounce light from furnace (left) and hearth bed (bottom-center)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 2.5);

      const furnaceBounce = ctx.createRadialGradient(180, 410, 20, 220, 410, 340 * pulse);
      furnaceBounce.addColorStop(0, 'rgba(255, 118, 28, 0.16)');
      furnaceBounce.addColorStop(0.55, 'rgba(180, 45, 10, 0.07)');
      furnaceBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = furnaceBounce;
      ctx.fillRect(0, 0, w, h);

      const floorBounce = ctx.createRadialGradient(640, 650, 40, 640, 580, 390 * pulse);
      floorBounce.addColorStop(0, 'rgba(255, 125, 34, 0.18)');
      floorBounce.addColorStop(0.5, 'rgba(195, 58, 12, 0.07)');
      floorBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = floorBounce;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Flanking vertical structural iron I-columns framing the playable center
      for (const colX of [312, 950]) {
        const colGrad = ctx.createLinearGradient(colX, 0, colX + 18, 0);
        colGrad.addColorStop(0, '#181312');
        colGrad.addColorStop(0.45, '#332b28');
        colGrad.addColorStop(1, '#120e0d');
        ctx.fillStyle = colGrad;
        ctx.fillRect(colX, 58, 18, 528);

        ctx.strokeStyle = 'rgba(255, 200, 145, 0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(colX, 58, 18, 528);
      }

      // Overhead riveted steel I-beam gantry
      const beamGrad = ctx.createLinearGradient(0, 22, 0, 74);
      beamGrad.addColorStop(0, '#2a2321');
      beamGrad.addColorStop(0.25, '#3a312e');
      beamGrad.addColorStop(0.75, '#1e1816');
      beamGrad.addColorStop(1, '#110d0c');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(22, 22, w - 44, 52);

      // Top & bottom I-beam flanges
      ctx.fillStyle = '#473c38';
      ctx.fillRect(22, 22, w - 44, 7);
      ctx.fillStyle = '#15100f';
      ctx.fillRect(22, 67, w - 44, 7);

      // Rivets along upper steel girder
      ctx.fillStyle = '#6c5f59';
      for (let rx = 56; rx <= w - 56; rx += 64) {
        ctx.beginPath();
        ctx.arc(rx, 48, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle hanging chains from overhead gantry
      this._drawHangingChain(ctx, 415, 74, 34);
      this._drawHangingChain(ctx, 865, 74, 34);
    }

    /**
     * Draws a short hanging iron link chain from the ceiling girder.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} startY
     * @param {number} length
     */
    _drawHangingChain(ctx, x, startY, length) {
      ctx.save();
      ctx.strokeStyle = '#4f4540';
      ctx.lineWidth = 2;
      for (let y = startY; y < startY + length; y += 8) {
        ctx.beginPath();
        ctx.ellipse(x, y + 4, 2.5, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    /**
     * Draws subtle background workshop tools and shelves on the right wall
     * above/behind the bellows so the room feels grounded in scale.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawWorkshopProps(ctx) {
      ctx.save();

      // Wall tool rack behind upper-right area
      ctx.fillStyle = '#241c19';
      ctx.fillRect(990, 148, 210, 12);
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(990, 148, 210, 12);

      // Hanging blacksmith hammer silhouette
      ctx.fillStyle = '#2f2724';
      ctx.fillRect(1022, 160, 6, 62);
      ctx.fillStyle = '#443b37';
      ctx.fillRect(1008, 214, 34, 16);

      // Hanging tongs silhouette
      ctx.strokeStyle = '#3c3330';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(1082, 158);
      ctx.lineTo(1092, 226);
      ctx.moveTo(1094, 158);
      ctx.lineTo(1084, 226);
      ctx.stroke();

      // Hanging iron spare rings / coiled wire silhouette
      ctx.strokeStyle = '#423833';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(1152, 188, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1152, 192, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws the rear riveted iron air pipe (tuyere manifold) running from
     * the bellows nozzle across the back plinth into the charcoal hearth & furnace.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawTuyereManifold(ctx) {
      ctx.save();
      const y = 556;
      const pipeH = 22;

      const pipeGrad = ctx.createLinearGradient(0, y, 0, y + pipeH);
      pipeGrad.addColorStop(0, '#4f4641');
      pipeGrad.addColorStop(0.45, '#2b2523');
      pipeGrad.addColorStop(1, '#14100f');

      ctx.fillStyle = pipeGrad;
      ctx.fillRect(210, y, 790, pipeH);

      // Pipe collar joints along the rear manifold
      for (const jx of [308, 640, 946]) {
        ctx.fillStyle = '#3b3330';
        ctx.fillRect(jx - 6, y - 3, 12, pipeH + 6);
        ctx.strokeStyle = 'rgba(216, 155, 75, 0.2)';
        ctx.lineWidth = 1;
        ctx.strokeRect(jx - 6, y - 3, 12, pipeH + 6);
      }

      ctx.restore();
    }

    /**
     * Draws the stone forge floor and the recessed central glowing charcoal pit.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawFloorAndCharcoalBed(ctx, elapsed) {
      const w = this.width;
      const floorY = 584;

      // Heavy workshop stone floor
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, this.height);
      floorGrad.addColorStop(0, '#221b18');
      floorGrad.addColorStop(0.35, '#161110');
      floorGrad.addColorStop(1, '#0b0808');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(22, floorY, w - 44, this.height - floorY - 22);

      // Floor slab lip highlight
      ctx.fillStyle = 'rgba(255, 198, 145, 0.1)';
      ctx.fillRect(22, floorY, w - 44, 2);

      // Central recessed charcoal hearth trough beneath the playable bay
      const troughX = 344;
      const troughY = 598;
      const troughW = 592;
      const troughH = 68;

      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, troughX, troughY, troughW, troughH, 8);
      ctx.fillStyle = '#100908';
      ctx.fill();
      ctx.strokeStyle = '#4f433d';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Inner warm ember bed underglow
      const bedPulse = 0.88 + 0.12 * Math.sin(elapsed * 2.9);
      const bedGlow = ctx.createLinearGradient(troughX, troughY, troughX, troughY + troughH);
      bedGlow.addColorStop(0, `rgba(255, 92, 20, ${(0.22 * bedPulse).toFixed(3)})`);
      bedGlow.addColorStop(0.6, `rgba(255, 128, 34, ${(0.34 * bedPulse).toFixed(3)})`);
      bedGlow.addColorStop(1, 'rgba(90, 18, 5, 0.45)');
      ctx.fillStyle = bedGlow;
      ctx.fillRect(troughX + 6, troughY + 6, troughW - 12, troughH - 12);

      // Glowing charcoal chunks inside the floor trough
      this._drawCoalCluster(ctx, this._troughCoals, elapsed);

      // Iron grate bars across the charcoal trough
      ctx.save();
      ctx.strokeStyle = 'rgba(42, 34, 31, 0.9)';
      ctx.lineWidth = 4;
      for (let gx = troughX + 36; gx < troughX + troughW - 24; gx += 42) {
        ctx.beginPath();
        ctx.moveTo(gx, troughY + 3);
        ctx.lineTo(gx, troughY + troughH - 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    /**
     * Draws the left-side smelting furnace, chimney stack, glowing arched firebox,
     * and open charcoal forge hearth tray.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawFurnaceAndForge(ctx, elapsed) {
      const bellowsSync = 0.5 - 0.5 * Math.sin(elapsed * 1.15);
      const pulse = 0.86 + 0.14 * Math.sin(elapsed * 3.1) + bellowsSync * 0.08;

      ctx.save();

      // Chimney stack rising through ceiling beam
      const flueGrad = ctx.createLinearGradient(96, 0, 194, 0);
      flueGrad.addColorStop(0, '#171211');
      flueGrad.addColorStop(0.4, '#362d2a');
      flueGrad.addColorStop(0.7, '#27201e');
      flueGrad.addColorStop(1, '#120d0c');
      ctx.fillStyle = flueGrad;
      ctx.fillRect(98, 24, 92, 145);

      // Chimney collar ring
      ctx.fillStyle = '#473c38';
      ctx.fillRect(90, 142, 108, 12);

      // Main cast-iron & masonry furnace body
      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, 48, 154, 192, 430, 18);
      const bodyGrad = ctx.createLinearGradient(48, 154, 240, 584);
      bodyGrad.addColorStop(0, '#332a27');
      bodyGrad.addColorStop(0.45, '#221b19');
      bodyGrad.addColorStop(1, '#130e0d');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Horizontal wrought-iron furnace reinforcing straps
      for (const strapY of [215, 290, 462]) {
        ctx.fillStyle = '#3b312d';
        ctx.fillRect(48, strapY, 192, 12);
        ctx.fillStyle = '#6f615b';
        for (let rx = 64; rx <= 224; rx += 32) {
          ctx.beginPath();
          ctx.arc(rx, strapY + 6, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Analog brass pressure/temperature gauge above firebox
      ctx.beginPath();
      ctx.arc(144, 256, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1412';
      ctx.fill();
      ctx.strokeStyle = this.palette.bronzeRim;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Gauge needle
      const needleAngle = -Math.PI * 0.75 + Math.sin(elapsed * 1.4) * 0.08 + 1.25;
      ctx.strokeStyle = this.palette.emberHot;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(144, 256);
      ctx.lineTo(144 + Math.cos(needleAngle) * 12, 256 + Math.sin(needleAngle) * 12);
      ctx.stroke();

      // Arched furnace firebox opening
      const fbX = 86;
      const fbY = 325;
      const fbW = 116;
      const fbH = 122;
      const archR = fbW * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fbX, fbY + fbH);
      ctx.lineTo(fbX, fbY + archR);
      ctx.arc(fbX + archR, fbY + archR, archR, Math.PI, 0, false);
      ctx.lineTo(fbX + fbW, fbY + fbH);
      ctx.closePath();

      // Blazing molten interior gradient
      const fireGrad = ctx.createRadialGradient(
        fbX + archR,
        fbY + fbH - 18,
        8,
        fbX + archR,
        fbY + fbH - 25,
        92
      );
      fireGrad.addColorStop(0, '#fff7cf');
      fireGrad.addColorStop(0.32, '#ffae38');
      fireGrad.addColorStop(0.68, '#eb480d');
      fireGrad.addColorStop(1, '#581004');
      ctx.fillStyle = fireGrad;
      ctx.fill();

      // Firebox iron arch rim
      ctx.strokeStyle = '#5c4c45';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Firebox grate bars
      ctx.clip();
      ctx.strokeStyle = 'rgba(26, 14, 11, 0.85)';
      ctx.lineWidth = 5;
      for (let gx = fbX + 20; gx < fbX + fbW; gx += 25) {
        ctx.beginPath();
        ctx.moveTo(gx, fbY);
        ctx.lineTo(gx, fbY + fbH);
        ctx.stroke();
      }
      ctx.restore();

      // Soft warm glow spilling outward from firebox
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const spill = ctx.createRadialGradient(144, 398, 12, 144, 398, 120 * pulse);
      spill.addColorStop(0, 'rgba(255, 165, 52, 0.25)');
      spill.addColorStop(1, 'rgba(255, 70, 14, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.arc(144, 398, 120 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Protruding Open Forge Hearth Shelf with piled glowing charcoal
      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, 178, 492, 134, 92, 8);
      ctx.fillStyle = '#251d1a';
      ctx.fill();
      ctx.strokeStyle = '#544640';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Recessed charcoal pan on hearth shelf
      ctx.fillStyle = '#120a09';
      ctx.fillRect(186, 484, 120, 44);
      ctx.strokeStyle = '#6c5a51';
      ctx.lineWidth = 2;
      ctx.strokeRect(186, 484, 120, 44);

      this._drawCoalCluster(ctx, this._hearthCoals, elapsed);

      ctx.restore();
    }

    /**
     * Draws the right-side blacksmith bellows on a timber/iron frame with
     * pleated leather accordion folds, brass rivets, blast nozzle, and pull-chain.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawBellows(ctx, elapsed) {
      // Gentle ambient thermal breathing motion (purely visual, no mechanics)
      const idleBreath = Math.sin(elapsed * 1.15) * 4;

      ctx.save();

      // Heavy timber & iron A-frame stand
      ctx.fillStyle = '#271c16';
      ctx.fillRect(1022, 345, 16, 240);
      ctx.fillRect(1188, 345, 16, 240);

      // Crossbar braces
      ctx.fillStyle = '#33241c';
      ctx.fillRect(1014, 520, 198, 14);
      ctx.fillRect(1014, 388, 198, 12);

      // Overhead lever arm & fulcrum post
      ctx.fillStyle = '#2d2420';
      ctx.fillRect(1108, 224, 14, 166);

      const leverTilt = idleBreath * 0.008;
      ctx.save();
      ctx.translate(1115, 246);
      ctx.rotate(leverTilt);
      ctx.fillStyle = '#483529';
      ctx.fillRect(-75, -7, 180, 13);
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-75, -7, 180, 13);

      // Hanging pull chain on right handle end
      ctx.strokeStyle = '#6f625a';
      ctx.lineWidth = 2.5;
      for (let cy = 6; cy < 118; cy += 10) {
        ctx.beginPath();
        ctx.ellipse(92, cy + 5, 3, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Pull ring handle
      ctx.strokeStyle = this.palette.goldTrim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(92, 132, 10, 0, Math.PI * 2);
      ctx.stroke();

      // Linkage rod connecting lever down to top bellows paddle
      ctx.strokeStyle = '#756860';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-48, 6);
      ctx.lineTo(-48, 86 + idleBreath);
      ctx.stroke();
      ctx.restore();

      // Iron blast nozzle pointing left into the rear tuyere manifold
      const nozzleGrad = ctx.createLinearGradient(962, 540, 1018, 566);
      nozzleGrad.addColorStop(0, '#5a4e48');
      nozzleGrad.addColorStop(1, '#221c1a');
      ctx.fillStyle = nozzleGrad;
      ctx.beginPath();
      ctx.moveTo(970, 550);
      ctx.lineTo(1018, 536);
      ctx.lineTo(1018, 564);
      ctx.lineTo(970, 560);
      ctx.closePath();
      ctx.fill();

      // Pleated dark leather accordion chamber between bottom & top paddles
      const bottomY = 516;
      const topY = 332 + idleBreath;
      const leftX = 1004;
      const rightX = 1212;
      const folds = 5;

      for (let i = 0; i < folds; i++) {
        const t0 = i / folds;
        const t1 = (i + 1) / folds;
        const y0 = topY + t0 * (bottomY - topY);
        const y1 = topY + t1 * (bottomY - topY);
        const yMid = (y0 + y1) * 0.5;
        const w0 = 150 + t0 * 52;
        const w1 = 150 + t1 * 52;
        const xRight0 = leftX + w0;
        const xRight1 = leftX + w1;

        ctx.fillStyle = i % 2 === 0 ? '#2b1b16' : '#1d120f';
        ctx.beginPath();
        ctx.moveTo(leftX + 12, y0);
        ctx.lineTo(xRight0, y0);
        ctx.lineTo(Math.max(xRight0, xRight1) + 10, yMid);
        ctx.lineTo(xRight1, y1);
        ctx.lineTo(leftX + 12, y1);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(216, 155, 75, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Top & bottom oak bellows paddles with brass rivets
      this._drawBellowsPaddle(ctx, leftX, topY - 12, 166, 16, -0.04 + idleBreath * 0.002);
      this._drawBellowsPaddle(ctx, leftX, bottomY - 4, rightX - leftX + 4, 18, 0.02);

      ctx.restore();
    }

    /**
     * Draws an oak bellows paddle board with bronze rivets.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} angle
     */
    _drawBellowsPaddle(ctx, x, y, w, h, angle) {
      ctx.save();
      ctx.translate(x, y + h * 0.5);
      ctx.rotate(angle);

      const woodGrad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
      woodGrad.addColorStop(0, '#5a3d2b');
      woodGrad.addColorStop(0.5, '#3f291c');
      woodGrad.addColorStop(1, '#261710');

      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, 0, -h * 0.5, w, h, 4);
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = this.palette.goldTrim;
      for (let rx = 18; rx < w - 14; rx += 32) {
        ctx.beginPath();
        ctx.arc(rx, 0, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    /**
     * Draws faceted glowing charcoal chunks with pulsing molten cracks.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<object>} coals
     * @param {number} elapsed
     */
    _drawCoalCluster(ctx, coals, elapsed) {
      ctx.save();

      for (const coal of coals) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * coal.pulseSpeed + coal.phase);
        const glowAlpha = (0.35 + 0.55 * coal.heat) * pulse;

        // Soft warm ember aura underneath each chunk
        ctx.fillStyle = `rgba(255, 92, 16, ${(glowAlpha * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(coal.cx, coal.cy + 1, coal.rx * 1.2, coal.ry * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark charred polygon body
        ctx.beginPath();
        const verts = coal.vertices;
        ctx.moveTo(verts[0].x, verts[0].y);
        for (let i = 1; i < verts.length; i++) {
          ctx.lineTo(verts[i].x, verts[i].y);
        }
        ctx.closePath();

        ctx.fillStyle = `rgb(${coal.shade + 10}, ${coal.shade}, ${coal.shade - 2})`;
        ctx.fill();

        // Molten hot rim glow on edges
        ctx.strokeStyle = `rgba(255, 148, 38, ${(glowAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Tiny bright ember seam inside hotter coals
        if (coal.heat > 0.65) {
          ctx.strokeStyle = `rgba(255, 232, 155, ${(glowAlpha * 0.7).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(coal.cx - coal.rx * 0.3, coal.cy);
          ctx.lineTo(coal.cx + coal.rx * 0.25, coal.cy - coal.ry * 0.15);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    /**
     * Draws subtle rising embers originating from the charcoal beds & forge hearth.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawHearthSparks(ctx, elapsed) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const s of this._hearthSparks) {
        const lifeRatio = Math.max(0, Math.min(1, s.life / s.maxLife));
        const flicker = 0.7 + 0.3 * Math.sin(elapsed * 7 + s.phase);
        const alpha = lifeRatio * 0.52 * flicker;
        if (alpha <= 0.02) continue;

        const glowR = s.radius * 3.2;
        const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, glowR);
        grad.addColorStop(0, `rgba(255, 235, 165, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(255, 122, 32, ${(alpha * 0.65).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 60, 10, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    /**
     * Draws the clear, unobstructed central playable area for upcoming bobbin mechanics.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawPlayableArea(ctx, elapsed) {
      const { x, y, width, height } = this.playableArea;
      const primitives = EmberBobbin.ForgePrimitives;

      ctx.save();

      // Recessed dark slate work-bay panel keeping bobbin mechanics crisp and readable
      primitives.traceChamferedRect(ctx, x, y, width, height, 10);
      const bayGrad = ctx.createLinearGradient(x, y, x, y + height);
      bayGrad.addColorStop(0, 'rgba(13, 9, 8, 0.78)');
      bayGrad.addColorStop(0.75, 'rgba(16, 10, 8, 0.72)');
      bayGrad.addColorStop(1, 'rgba(28, 14, 9, 0.68)');
      ctx.fillStyle = bayGrad;
      ctx.fill();

      // Faint alignment grid lines inside playable bay
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.045)';
      ctx.lineWidth = 1;
      const step = 38;
      for (let gx = x + step; gx < x + width; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + height);
        ctx.stroke();
      }
      for (let gy = y + step; gy < y + height; gy += step) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + width, gy);
        ctx.stroke();
      }

      // Soft upward hearth light wash along bottom border of playable area
      const heatPulse = 0.88 + 0.12 * Math.sin(elapsed * 2.8);
      const bottomWash = ctx.createLinearGradient(x, y + height - 64, x, y + height);
      bottomWash.addColorStop(0, 'rgba(255, 110, 28, 0)');
      bottomWash.addColorStop(1, `rgba(255, 115, 30, ${(0.12 * heatPulse).toFixed(3)})`);
      ctx.fillStyle = bottomWash;
      ctx.fillRect(x, y + height - 64, width, 64);
      ctx.restore();

      // Outer hairline boundary around playable area
      primitives.traceChamferedRect(ctx, x, y, width, height, 10);
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Forged bronze corner brackets marking the playable bay cleanly
      const bracketLen = 22;
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.68)';
      ctx.lineWidth = 2.5;
      const corners = [
        [x, y, 1, 1],
        [x + width, y, -1, 1],
        [x + width, y + height, -1, -1],
        [x, y + height, 1, -1],
      ];

      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * bracketLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * bracketLen);
        ctx.stroke();
      }

      // Subtle header tag etched above the playable frame
      ctx.font = `600 11px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(196, 180, 165, 0.48)';
      ctx.fillText('FORGE WORKBAY', x + width * 0.5, y - 14);

      ctx.restore();
    }
  }

  EmberBobbin.BellowsRoomEnvironment = BellowsRoomEnvironment;
})(window);
