import { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS } from "./constants.js";
import { PlayerBobbin, Spool, ThreadRenderer, CharcoalDraft } from "./entities.js";
import { sfx } from "./audio.js";

export class MoltenFoundryLevel {
  constructor() {
    this.name = "Level 2: Molten Foundry";
    this.time = 0;

    // Playable area boundaries
    this.boundaries = [
      { x: 0, y: 0, w: CANVAS_WIDTH, h: 24, type: "ceiling" },
      { x: 0, y: CANVAS_HEIGHT - 36, w: CANVAS_WIDTH, h: 36, type: "floor" },
      { x: 0, y: 0, w: 24, h: CANVAS_HEIGHT, type: "wall" },
      { x: CANVAS_WIDTH - 24, y: 0, w: 24, h: CANVAS_HEIGHT, type: "wall" },
    ];

    // Background glowing furnaces
    this.furnaces = [
      { x: 65, y: 310, w: 110, h: 194, phase: 0.2 },
      { x: 290, y: 280, w: 115, h: 224, phase: 1.4 },
      { x: 540, y: 280, w: 115, h: 224, phase: 2.6 },
      { x: 775, y: 310, w: 110, h: 194, phase: 3.9 },
    ];

    // Multi-tiered industrial platforms
    this.platforms = [
      { x: 60, y: 400, w: 150, h: 18 },
      { x: 270, y: 340, w: 150, h: 18 },
      { x: 520, y: 340, w: 150, h: 18 },
      { x: 740, y: 400, w: 160, h: 18 },
      { x: 140, y: 225, w: 170, h: 18 },
      { x: 400, y: 175, w: 160, h: 18 },
      { x: 650, y: 225, w: 170, h: 18 },
    ];

    // Three conveyor belt routes with speed variations & timed reversals
    this.conveyors = [
      { x: 120, y: 484, w: 230, h: 20, baseSpeed: 55, speedRange: 25, speed: 55, dir: 1, autoReverseInterval: 9, reverseTimer: 0 },
      { x: 375, y: 265, w: 210, h: 18, baseSpeed: 50, speedRange: 25, speed: 50, dir: -1, autoReverseInterval: 7, reverseTimer: 0 },
      { x: 610, y: 484, w: 230, h: 20, baseSpeed: 55, speedRange: 25, speed: 55, dir: -1, autoReverseInterval: 9, reverseTimer: 0 },
    ];

    // Ambient rising sparks
    this.sparks = Array.from({ length: 30 }, (_, i) => ({
      x: 40 + ((i * 37) % (CANVAS_WIDTH - 80)),
      y: 70 + ((i * 49) % (CANVAS_HEIGHT - 110)),
      speedY: 22 + (i % 4) * 8,
      size: 1.5 + (i % 3) * 0.8,
      alpha: 0.35 + (i % 5) * 0.12,
    }));

    // Player bobbin positioned cleanly on the starting left platform (y = 400 - 36 = 364)
    this.player = new PlayerBobbin(80, 400 - 36);

    // 7 Spools (2 pre-connected anchors + 5 to wind)
    this.spools = [
      new Spool(120, 400 - 28, true),
      new Spool(205, 225 - 28, false),
      new Spool(468, 175 - 28, true),
      new Spool(470, 265 - 28, false), // Rides mid-center conveyor
      new Spool(720, 225 - 28, false),
      new Spool(810, 400 - 28, false),
      new Spool(700, 484 - 28, false), // Rides lower-right conveyor
    ];

    this.threadRenderer = new ThreadRenderer();
    this.drafts = [
      new CharcoalDraft(250, 290, 100, 44, 95, 200, 760),
      new CharcoalDraft(360, 120, 90, 42, 110, 160, 780),
    ];
    this.tension = 0;
    this.snapTimer = 0;
    this.maxThread = 550;
    this.threadRemaining = 550;
    this.conveyorActivations = 0;
    this.activeConveyorIndex = -1;
    this.reversalTimer = 0;
    this.score = 0;
    this.timeRemaining = 110;
    this.completed = false;
    this.gameOver = false;
  }

  update(dt, input) {
    if (this.completed || this.gameOver) return;

    this.time += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.gameOver = true;
      return;
    }

    for (let i = 0; i < this.conveyors.length; i++) {
      const c = this.conveyors[i];
      c.speed = c.baseSpeed + Math.sin(this.time * 1.6 + i) * c.speedRange;
      if (c.autoReverseInterval > 0) {
        c.reverseTimer += dt;
        if (c.reverseTimer >= c.autoReverseInterval) {
          c.reverseTimer = 0;
          c.dir *= -1;
          this.reversalTimer = 1.2;
        }
      }
    }

    const solids = [...this.boundaries, ...this.platforms, ...this.conveyors];
    this.player.update(dt, input, solids, this.conveyors);

