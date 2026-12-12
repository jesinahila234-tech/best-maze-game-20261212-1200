// input.js — keyboard and mouse for Lanternfall. Held keys walk continuously
// (the newest direction wins), a click on a corridor plans a walk there,
// and every button render.js drew last frame is clickable.

import { BUTTONS, BOARD, boardGeometry } from './render.js';

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function bindInput(canvas, shell, actions) {
  const held = []; // stack of direction codes, newest last

  function refreshHeldDir() {
    const run = shell.run;
    if (!run) return;
    const top = held[held.length - 1];
    run.heldDir = top ? KEY_DIRS[top] : null;
  }

  window.addEventListener('keydown', (event) => {
    actions.anyInput();
    const code = event.code;
    if (KEY_DIRS[code]) {
      event.preventDefault();
      if (!held.includes(code)) held.push(code);
      if (shell.screen === 'playing') {
        shell.run.autoPath = [];
        shell.run.queuedDir = KEY_DIRS[code];
        refreshHeldDir();
      }
      return;
    }
    if (event.repeat) return;
    if (code === 'KeyH') actions.compass();
    else if (code === 'KeyR') actions.restart();
    else if (code === 'KeyM') actions.mute();
    else if (code === 'KeyP') actions.pauseToggle();
    else if (code === 'Escape') actions.escape();
    else if (code === 'Enter' || code === 'Space') { event.preventDefault(); actions.confirm(); }
    else if (/^Digit[1-5]$/.test(code)) actions.pickLevel(Number(code.slice(5)));
  });

  window.addEventListener('keyup', (event) => {
    const i = held.indexOf(event.code);
    if (i >= 0) held.splice(i, 1);
    refreshHeldDir();
  });
  window.addEventListener('blur', () => { held.length = 0; refreshHeldDir(); });

  canvas.addEventListener('pointerdown', (event) => {
    actions.anyInput();
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    for (let i = BUTTONS.length - 1; i >= 0; i--) {
      const b = BUTTONS[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        actions.button(b.id);
        return;
      }
    }
    if (shell.screen !== 'playing') return;
    if (x < BOARD.x || x > BOARD.x + BOARD.w || y < BOARD.y || y > BOARD.y + BOARD.h) return;
    const geo = boardGeometry(shell.run.maze);
    const cx = Math.floor((x - geo.ox) / geo.cell);
    const cy = Math.floor((y - geo.oy) / geo.cell);
    if (cx >= 0 && cy >= 0 && cx < shell.run.maze.w && cy < shell.run.maze.h) {
      actions.clickCell(cx, cy);
    }
  });
}
