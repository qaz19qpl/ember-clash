// Ember Clash — one fighter: physics, state machine and attacks.
// A fighter is a small state machine: idle, walk, jump, block, attack
// (startup / active / recovery), hitstun, blockstun, ko and win pose.
// Positions are in arena pixels; x is the fighter's centre.
import { ARENA, MOVES } from './config.js';

export const FIGHTER_STATES = [
  'idle', 'walk', 'jump', 'block', 'attack', 'hitstun', 'blockstun', 'ko', 'win',
];

export class Fighter {
  constructor(def, x, facingRight) {
    this.def = def;
    this.name = def.name;
    this.x = x;
    this.y = ARENA.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facingRight = facingRight;
    this.width = def.width;
    this.height = def.height;
    this.maxHp = def.hp;
    this.hp = def.hp;
    this.meter = 0;
    this.state = 'idle';
    this.stateTime = 0;
    this.move = null;
    this.moveTime = 0;
    this.hasHit = false;
    this.onGround = true;
    this.walkCycle = 0;
    this.roundsWon = 0;
    this.flash = 0;
    this.blocking = false;
  }

  get speed() { return ARENA.walkSpeed * this.def.speed; }
  get jumpSpeed() { return ARENA.jumpSpeed * this.def.jump; }
  get reach() { return (this.def.reach || 1); }
  get busy() { return ['attack', 'hitstun', 'blockstun', 'ko', 'win'].includes(this.state); }

  reset(x, facingRight) {
    this.x = x;
    this.y = ARENA.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facingRight = facingRight;
    this.hp = this.maxHp;
    this.meter = 0;
    this.state = 'idle';
    this.stateTime = 0;
    this.move = null;
    this.hasHit = false;
    this.onGround = true;
    this.flash = 0;
    this.blocking = false;
  }

  face(opponentX) {
    if (this.state === 'ko' || this.state === 'win') return;
    this.facingRight = opponentX >= this.x;
  }

  startAttack(moveKey, sounds) {
    if (this.busy || !this.onGround) return false;
    const move = MOVES[moveKey];
    if (!move) return false;
    if (moveKey === 'special') {
      if (this.meter < move.meterCost) return false;
      this.meter -= move.meterCost;
    }
    this.move = move;
    this.moveTime = 0;
    this.hasHit = false;
    this.state = 'attack';
    this.stateTime = 0;
    this.blocking = false;
    if (sounds) sounds.whiff();
    return true;
  }

  // Damage numbers already include the attacker's damage multiplier.
  takeHit(move, attacker, sounds) {
    const wasBlocking = this.blocking && this.onGround && this.state !== 'attack';
    if (wasBlocking && this.facingAwayFrom(attacker)) {
      // Blocking the wrong way: the hit lands clean.
      return this._applyHit(move, attacker, false, sounds);
    }
    return this._applyHit(move, attacker, wasBlocking, sounds);
  }

  facingAwayFrom(attacker) {
    // True when the attacker is behind this fighter.
    return (attacker.x > this.x) !== this.facingRight;
  }

  _applyHit(move, attacker, blocked, sounds) {
    const chip = blocked ? Math.ceil(move.damage * 0.15) : move.damage;
    this.hp = Math.max(0, this.hp - chip);
    this.meter = Math.min(100, this.meter + (blocked ? 3 : 6));
    this.flash = 5;
    this.stunFrames = blocked ? move.blockstun : move.hitstun;
    const dir = attacker.x < this.x ? 1 : -1;
    if (blocked) {
      this.state = 'blockstun';
      this.stateTime = 0;
      this.vx = dir * move.knockback * 0.35;
      if (sounds) sounds.blockHit();
      return { blocked: true, damage: chip, ko: false };
    }
    this.state = 'hitstun';
    this.stateTime = 0;
    this.vx = dir * move.knockback;
    if (this.hp <= 0) {
      this.state = 'ko';
      this.stateTime = 0;
      this.vy = -8;
      this.onGround = false;
      if (sounds) sounds.ko();
      return { blocked: false, damage: chip, ko: true };
    }
    if (sounds) {
      if (move.key === 'special') sounds.hitSpecial();
      else if (move.key === 'heavy') sounds.hitHeavy();
      else sounds.hitLight();
    }
    return { blocked: false, damage: chip, ko: false };
  }

  update(input, pressed, sounds) {
    this.stateTime += 1;
    if (this.flash > 0) this.flash -= 1;

    if (this.state === 'ko' || this.state === 'win') {
      this._physics();
      return;
    }

    if (this.state === 'hitstun' && this.stateTime >= (this.stunFrames || 12)) {
      this.state = 'idle';
      this.stateTime = 0;
    }
    if (this.state === 'blockstun' && this.stateTime >= 8) {
      this.state = 'idle';
      this.stateTime = 0;
    }

    if (this.state === 'attack') {
      this.moveTime += 1;
      const total = this.move.startup + this.move.active + this.move.recovery;
      if (this.moveTime >= total) {
        this.state = 'idle';
        this.stateTime = 0;
        this.move = null;
      }
      this._physics();
      return;
    }

    if (!this.onGround) {
      this.state = 'jump';
      this._physics();
      return;
    }

    // Grounded, free to act.
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const toward = this.facingRight ? dir : -dir;
    this.blocking = input.block && toward <= 0;
    if (this.blocking) {
      this.state = 'block';
      this.vx = 0;
    } else if (dir !== 0) {
      this.state = 'walk';
      this.vx = dir * this.speed;
      this.walkCycle += 1;
    } else {
      this.state = 'idle';
      this.vx = 0;
    }

    if (pressed.jump && this.onGround) {
      this.vy = this.jumpSpeed;
      this.onGround = false;
      this.state = 'jump';
      this.blocking = false;
      if (sounds) sounds.jump();
    }
    if (pressed.light) this.startAttack('light', sounds);
    else if (pressed.heavy) this.startAttack('heavy', sounds);
    else if (pressed.special) this.startAttack('special', sounds);

    this._physics();
  }

  _stunFrames() {
    return this.stunFrames || 12;
  }

  _physics() {
    this.x += this.vx;
    this.y += this.vy;
    if (!this.onGround) {
      this.vy += ARENA.gravity;
      if (this.y >= ARENA.groundY) {
        this.y = ARENA.groundY;
        this.vy = 0;
        this.onGround = true;
        if (this.state === 'jump') { this.state = 'idle'; this.stateTime = 0; }
      }
    }
    if (this.state !== 'ko') {
      this.vx *= 0.82;
      if (Math.abs(this.vx) < 0.05) this.vx = 0;
    }
    const half = this.width / 2;
    this.x = Math.max(ARENA.leftWall + half, Math.min(ARENA.rightWall - half, this.x));
  }

  // Current attack hitbox, or null outside the active window.
  attackBox() {
    if (this.state !== 'attack' || !this.move) return null;
    if (this.moveTime < this.move.startup) return null;
    if (this.moveTime >= this.move.startup + this.move.active) return null;
    const dir = this.facingRight ? 1 : -1;
    const range = this.move.range * this.reach;
    const reachX = this.x + dir * (this.width / 2 + range / 2);
    return {
      x: reachX - range / 2,
      y: this.y - this.height * 0.72,
      w: range,
      h: 34,
      move: this.move,
    };
  }

  bodyBox() {
    const crouch = this.state === 'block' ? 0.86 : 1;
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height * crouch,
      w: this.width,
      h: this.height * crouch,
    };
  }
}

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