    for (const draft of this.drafts) {
      draft.update(dt);
      if (this.player.intersects(draft)) {
        this.player.vx += draft.dir * 420 * dt;
        this.tension = Math.min(1, this.tension + 0.35 * dt);
        if (this.player.takeDamage(1)) {
          sfx.playDamage();
          this.snapTimer = 1.0;
          if (this.player.health <= 0) {
            this.gameOver = true;
            return;
          }
        }
      }
    }

    // Detect conveyor activation (stepping onto a belt)
    let currentBelt = -1;
    if (this.player.onGround) {
      for (let i = 0; i < this.conveyors.length; i++) {
        const c = this.conveyors[i];
        const onBelt =
          this.player.x + this.player.width > c.x &&
          this.player.x < c.x + c.w &&
          Math.abs(this.player.y + this.player.height - c.y) <= 2;
        if (onBelt) {
          currentBelt = i;
          break;
        }
      }
    }

    if (currentBelt !== -1 && currentBelt !== this.activeConveyorIndex) {
      this.conveyorActivations += 1;
      if (this.conveyorActivations % 3 === 0) {
        for (let i = 0; i < this.conveyors.length; i++) {
          if (i !== currentBelt) {
            this.conveyors[i].dir *= -1;
          }
        }
        this.reversalTimer = 1.4;
      }
    }
    this.activeConveyorIndex = currentBelt;

    if (this.reversalTimer > 0) {
      this.reversalTimer = Math.max(0, this.reversalTimer - dt);
    }

    for (const spool of this.spools) {
      spool.update(dt, this.conveyors);
    }

    const pAnchor = this.player.getThreadAnchor();
    let nearest = null;
    let nearestDist = 56;

    for (const spool of this.spools) {
      spool.selected = false;
      const sAnchor = spool.getThreadAnchor();
      const dist = Math.hypot(pAnchor.x - sAnchor.x, pAnchor.y - sAnchor.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = spool;
      }
    }

    if (this.snapTimer > 0) {
      this.snapTimer = Math.max(0, this.snapTimer - dt);
    }

    let isWinding = false;
    if (nearest) {
      nearest.selected = true;
      const baseWindRate = 0.72;
      const accuracyMultiplier = this.tension > 0.85 ? 1.2 : this.tension > 0.55 ? 1.1 : 1.0;

      if (input.windHeld && !nearest.isFullyWound() && this.threadRemaining > 0) {
        isWinding = true;
        nearest.channel = input.activeChannel || 1;
        nearest.wind(baseWindRate * accuracyMultiplier * dt);
        this.threadRemaining = Math.max(0, this.threadRemaining - 45 * dt);
        const loadFactor = 1 + this.getWoundCount() * 0.08;
        this.tension = Math.min(1, this.tension + 0.58 * loadFactor * dt);

        if (nearest.isFullyWound() && !nearest.scored) {
          nearest.scored = true;
          sfx.playSpoolComplete();
          const safeBonus = this.tension <= 0.55 ? 50 : 0;
          this.score += 100 + safeBonus;
        }

        if (this.tension >= 1) {
          sfx.playSnap();
          nearest.windProgress = 0;
          nearest.connected = false;
          nearest.scored = false;
          this.tension = 0;
          this.snapTimer = 1.4;
        }
      } else if (input.unwindHeld && nearest.windProgress > 0) {
        nearest.unwind(baseWindRate * dt);
        this.threadRemaining = Math.min(this.maxThread, this.threadRemaining + 38 * dt);
        if (!nearest.isFullyWound()) nearest.scored = false;
        this.tension = Math.max(0, this.tension - 0.65 * dt);
      }
    }

    if (!isWinding) {
      this.tension = Math.max(0, this.tension - 0.45 * dt);
    }

    if (this.getWoundCount() === this.getTotalSpools()) {
      this.score += 350 + Math.ceil(this.timeRemaining) * 5;
      this.completed = true;
    }

