// Ember Clash — all canvas drawing: the sunset stage, the fighters,
// hit sparks, and the HUD (health, timer, rounds, meter).
import { ARENA, STAGE } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.shake = 0;
    this.time = 0;
  }

  addShake(amount) { this.shake = Math.max(this.shake, amount); }

  spawnSparks(x, y, color, count, power = 1) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2 + Math.random() * 5) * power;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.5,
        life: 14 + Math.random() * 10,
        maxLife: 24,
        color,
        size: 2 + Math.random() * 3.5,
      });
    }
  }

  spawnBlockSpark(x, y) { this.spawnSparks(x, y, '#9fd8ff', 8, 0.7); }

  drawStage(t) {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, 0, 0, ARENA.height);
    g.addColorStop(0, STAGE.skyTop);
    g.addColorStop(0.45, STAGE.skyMid);
    g.addColorStop(0.75, STAGE.skyLow);
    g.addColorStop(1, '#3a2417');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    // Sun.
    ctx.fillStyle = STAGE.sunColor;
    ctx.beginPath();
    ctx.arc(640, 330, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
    ctx.beginPath();
    ctx.arc(640, 330, 118, 0, Math.PI * 2);
    ctx.fill();

    // Far mountains, near ridge.
    ctx.fillStyle = STAGE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(180, 380); ctx.lineTo(360, 500); ctx.lineTo(560, 360);
    ctx.lineTo(760, 500); ctx.lineTo(960, 390); ctx.lineTo(1140, 510);
    ctx.lineTo(1280, 430); ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = STAGE.mountainNear;
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.lineTo(240, 460); ctx.lineTo(480, 550); ctx.lineTo(720, 450);
    ctx.lineTo(980, 560); ctx.lineTo(1280, 470); ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
    ctx.closePath(); ctx.fill();

    // Arena floor.
    const fg = ctx.createLinearGradient(0, ARENA.groundY, 0, ARENA.height);
    fg.addColorStop(0, STAGE.floorTop);
    fg.addColorStop(1, STAGE.floorBottom);
    ctx.fillStyle = fg;
    ctx.fillRect(0, ARENA.groundY, ARENA.width, ARENA.height - ARENA.groundY);
    ctx.fillStyle = 'rgba(255, 210, 62, 0.35)';
    ctx.fillRect(0, ARENA.groundY, ARENA.width, 4);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    for (let x = 40; x < ARENA.width; x += 90) {
      ctx.beginPath(); ctx.moveTo(x, ARENA.groundY + 14); ctx.lineTo(x - 24, ARENA.height); ctx.stroke();
    }

    // Torches at both ends, flames flickering.
    this._drawTorch(96, ARENA.groundY);
    this._drawTorch(1184, ARENA.groundY);
    void t;
  }

  _drawTorch(x, groundY) {
    const { ctx } = this;
    const flick = Math.sin(this.time * 0.3 + x) * 3;
    ctx.fillStyle = '#2a1a0e';
    ctx.fillRect(x - 5, groundY - 86, 10, 86);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 9, groundY - 92, 18, 10);
    const fg = ctx.createRadialGradient(x, groundY - 108 + flick, 2, x, groundY - 108 + flick, 26);
    fg.addColorStop(0, '#fff3b0');
    fg.addColorStop(0.5, STAGE.torchFlame);
    fg.addColorStop(1, 'rgba(255, 106, 42, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x, groundY - 108 + flick, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFighter(f) {
    const { ctx } = this;
    const dir = f.facingRight ? 1 : -1;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(dir, 1);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 4, f.width * 0.62, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const h = f.height;
    const bob = f.state === 'idle' ? Math.sin(this.time * 0.09 + f.x) * 2 : 0;
    const flash = f.flash > 0;
    const body = flash ? '#ffffff' : f.def.color;
    const dark = flash ? '#dddddd' : f.def.dark;
    const accent = f.def.accent;
    const airborne = !f.onGround;

    ctx.translate(0, -bob * (airborne ? 0 : 1));
    if (f.state === 'ko') {
      this._drawKo(f, body, dark, accent);
      ctx.restore();
      return;
    }
    if (f.state === 'win') {
      this._drawWin(f, body, dark, accent);
      ctx.restore();
      return;
    }

    const crouch = f.state === 'block' ? 0.88 : 1;
    const legSpread = f.state === 'walk' ? Math.sin(f.walkCycle * 0.35) * 9 : 6;
    // Legs.
    ctx.fillStyle = dark;
    ctx.fillRect(-14 - legSpread * 0.4, -h * 0.42 * crouch, 11, h * 0.42 * crouch);
    ctx.fillRect(3 + legSpread * 0.4, -h * 0.42 * crouch, 11, h * 0.42 * crouch);
    // Feet.
    ctx.fillStyle = '#241608';
    ctx.fillRect(-16 - legSpread * 0.4, -7, 15, 7);
    ctx.fillRect(1 + legSpread * 0.4, -7, 15, 7);

    // Torso.
    const torsoW = f.def.build === 'bulky' ? 46 : f.def.build === 'slim' ? 32 : 36;
    ctx.fillStyle = body;
    roundRect(ctx, -torsoW / 2, -h * 0.86 * crouch, torsoW, h * 0.46 * crouch, 8);
    ctx.fill();
    // Belt / sash.
    ctx.fillStyle = accent;
    ctx.fillRect(-torsoW / 2, -h * 0.46 * crouch, torsoW, 6);

    // Head and fighter-specific silhouette.
    const headY = -h * 0.86 * crouch - 16;
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(2, headY, 13, 0, Math.PI * 2); ctx.fill();
    if (f.def.build === 'slim') {
      // Ponytail + headband.
      ctx.fillStyle = '#2b1a12';
      ctx.beginPath(); ctx.moveTo(-8, headY - 6); ctx.quadraticCurveTo(-26, headY - 26, -14, headY - 34);
      ctx.quadraticCurveTo(-6, headY - 22, -2, headY - 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-11, headY - 8, 26, 4);
    } else if (f.def.build === 'bulky') {
      // Stone shoulder pads + topknot.
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(-torsoW / 2 + 2, -h * 0.8 * crouch, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(torsoW / 2 - 2, -h * 0.8 * crouch, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1d4e89';
      ctx.fillRect(-3, headY - 20, 8, 12);
    } else {
      // Hood + scarf.
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(2, headY - 2, 16, Math.PI, 0); ctx.fill();
      ctx.fillRect(-14, headY - 4, 32, 8);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(6, headY + 2); ctx.quadraticCurveTo(26, headY + 8, 30, headY + 22);
      ctx.lineTo(18, headY + 20); ctx.quadraticCurveTo(12, headY + 8, 2, headY + 6); ctx.closePath(); ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(8, headY - 3, 4, 4);

    // Arms — pose depends on state.
    this._drawArms(f, body, dark, accent, crouch);
    ctx.restore();
  }

  _drawArms(f, body, dark, accent, crouch) {
    const { ctx } = this;
    const h = f.height;
    const shoulderY = -h * 0.78 * crouch;
    if (f.state === 'attack' && f.move) {
      const p = f.moveTime / (f.move.startup + f.move.active + f.move.recovery);
      const extend = p < 0.4 ? p / 0.4 : 1 - Math.max(0, (p - 0.4) / 0.6) * 0.7;
      const reach = (f.move.range * f.reach) * 0.72 * extend + 18;
      ctx.strokeStyle = body;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(4, shoulderY); ctx.lineTo(reach, shoulderY + 6); ctx.stroke();
      // Fist / blade.
      if (f.move.key === 'special') {
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(reach + 8, shoulderY + 6, 12, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(reach + 8, shoulderY + 6, 18, 0, Math.PI * 2); ctx.stroke();
      } else if (f.move.key === 'heavy') {
        ctx.fillStyle = dark;
        ctx.beginPath(); ctx.arc(reach + 4, shoulderY + 6, 10, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#f2c89b';
        ctx.beginPath(); ctx.arc(reach + 2, shoulderY + 6, 8, 0, Math.PI * 2); ctx.fill();
      }
      // Rear guard arm.
      ctx.strokeStyle = dark;
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-4, shoulderY); ctx.lineTo(-16, shoulderY + 16); ctx.stroke();
      return;
    }
    if (f.state === 'block') {
      ctx.strokeStyle = body;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(2, shoulderY); ctx.lineTo(16, shoulderY - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, shoulderY); ctx.lineTo(14, shoulderY + 12); ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(16, shoulderY - 14); ctx.lineTo(16, shoulderY + 18); ctx.stroke();
      return;
    }
    if (f.state === 'hitstun' || f.state === 'blockstun') {
      ctx.strokeStyle = body;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(2, shoulderY); ctx.lineTo(-14, shoulderY - 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, shoulderY); ctx.lineTo(-18, shoulderY + 6); ctx.stroke();
      return;
    }
    // Idle / walk / jump guard.
    const swing = f.state === 'walk' ? Math.sin(f.walkCycle * 0.35) * 5 : 0;
    ctx.strokeStyle = body;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, shoulderY); ctx.lineTo(16, shoulderY + 12 + swing); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, shoulderY); ctx.lineTo(12, shoulderY + 18 - swing); ctx.stroke();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(16, shoulderY + 12 + swing, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12, shoulderY + 18 - swing, 6, 0, Math.PI * 2); ctx.fill();
    void accent;
  }

  _drawKo(f, body, dark, accent) {
    const { ctx } = this;
    // Lying flat, stars circling.
    ctx.fillStyle = body;
    roundRect(ctx, -f.width * 0.9, -16, f.width * 1.8, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(f.width * 0.95, -6, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(f.width * 0.95 - 12, -22, 24, 8);
    ctx.fillStyle = accent;
    for (let i = 0; i < 3; i += 1) {
      const a = this.time * 0.08 + (i * Math.PI * 2) / 3;
      const sx = f.width * 0.95 + Math.cos(a) * 26;
      const sy = -30 + Math.sin(a) * 8;
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
    }
    void dark;
  }

  _drawWin(f, body, dark, accent) {
    const { ctx } = this;
    const h = f.height;
    const bounce = Math.abs(Math.sin(this.time * 0.12)) * 8;
    ctx.translate(0, -bounce);
    ctx.fillStyle = dark;
    ctx.fillRect(-16, -h * 0.42, 11, h * 0.42);
    ctx.fillRect(5, -h * 0.42, 11, h * 0.42);
    ctx.fillStyle = body;
    roundRect(ctx, -18, -h * 0.86, 36, h * 0.46, 8);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(2, -h * 0.86 - 14, 13, 0, Math.PI * 2); ctx.fill();
    // Raised fist.
    ctx.strokeStyle = body;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(6, -h * 0.78); ctx.lineTo(26, -h * 1.12); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(28, -h * 1.12, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-6, -h * 0.78); ctx.lineTo(-20, -h * 0.6); ctx.stroke();
  }

  drawParticles() {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  updateParticles() {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
      p.life -= 1;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shake > 0) this.shake *= 0.86;
    if (this.shake < 0.4) this.shake = 0;
  }

  drawHud(p1, p2, timerSec, banner) {
    const { ctx } = this;
    const barW = 470;
    const barH = 24;
    const y = 26;
    this._healthBar(56, y, barW, barH, p1, false);
    this._healthBar(1280 - 56 - barW, y, barW, barH, p2, true);
    // Timer.
    ctx.fillStyle = '#1c1030';
    ctx.beginPath(); ctx.arc(640, y + barH / 2 + 6, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, Math.ceil(timerSec))), 640, y + barH / 2 + 7);
    // Names + round pips.
    ctx.font = 'bold 19px sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = p1.def.color;
    ctx.fillText(`${p1.name}  ${p1.def.title.toUpperCase()}`, 56, y + barH + 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = p2.def.color;
    ctx.fillText(`${p2.def.title.toUpperCase()}  ${p2.name}`, 1224, y + barH + 24);
    this._roundPips(56, y + barH + 44, p1.roundsWon);
    this._roundPips(1224, y + barH + 44, p2.roundsWon, true);
    // Meters.
    this._meterBar(56, 668, 300, p1, false);
    this._meterBar(1280 - 56 - 300, 668, 300, p2, true);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.textAlign = 'left';
    ctx.fillText('SPECIAL', 56, 660);
    ctx.textAlign = 'right';
    ctx.fillText('SPECIAL', 1224, 660);
    // Centre banner.
    if (banner) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 84px sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = banner.color || '#ffd23e';
      ctx.fillText(banner.text, 640, 300);
      if (banner.sub) {
        ctx.font = 'bold 28px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(banner.sub, 640, 360);
      }
      ctx.restore();
    }
  }

  _healthBar(x, y, w, h, f, flip) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    const ratio = Math.max(0, f.hp / f.maxHp);
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffdf3e');
    grad.addColorStop(0.5, '#ff8a2a');
    grad.addColorStop(1, '#ff2e4d');
    ctx.fillStyle = '#3a0d12';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = grad;
    const fw = Math.floor(w * ratio);
    if (flip) ctx.fillRect(x + w - fw, y, fw, h);
    else ctx.fillRect(x, y, fw, h);
    if (ratio <= 0.3) {
      ctx.fillStyle = ratio <= 0.15 ? '#ffffff' : '#ffd23e';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOW', x + w / 2, y + h / 2 + 1);
    }
  }

  _roundPips(x, y, wins, flip = false) {
    const { ctx } = this;
    for (let i = 0; i < ARENA.roundsToWin; i += 1) {
      const px = flip ? x - i * 26 : x + i * 26;
      ctx.beginPath();
      ctx.arc(px - (flip ? 10 : -10) + (flip ? 0 : 10), y, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < wins ? '#ffd23e' : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _meterBar(x, y, w, f, flip) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, 12);
    ctx.fillStyle = '#12303f';
    ctx.fillRect(x, y, w, 8);
    const ratio = f.meter / 100;
    const mw = Math.floor(w * ratio);
    ctx.fillStyle = ratio >= 0.5 ? '#7ef0e0' : '#3fa7c4';
    if (flip) ctx.fillRect(x + w - mw, y, mw, 8);
    else ctx.fillRect(x, y, mw, 8);
    if (ratio >= 0.5) {
      ctx.strokeStyle = '#7ef0e0';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 2, y - 2, w + 4, 12);
    }
  }

  // Full-screen text screens (title, select, match end).
  drawTitle(selected) {
    const { ctx } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20, 8, 40, 0.55)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 96px sans-serif';
    ctx.shadowColor = '#ff6a2a';
    ctx.shadowBlur = 30;
    ctx.fillText('EMBER CLASH', 640, 220);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('A TWO-PLAYER FIGHTING GAME', 640, 272);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Player 1:  A / D move   W jump   S block   F punch   G kick   H special', 640, 340);
    ctx.fillText('Player 2:  ← / → move   ↑ jump   ↓ block   K punch   L kick   ; special', 640, 372);
    ctx.fillStyle = selected ? '#7ef0e0' : '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    const pulse = 0.7 + Math.sin(this.time * 0.12) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('PRESS ENTER OR CLICK TO START', 640, 460);
    ctx.globalAlpha = 1;
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#c9b8e8';
    ctx.fillText('Best of 3 rounds · 60 seconds · first to 2 round wins takes the match', 640, 510);
    ctx.fillText('Three original fighters · build meter to unleash a special', 640, 536);
    ctx.restore();
  }

  drawSelect(p1Pick, p2Pick, p1Locked, p2Locked, fighters) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 8, 40, 0.6)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('CHOOSE YOUR FIGHTER', 640, 110);
    const cardW = 300;
    const cardH = 380;
    const gap = 40;
    const totalW = fighters.length * cardW + (fighters.length - 1) * gap;
    let x = (ARENA.width - totalW) / 2;
    fighters.forEach((f, i) => {
      const y = 160;
      const isP1 = p1Pick === i;
      const isP2 = p2Pick === i;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, x - 4, y - 4, cardW + 8, cardH + 8, 14);
      ctx.fill();
      ctx.fillStyle = f.color;
      roundRect(ctx, x, y, cardW, cardH, 12);
      ctx.fill();
      // Silhouette preview.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + cardW / 2, y + 300, 90, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241608';
      ctx.fillRect(x + cardW / 2 - 26, y + 200, 52, 96);
      ctx.fillStyle = f.dark;
      ctx.beginPath();
      ctx.arc(x + cardW / 2, y + 170, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2c89b';
      ctx.beginPath();
      ctx.arc(x + cardW / 2, y + 168, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(f.name, x + cardW / 2, y + 70);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(f.title.toUpperCase(), x + cardW / 2, y + 104);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#ffffff';
      this._wrapText(f.blurb, x + cardW / 2, y + 314, cardW - 40, 20);
      ctx.font = 'bold 15px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`HP ${f.hp}   SPD ${f.speed.toFixed(2)}   DMG ${f.damage.toFixed(2)}`, x + cardW / 2, y + 362);
      if (isP1) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 6;
        roundRect(ctx, x - 4, y - 4, cardW + 8, cardH + 8, 14);
        ctx.stroke();
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(p1Locked ? 'P1 LOCKED ✓' : '◀ P1 ▶', x + cardW / 2, y + cardH + 30);
      }
      if (isP2) {
        ctx.strokeStyle = '#7ef0e0';
        ctx.lineWidth = 6;
        roundRect(ctx, x - 10, y - 10, cardW + 20, cardH + 20, 16);
        ctx.stroke();
        ctx.fillStyle = '#7ef0e0';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(p2Locked ? 'P2 LOCKED ✓' : '◀ P2 ▶', x + cardW / 2, y + cardH + 56);
      }
      x += cardW + gap;
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px sans-serif';
    ctx.fillText('P1: A / D to pick, F to lock in      P2: ← / → to pick, K to lock in', 640, 640);
    ctx.restore();
  }

  _wrapText(text, cx, y, maxW, lineH) {
    const { ctx } = this;
    const words = text.split(' ');
    let line = '';
    let yy = y;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, cx, yy);
        line = w;
        yy += lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, cx, yy);
  }

  drawMatchEnd(winnerName, winnerColor, isDraw) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 8, 40, 0.62)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = isDraw ? '#ffffff' : winnerColor;
    ctx.font = 'bold 88px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 20;
    ctx.fillText(isDraw ? 'DRAW!' : `${winnerName} WINS!`, 640, 300);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(isDraw ? 'Nobody takes the match.' : 'Takes the match — best of 3 rounds.', 640, 360);
    const pulse = 0.7 + Math.sin(this.time * 0.12) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('PRESS R FOR A REMATCH', 640, 450);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  frame(p1, p2, timerSec, banner, screen, selectState) {
    const { ctx } = this;
    this.time += 1;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawStage(this.time);
    if (p1 && p2) {
      this.drawFighter(p1);
      this.drawFighter(p2);
      this.drawParticles();
      this.drawHud(p1, p2, timerSec, banner);
    }
    if (screen === 'title') this.drawTitle(false);
    else if (screen === 'select' && selectState) {
      this.drawSelect(
        selectState.p1Pick, selectState.p2Pick,
        selectState.p1Locked, selectState.p2Locked, selectState.fighters,
      );
    } else if (screen === 'matchEnd' && selectState) {
      this.drawMatchEnd(selectState.winnerName, selectState.winnerColor, selectState.isDraw);
    }
    ctx.restore();
    this.updateParticles();
  }
}
