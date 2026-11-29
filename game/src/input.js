// Ember Clash — keyboard (and mouse) input for both players.
// Player 1: A/D move, W jump, S block, F light, G heavy, H special.
// Player 2: arrows move/jump/block, K light, L heavy, ; special.
// The game also exposes click targets on the menus through window.__uiClick.
const P1_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'KeyW',
  block: 'KeyS',
  light: 'KeyF',
  heavy: 'KeyG',
  special: 'KeyH',
};

const P2_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  jump: 'ArrowUp',
  block: 'ArrowDown',
  light: 'KeyK',
  heavy: 'KeyL',
  special: 'Semicolon',
};

function blankState() {
  return {
    left: false,
    right: false,
    jump: false,
    block: false,
    light: false,
    heavy: false,
    special: false,
  };
}

export class Input {
  constructor() {
    this.p1 = blankState();
    this.p2 = blankState();
    // Edge-triggered presses, consumed once per frame by the game loop.
    this.p1Pressed = blankState();
    this.p2Pressed = blankState();
    this.anyPressed = false;
    this.enterPressed = false;
    this.escapePressed = false;
    this._down = new Set();
    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));
    window.addEventListener('blur', () => this._releaseAll());
  }

  _apply(map, state, pressed, code, down) {
    for (const [action, key] of Object.entries(map)) {
      if (key !== code) continue;
      if (down && !state[action]) pressed[action] = true;
      state[action] = down;
      return true;
    }
    return false;
  }

  _onKey(e, down) {
    const code = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (down && this._down.has(code)) return;
    if (down) this._down.add(code);
    else this._down.delete(code);
    if (this._apply(P1_KEYS, this.p1, this.p1Pressed, code, down)) return;
    if (this._apply(P2_KEYS, this.p2, this.p2Pressed, code, down)) return;
    if (code === 'Enter' && down) this.enterPressed = true;
    if (code === 'Escape' && down) this.escapePressed = true;
    if (code === 'KeyR' && down) this.restartPressed = true;
    if (code === 'KeyM' && down) this.mutePressed = true;
    if (down) this.anyPressed = true;
  }

  _releaseAll() {
    this.p1 = blankState();
    this.p2 = blankState();
    this._down.clear();
  }

  // Call at the end of each frame so presses fire exactly once.
  endFrame() {
    this.p1Pressed = blankState();
    this.p2Pressed = blankState();
    this.anyPressed = false;
    this.enterPressed = false;
    this.escapePressed = false;
    this.restartPressed = false;
    this.mutePressed = false;
  }
}
