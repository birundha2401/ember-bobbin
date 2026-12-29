import { COLORS } from "./constants.js";

export class PlayerBobbin {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 28;
    this.height = 36;
    this.vx = 0;
    this.vy = 0;
    this.speed = 260;
    this.jumpForce = -620;
    this.gravity = 1100;
    this.onGround = false;
    this.pulseTime = 0;
    this.maxHealth = 3;
    this.health = 3;
    this.invulnTimer = 0;
  }

  takeDamage(amount = 1) {
    if (this.invulnTimer > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnTimer = 1.2;
    return true;
  }

  update(dt, input, solids, conveyors) {
    this.pulseTime += dt;
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Smooth horizontal movement
    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    const targetVx = moveDir * this.speed;
    const accel = this.onGround ? 18 : 10;
    this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);

    // Jump
    if (input.jump && this.onGround) {
      this.vy = this.jumpForce;
      this.onGround = false;
    }

    // Gravity
    this.vy += this.gravity * dt;

    // Horizontal move & collision
    this.x += this.vx * dt;
    for (const s of solids) {
      if (this.intersects(s)) {
        if (this.vx > 0) this.x = s.x - this.width;
        else if (this.vx < 0) this.x = s.x + s.w;
        this.vx = 0;
      }
    }

    // Vertical move & collision
    this.y += this.vy * dt;
    this.onGround = false;
    for (const s of solids) {
      if (this.intersects(s)) {
        if (this.vy > 0) {
          this.y = s.y - this.height;
          this.vy = 0;
          this.onGround = true;
        } else if (this.vy < 0) {
          this.y = s.y + s.h;
          this.vy = 0;
        }
      }
    }

    // Conveyor belt push when standing on top
    if (this.onGround && conveyors) {
      for (const c of conveyors) {
        const onBelt =
          this.x + this.width > c.x &&
          this.x < c.x + c.w &&
          Math.abs(this.y + this.height - c.y) <= 2;
        if (onBelt) {
          this.x += c.speed * c.dir * dt;
        }
      }
    }
  }

  intersects(rect) {
    return (
      this.x < rect.x + rect.w &&
      this.x + this.width > rect.x &&
      this.y < rect.y + rect.h &&
      this.y + this.height > rect.y
    );
  }

  getThreadAnchor() {
    return {
      x: this.x + this.width / 2,
      y: this.y + this.height / 2,
    };
  }

  render(ctx) {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 12) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
    }

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;
    const glow = 0.75 + Math.sin(this.pulseTime * 4) * 0.25;

    // Bright ember aura for high visibility
    ctx.fillStyle = `rgba(255, 167, 38, ${0.28 * glow})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();

    // Wound ember thread core
    ctx.fillStyle = "#ff9800";
    ctx.fillRect(this.x + 4, this.y + 6, this.width - 8, this.height - 12);

    // Bright inner highlight
    ctx.fillStyle = "#ffe082";
    ctx.fillRect(this.x + 8, this.y + 8, 6, this.height - 16);

    // Thread wrap lines
    ctx.strokeStyle = "#fff3e0";
    ctx.lineWidth = 1.5;
    for (let wy = this.y + 10; wy <= this.y + this.height - 10; wy += 5) {
      ctx.beginPath();
      ctx.moveTo(this.x + 4, wy);
      ctx.lineTo(this.x + this.width - 4, wy);
      ctx.stroke();
    }

    // Top & bottom metallic bobbin flanges
    ctx.fillStyle = "#b0bec5";
    ctx.fillRect(this.x, this.y, this.width, 6);
    ctx.fillRect(this.x, this.y + this.height - 6, this.width, 6);

    ctx.strokeStyle = "#120e0c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(this.x, this.y, this.width, 6);
    ctx.strokeRect(this.x, this.y + this.height - 6, this.width, 6);

    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 12) % 2 === 0) {
      ctx.restore();
    }
  }
}

export class Spool {
  constructor(x, y, connected = false, channel = 1) {
    this.x = x;
    this.y = y;
    this.width = 24;
    this.height = 28;
    this.windProgress = connected ? 1 : 0;
    this.connected = connected;
    this.channel = channel; // 1 = Ember, 2 = Arc
    this.selected = false;
  }

  update(dt, conveyors) {
    if (!conveyors) return;
    for (const c of conveyors) {
      const onBelt =
        this.x + this.width > c.x &&
        this.x < c.x + c.w &&
        Math.abs(this.y + this.height - c.y) <= 2;
      if (onBelt) {
        this.x += c.speed * c.dir * dt;
        // Keep spool within the conveyor belt's ends
        if (this.x < c.x + 6) this.x = c.x + 6;
        if (this.x + this.width > c.x + c.w - 6) {
          this.x = c.x + c.w - 6 - this.width;
        }
      }
    }
  }

  wind(amount) {
    this.windProgress = Math.min(1, this.windProgress + amount);
    this.connected = this.windProgress > 0;
  }

  unwind(amount) {
    this.windProgress = Math.max(0, this.windProgress - amount);
    this.connected = this.windProgress > 0;
  }

  isFullyWound() {
    return this.windProgress >= 1;
  }

  getThreadAnchor() {
    return {
      x: this.x + this.width / 2,
      y: this.y + this.height / 2,
    };
  }

  render(ctx) {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 12) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
    }

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;

    // Selection highlight ring
    if (this.selected) {
      ctx.strokeStyle = COLORS.emberCore;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Spool core background (unwound)
    ctx.fillStyle = "#4d433d";
    ctx.fillRect(this.x + 4, this.y + 5, this.width - 8, this.height - 10);

    // Wound thread fill (colored by active channel)
    if (this.windProgress > 0) {
      const innerH = this.height - 10;
      const fillH = innerH * this.windProgress;
      const chColor = this.channel === 2 ? "#4fc3f7" : COLORS.emberCore;
      const chDim = this.channel === 2 ? "#0288d1" : COLORS.emberGlow;
      ctx.fillStyle = this.isFullyWound() ? chColor : chDim;
      ctx.fillRect(this.x + 4, this.y + 5 + (innerH - fillH), this.width - 8, fillH);
    }

    // Top & bottom flanges
    const flangeColor = this.isFullyWound() ? COLORS.rivet : COLORS.ironMid;
    ctx.fillStyle = flangeColor;
    ctx.fillRect(this.x, this.y, this.width, 5);
    ctx.fillRect(this.x, this.y + this.height - 5, this.width, 5);

    ctx.strokeStyle = COLORS.bgDark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(this.x, this.y, this.width, 5);
    ctx.strokeRect(this.x, this.y + this.height - 5, this.width, 5);

    // Winding progress bar & prompt when selected or partially wound
    if (this.selected || (this.windProgress > 0 && this.windProgress < 1)) {
      const barW = 36;
      const barH = 5;
      const barX = cx - barW / 2;
      const barY = this.y - 12;

      ctx.fillStyle = COLORS.bgDark;
      ctx.fillRect(barX, barY, barW, barH);

      ctx.fillStyle = COLORS.emberCore;
      ctx.fillRect(barX, barY, barW * this.windProgress, barH);

      ctx.strokeStyle = COLORS.ironLight;
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, barW, barH);

      if (this.selected) {
        ctx.fillStyle = COLORS.emberCore;
        ctx.font = "700 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("[E] Wind  [Q] Unwind", cx, barY - 6);
      }
    }
  }
}

export class ThreadRenderer {
  render(ctx, player, spools) {
    const channels = [
      { id: 1, glow: "rgba(232, 83, 30, 0.35)", core: COLORS.emberCore },
      { id: 2, glow: "rgba(79, 195, 247, 0.35)", core: "#4fc3f7" },
    ];

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const ch of channels) {
      const connectedSpools = spools.filter((s) => s.connected && s.channel === ch.id);
      if (connectedSpools.length === 0) continue;

      const points = [
        ...connectedSpools.map((s) => s.getThreadAnchor()),
        player.getThreadAnchor(),
      ];

      ctx.strokeStyle = ch.glow;
      ctx.lineWidth = 7;
      this.tracePath(ctx, points);
      ctx.stroke();

      ctx.strokeStyle = ch.core;
      ctx.lineWidth = 2.5;
      this.tracePath(ctx, points);
      ctx.stroke();
    }

    ctx.restore();
  }

  tracePath(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2 + 14; // Slight natural sag
      ctx.quadraticCurveTo(midX, midY, curr.x, curr.y);
    }
  }
}

export class CharcoalDraft {
  constructor(x, y, w, h, speed, minX, maxX) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.speed = speed;
    this.dir = 1;
    this.minX = minX;
    this.maxX = maxX;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    this.x += this.speed * this.dir * dt;
    if (this.x <= this.minX) {
      this.x = this.minX;
      this.dir = 1;
    } else if (this.x + this.w >= this.maxX) {
      this.x = this.maxX - this.w;
      this.dir = -1;
    }
  }

  render(ctx) {
    const pulse = 0.55 + Math.sin(this.time * 5) * 0.25;

    // Visible danger zone fill
    ctx.fillStyle = `rgba(180, 40, 25, ${0.24 * pulse})`;
    ctx.fillRect(this.x, this.y, this.w, this.h);

    // Hazard dashed border
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = `rgba(255, 110, 64, ${0.8 * pulse})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(this.x, this.y, this.w, this.h);
    ctx.restore();

    // Swirling charcoal streaks
    ctx.fillStyle = "rgba(40, 32, 30, 0.7)";
    for (let i = 0; i < 3; i++) {
      const sx = this.x + ((this.time * 60 * this.dir + i * 28) % (this.w - 16) + (this.w - 16)) % (this.w - 16) + 4;
      const sy = this.y + 8 + i * ((this.h - 16) / 3);
      ctx.fillRect(sx, sy, 12, 4);
    }
  }
}