    for (const spark of this.sparks) {
      spark.y -= spark.speedY * dt;
      spark.x += Math.sin(this.time * 2 + spark.y * 0.05) * 10 * dt;
      if (spark.y < 30) {
        spark.y = CANVAS_HEIGHT - 45;
      }
    }
  }

  getWoundCount() {
    return this.spools.filter((s) => s.isFullyWound()).length;
  }

  getTotalSpools() {
    return this.spools.length;
  }

  render(ctx) {
    this.drawBackground(ctx);
    this.drawFurnaces(ctx);
    this.drawSparks(ctx);
    this.drawPlatforms(ctx);
    this.drawConveyors(ctx);
    this.drawBoundaries(ctx);
    for (const draft of this.drafts) {
      draft.render(ctx);
    }
    this.threadRenderer.render(ctx, this.player, this.spools);
    for (const spool of this.spools) {
      spool.render(ctx);
    }
    this.player.render(ctx);

    if (this.snapTimer > 0) {
      ctx.fillStyle = "rgba(201, 54, 43, 0.92)";
      ctx.font = "800 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("THREAD SNAPPED!", CANVAS_WIDTH / 2, 54);
    } else if (this.reversalTimer > 0) {
      ctx.fillStyle = COLORS.hazardYellow;
      ctx.font = "800 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CONVEYORS REVERSED!", CANVAS_WIDTH / 2, 54);
    }
  }

  drawBackground(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, "#140f0d");
    grad.addColorStop(0.6, "#221712");
    grad.addColorStop(1, "#331c13");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.fillStyle = "rgba(36, 30, 27, 0.55)";
    for (let x = 120; x < CANVAS_WIDTH; x += 210) {
      ctx.fillRect(x, 24, 18, CANVAS_HEIGHT - 60);
    }
  }

  drawFurnaces(ctx) {
    for (const f of this.furnaces) {
      const pulse = 0.78 + Math.sin(this.time * 3.4 + f.phase) * 0.22;

      ctx.fillStyle = COLORS.ironDark;
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.strokeStyle = COLORS.ironLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(f.x, f.y, f.w, f.h);

      ctx.fillStyle = COLORS.ironMid;
      ctx.fillRect(f.x + f.w * 0.3, f.y - 26, f.w * 0.4, 26);

      const fireboxX = f.x + 16;
      const fireboxY = f.y + f.h - 90;
      const fireboxW = f.w - 32;
      const fireboxH = 72;

      const glowGrad = ctx.createRadialGradient(
        fireboxX + fireboxW / 2,
        fireboxY + fireboxH * 0.65,
        8,
        fireboxX + fireboxW / 2,
        fireboxY + fireboxH * 0.5,
        fireboxW * 0.85
      );
      glowGrad.addColorStop(0, `rgba(255, 185, 80, ${pulse})`);
      glowGrad.addColorStop(0.5, `rgba(232, 83, 30, ${0.85 * pulse})`);
      glowGrad.addColorStop(1, "rgba(122, 28, 8, 0.2)");

      ctx.fillStyle = glowGrad;
      ctx.fillRect(fireboxX, fireboxY, fireboxW, fireboxH);

      ctx.fillStyle = COLORS.bgDark;
      for (let gx = fireboxX + 12; gx < fireboxX + fireboxW; gx += 16) {
        ctx.fillRect(gx, fireboxY, 4, fireboxH);
      }
    }
  }

  drawSparks(ctx) {
    for (const s of this.sparks) {
      ctx.fillStyle = `rgba(255, 155, 61, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlatforms(ctx) {
    for (const p of this.platforms) {
      ctx.fillStyle = COLORS.ironMid;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      ctx.fillStyle = COLORS.ironLight;
      ctx.fillRect(p.x, p.y, p.w, 4);

      ctx.fillStyle = COLORS.bgDark;
      ctx.fillRect(p.x, p.y + p.h - 3, p.w, 3);

      ctx.fillStyle = COLORS.rivet;
      for (let rx = p.x + 12; rx < p.x + p.w - 8; rx += 24) {
        ctx.beginPath();
        ctx.arc(rx, p.y + p.h / 2 + 1, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawConveyors(ctx) {
    for (const c of this.conveyors) {
      ctx.fillStyle = COLORS.conveyorBelt;
      ctx.fillRect(c.x, c.y, c.w, c.h);

      ctx.strokeStyle = COLORS.ironLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);

      const spacing = 20;
      const offset = ((this.time * c.speed * c.dir) % spacing + spacing) % spacing;

      ctx.fillStyle = COLORS.conveyorTread;
      for (let tx = c.x + offset; tx < c.x + c.w - 4; tx += spacing) {
        ctx.fillRect(tx, c.y + 3, 6, c.h - 6);
      }

      ctx.fillStyle = COLORS.rivet;
      ctx.beginPath();
      ctx.arc(c.x + 10, c.y + c.h / 2, 6, 0, Math.PI * 2);
      ctx.arc(c.x + c.w - 10, c.y + c.h / 2, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = COLORS.hazardYellow;
      ctx.font = "700 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.dir > 0 ? ">>>" : "<<<", c.x + c.w / 2, c.y + c.h / 2 + 1);
    }
  }

  drawBoundaries(ctx) {
    for (const b of this.boundaries) {
      ctx.fillStyle = COLORS.ironDark;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      if (b.type === "floor") {
        ctx.fillStyle = COLORS.ironLight;
        ctx.fillRect(b.x, b.y, b.w, 4);
      }
    }
  }
}
