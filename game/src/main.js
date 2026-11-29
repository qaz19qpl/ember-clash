// Ember Clash — bootstrap: canvas, loop, menus by mouse, shot scenes.
import { Input } from './input.js';
import { Game } from './game.js';
import { FIGHTERS } from './config.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
const input = new Input();

// Exposed for play-testing and for the screenshot driver.
window.__game = game;
window.__shotReady = false;

canvas.addEventListener('mousedown', (e) => {
  game.sounds.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  if (game.screen === 'title') {
    game.screen = 'select';
    game.screenTime = 0;
    game.sounds.uiPick();
    return;
  }
  if (game.screen === 'select') {
    // Click a fighter card to pick it for P1, double duty for P2 with shift.
    const cardW = 300;
    const gap = 40;
    const totalW = FIGHTERS.length * cardW + (FIGHTERS.length - 1) * gap;
    let cx = (canvas.width - totalW) / 2;
    FIGHTERS.forEach((f, i) => {
      if (x >= cx && x <= cx + cardW && y >= 160 && y <= 540) {
        if (e.shiftKey) {
          game.p2Pick = i;
          game.p2Locked = true;
        } else {
          game.p1Pick = i;
          game.p1Locked = true;
        }
        game.sounds.uiPick();
        if (game.p1Locked && game.p2Locked) game.startMatch();
      }
      cx += cardW + gap;
    });
    return;
  }
  if (game.screen === 'matchEnd') {
    game.sounds.uiPick();
    game.startMatch();
  }
});

function frame() {
  game.update(input);
  game.render();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot scenes: ?shot=title|select|fight|ko stages a fixed frame
// and flags readiness once a few frames have painted.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.stageScene(shot);
  let painted = 0;
  (function paintShot() {
    game.render();
    painted += 1;
    if (painted >= 6) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(paintShot);
  })();
} else {
  window.__shotReady = true;
  requestAnimationFrame(frame);
}
