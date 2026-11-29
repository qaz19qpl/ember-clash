// Ember Clash — synthesized sound effects with plain WebAudio.
// No audio files are shipped; every sound is built from oscillators
// and filtered noise at run time. Audio starts on first user input.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._unlocked = false;
  }

  unlock() {
    if (this._unlocked) return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this._unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  _tone({ freq, endFreq, dur, type, gain, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur, gain, freq, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  uiMove() { this._tone({ freq: 520, dur: 0.06, type: 'sine', gain: 0.12 }); }
  uiPick() {
    this._tone({ freq: 660, dur: 0.08, type: 'triangle', gain: 0.16 });
    this._tone({ freq: 990, dur: 0.1, type: 'triangle', gain: 0.12, when: 0.06 });
  }
  roundBell() {
    this._tone({ freq: 880, dur: 0.7, type: 'sine', gain: 0.22 });
    this._tone({ freq: 1318, dur: 0.5, type: 'sine', gain: 0.1, when: 0.02 });
  }
  fightCall() { this._tone({ freq: 220, endFreq: 440, dur: 0.18, type: 'square', gain: 0.14 }); }
  whiff() { this._noise({ dur: 0.09, gain: 0.1, freq: 2400 }); }
  hitLight() {
    this._noise({ dur: 0.08, gain: 0.28, freq: 1800 });
    this._tone({ freq: 180, endFreq: 70, dur: 0.09, type: 'sine', gain: 0.3 });
  }
  hitHeavy() {
    this._noise({ dur: 0.14, gain: 0.36, freq: 1200 });
    this._tone({ freq: 140, endFreq: 45, dur: 0.16, type: 'sine', gain: 0.4 });
  }
  hitSpecial() {
    this._noise({ dur: 0.22, gain: 0.4, freq: 900 });
    this._tone({ freq: 320, endFreq: 40, dur: 0.28, type: 'sawtooth', gain: 0.22 });
    this._tone({ freq: 1200, endFreq: 2400, dur: 0.16, type: 'sine', gain: 0.1 });
  }
  blockHit() {
    this._tone({ freq: 1250, endFreq: 900, dur: 0.07, type: 'square', gain: 0.12 });
    this._noise({ dur: 0.05, gain: 0.12, freq: 4000 });
  }
  jump() { this._tone({ freq: 300, endFreq: 560, dur: 0.1, type: 'sine', gain: 0.1 }); }
  ko() {
    this._tone({ freq: 90, endFreq: 30, dur: 0.8, type: 'sine', gain: 0.5 });
    this._noise({ dur: 0.5, gain: 0.35, freq: 700 });
    this._tone({ freq: 523, dur: 0.3, type: 'triangle', gain: 0.14, when: 0.45 });
    this._tone({ freq: 784, dur: 0.4, type: 'triangle', gain: 0.14, when: 0.6 });
  }
}
