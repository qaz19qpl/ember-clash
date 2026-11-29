// Ember Clash — match flow: title, character select, round intros,
// the fight itself (hit resolution, timer, rounds), KO and rematch.
import { ARENA, FIGHTERS } from './config.js';
import { Fighter, boxesOverlap } from './fighter.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';

const SCREENS = ['title', 'select', 'intro', 'fight', 'roundEnd', 'matchEnd'];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.screen = 'title';
    this.screenTime = 0;
    this.p1Pick = 0;
    this.p2Pick = 1;
    this.p1Locked = false;
    this.p2Locked = false;
    this.p1 = null;
    this.p2 = null;
    this.round = 1;
    this.timerFrames = ARENA.roundTimeSec * 60;
    this.banner = null;
    this.hitstop = 0;
    this.roundWinner = null;
    this.matchWinner = null;
    this.isDraw = false;
    this._spawnFighters();
  }

  _spawnFighters() {
    const d1 = FIGHTERS[this.p1Pick];
    const d2 = FIGHTERS[this.p2Pick];
    this.p1 = new Fighter(d1, 420, true);
    this.p2 = new Fighter(d2, 860, false);
  }

  get state() { return this.screen; }

  startMatch() {
    this._spawnFighters();
    this.p1.roundsWon = 0;
    this.p2.roundsWon = 0;
    this.round = 1;
    this.matchWinner = null;
    this.isDraw = false;
    this._startRound();
  }

  _startRound() {
    this.p1.reset(420, true);
    this.p2.reset(860, false);
    this.p1.roundsWon = this.p1.roundsWon || 0;
    this.p2.roundsWon = this.p2.roundsWon || 0;
    this.timerFrames = ARENA.roundTimeSec * 60;
    this.screen = 'intro';
    this.screenTime = 0;
    this.banner = { text: `ROUND ${this.round}`, sub: `${this.p1.name}  vs  ${this.p2.name}`, color: '#ffffff' };
    this.sounds.roundBell();
  }

  _beginFight() {
    this.screen = 'fight';
    this.screenTime = 0;
    this.banner = { text: 'FIGHT!', color: '#ffd23e' };
    this.sounds.fightCall();
    setTimeout(() => { if (this.screen === 'fight') this.banner = null; }, 650);
  }

  _endRound(winner, reason) {
    this.roundWinner = winner;
    this.screen = 'roundEnd';
    this.screenTime = 0;
    if (winner) {
      winner.roundsWon += 1;
      winner.state = 'win';
      winner.stateTime = 0;
      const loser = winner === this.p1 ? this.p2 : this.p1;
      if (reason === 'ko') loser.state = 'ko';
    }
    if (reason === 'ko') {
      this.banner = { text: 'K.O.!', color: '#ff2e4d' };
    } else if (reason === 'time') {
      this.banner = { text: 'TIME UP!', color: '#ffd23e' };
    } else {
      this.banner = { text: 'DRAW!', color: '#ffffff' };
    }
    if (winner && winner.roundsWon >= ARENA.roundsToWin) {
      this.matchWinner = winner;
      this.screen = 'matchEnd';
      this.screenTime = 0;
      this.banner = null;
    }
  }

  _nextRoundOrEnd() {
    if (this.matchWinner) return;
    this.round += 1;
    this._startRound();
  }

  update(input) {
    this.screenTime += 1;
    if (input.mutePressed) this.sounds.muted = !this.sounds.muted;
    if (this.screen === 'title') {
      if (input.enterPressed || input.anyPressed) {
        this.sounds.unlock();
        this.sounds.uiPick();
        this.screen = 'select';
        this.screenTime = 0;
        this.p1Locked = false;
        this.p2Locked = false;
      }
      return;
    }
    if (this.screen === 'select') {
      this.sounds.unlock();
      if (!this.p1Locked) {
        if (input.p1Pressed.left) { this.p1Pick = (this.p1Pick + FIGHTERS.length - 1) % FIGHTERS.length; this.sounds.uiMove(); }
        if (input.p1Pressed.right) { this.p1Pick = (this.p1Pick + 1) % FIGHTERS.length; this.sounds.uiMove(); }
        if (input.p1Pressed.light) { this.p1Locked = true; this.sounds.uiPick(); }
      }
      if (!this.p2Locked) {
        if (input.p2Pressed.left) { this.p2Pick = (this.p2Pick + FIGHTERS.length - 1) % FIGHTERS.length; this.sounds.uiMove(); }
        if (input.p2Pressed.right) { this.p2Pick = (this.p2Pick + 1) % FIGHTERS.length; this.sounds.uiMove(); }
        if (input.p2Pressed.light) { this.p2Locked = true; this.sounds.uiPick(); }
      }
      if (this.p1Locked && this.p2Locked) this.startMatch();
      return;
    }
    if (this.screen === 'intro') {
      if (this.screenTime > 75) this._beginFight();
      return;
    }
    if (this.screen === 'roundEnd') {
      if (this.screenTime > 150) this._nextRoundOrEnd();
      return;
    }
    if (this.screen === 'matchEnd') {
      if (input.restartPressed || input.enterPressed) {
        this.sounds.uiPick();
        this.startMatch();
      }
      return;
    }
    if (this.screen !== 'fight') return;

    // Hitstop freezes both fighters for a beat after a clean hit.
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      return;
    }

    this.timerFrames -= 1;
    if (this.timerFrames <= 0) {
      this.timerFrames = 0;
      if (this.p1.hp === this.p2.hp) this._endRound(null, 'draw');
      else this._endRound(this.p1.hp > this.p2.hp ? this.p1 : this.p2, 'time');
      return;
    }

    this.p1.face(this.p2.x);
    this.p2.face(this.p1.x);
    this.p1.update(input.p1, input.p1Pressed, this.sounds);
    this.p2.update(input.p2, input.p2Pressed, this.sounds);
    this._separateBodies();
    this._resolveHits(this.p1, this.p2);
    this._resolveHits(this.p2, this.p1);

    if (this.p1.hp <= 0 || this.p2.hp <= 0) {
      const winner = this.p1.hp > 0 ? this.p1 : this.p2.hp > 0 ? this.p2 : null;
      this._endRound(winner, 'ko');
    }
  }

  _separateBodies() {
    const a = this.p1.bodyBox();
    const b = this.p2.bodyBox();
    const overlap = (a.x + a.w / 2) - (b.x + b.w / 2);
    const minGap = (a.w + b.w) / 2 + 2;
    if (Math.abs(overlap) < minGap && Math.abs(this.p1.y - this.p2.y) < 80) {
      const push = (minGap - Math.abs(overlap)) / 2;
      const dir = overlap >= 0 ? 1 : -1;
      this.p1.x += dir * push;
      this.p2.x -= dir * push;
      const half1 = this.p1.width / 2;
      const half2 = this.p2.width / 2;
      this.p1.x = Math.max(ARENA.leftWall + half1, Math.min(ARENA.rightWall - half1, this.p1.x));
      this.p2.x = Math.max(ARENA.leftWall + half2, Math.min(ARENA.rightWall - half2, this.p2.x));
    }
  }

  _resolveHits(attacker, defender) {
    const box = attacker.attackBox();
    if (!box || attacker.hasHit) return;
    const body = defender.bodyBox();
    if (!boxesOverlap(box, body)) return;
    attacker.hasHit = true;
    const scaled = { ...box.move, damage: Math.round(box.move.damage * attacker.def.damage) };
    const result = defender.takeHit(scaled, attacker, this.sounds);
    attacker.meter = Math.min(100, attacker.meter + box.move.meterGain);
    const midX = (box.x + box.w / 2 + defender.x) / 2;
    const midY = box.y + box.h / 2;
    if (result.blocked) {
      this.renderer.spawnBlockSpark(midX, midY);
      this.renderer.addShake(2);
    } else {
      this.renderer.spawnSparks(midX, midY, box.move.key === 'special' ? '#7ef0e0' : '#ffd23e', box.move.key === 'special' ? 22 : 12, box.move.key === 'heavy' ? 1.4 : 1);
      this.renderer.addShake(box.move.key === 'special' ? 10 : box.move.key === 'heavy' ? 6 : 3);
      this.hitstop = box.move.key === 'light' ? 3 : box.move.key === 'heavy' ? 5 : 7;
    }
  }

  render() {
    const timerSec = this.timerFrames / 60;
    const selectState = this.screen === 'select'
      ? { p1Pick: this.p1Pick, p2Pick: this.p2Pick, p1Locked: this.p1Locked, p2Locked: this.p2Locked, fighters: FIGHTERS }
      : this.screen === 'matchEnd'
        ? {
          winnerName: this.matchWinner ? this.matchWinner.name : '',
          winnerColor: this.matchWinner ? this.matchWinner.def.color : '#ffffff',
          isDraw: this.isDraw,
        }
        : null;
    const showFighters = this.screen !== 'title';
    this.renderer.frame(
      showFighters ? this.p1 : null,
      showFighters ? this.p2 : null,
      timerSec,
      this.banner,
      this.screen,
      selectState,
    );
  }

  // Deterministic scene setup for screenshots (see shots.js).
  stageScene(name) {
    this._spawnFighters();
    this.screen = 'fight';
    this.screenTime = 0;
    this.banner = null;
    this.hitstop = 0;
    if (name === 'fight') {
      this.p1.x = 520; this.p2.x = 760;
      this.p1.hp = 78; this.p2.hp = 64;
      this.p1.meter = 62; this.p2.meter = 35;
      this.p1.roundsWon = 1; this.p2.roundsWon = 0;
      this.timerFrames = 47 * 60;
      this.p2.state = 'attack';
      this.p2.move = { key: 'heavy', damage: 12, range: 104, startup: 9, active: 4, recovery: 17, hitstun: 17, blockstun: 11, knockback: 7, meterGain: 12 };
      this.p2.moveTime = 10;
      this.p1.state = 'block';
      this.p1.blocking = true;
      this.renderer.spawnSparks(640, 480, '#ffd23e', 14, 1);
    } else if (name === 'ko') {
      this.p1.x = 560; this.p2.x = 780;
      this.p1.hp = 45; this.p2.hp = 0;
      this.p1.meter = 80; this.p2.meter = 20;
      this.p1.roundsWon = 1; this.p2.roundsWon = 1;
      this.timerFrames = 12 * 60;
      this.p2.state = 'ko';
      this.p2.stateTime = 20;
      this.p1.state = 'win';
      this.banner = { text: 'K.O.!', color: '#ff2e4d' };
      this.renderer.spawnSparks(700, 470, '#ffd23e', 20, 1.3);
    } else if (name === 'select') {
      this.screen = 'select';
      this.p1Pick = 0;
      this.p2Pick = 2;
      this.p1Locked = true;
      this.p2Locked = false;
    } else if (name === 'title') {
      this.screen = 'title';
    }
  }
}

export { SCREENS };
