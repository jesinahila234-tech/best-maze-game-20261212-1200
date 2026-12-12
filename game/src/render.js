// render.js — drawing Lanternfall: the stone chart, the lantern light, the
// parchment MAP that fills as you explore, and every screen around the run.
// Palette rule: warm amber is you and your tools, teal is always the EXIT,
// crimson is always a warden — the way out stays findable at a glance.

import { formatTime, LEVELS } from './levels.js';
import { exploredFraction } from './state.js';
import { keyOf } from './maze.js';

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 24, y: 84, w: 832, h: 596 };
export const PANEL = { x: 872, y: 84, w: 384, h: 596 };
export const BUTTONS = []; // {id,x,y,w,h} refreshed every frame for input.js

const INK = '#e8e2d0';
const DIM = '#9aa5c4';
const AMBER = '#ffb042';
const GOLD = '#ffd98a';
const TEAL = '#3fe8bd';
const CRIMSON = '#ff6b5e';

export function boardGeometry(maze) {
  const cell = Math.min(BOARD.w / maze.w, BOARD.h / maze.h);
  return {
    cell,
    ox: BOARD.x + (BOARD.w - cell * maze.w) / 2,
    oy: BOARD.y + (BOARD.h - cell * maze.h) / 2,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = '#141b31') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#2c3760';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = '600', font = 'Georgia, serif') {
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawKeyIcon(ctx, cx, cy, s, colour = GOLD) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.beginPath(); ctx.arc(cx - s * 0.28, cy, s * 0.30, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.02, cy); ctx.lineTo(cx + s * 0.55, cy);
  ctx.moveTo(cx + s * 0.38, cy); ctx.lineTo(cx + s * 0.38, cy + s * 0.30);
  ctx.moveTo(cx + s * 0.55, cy); ctx.lineTo(cx + s * 0.55, cy + s * 0.38);
  ctx.stroke();
  ctx.restore();
}

function drawFlaskIcon(ctx, cx, cy, s) {
  ctx.save();
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.16, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.16, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.34, cy + s * 0.1);
  ctx.quadraticCurveTo(cx + s * 0.4, cy + s * 0.5, cx, cy + s * 0.5);
  ctx.quadraticCurveTo(cx - s * 0.4, cy + s * 0.5, cx - s * 0.34, cy + s * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe3ae';
  ctx.beginPath(); ctx.arc(cx - s * 0.1, cy + s * 0.12, s * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawGate(ctx, cx, cy, cell, gate, time) {
  const w = cell * 0.92, h = cell * 0.92;
  ctx.save();
  ctx.translate(cx, cy);
  // Stone posts either side of the barred gate.
  ctx.fillStyle = '#5a6a9c';
  ctx.fillRect(-w / 2, -h / 2, cell * 0.16, h);
  ctx.fillRect(w / 2 - cell * 0.16, -h / 2, cell * 0.16, h);
  const swing = gate.open ? gate.swing : 0;
  ctx.globalAlpha = 1 - swing * 0.85;
  ctx.translate(-w / 2 + cell * 0.16, 0);
  ctx.scale(Math.max(0.12, 1 - swing * 0.88), 1);
  ctx.strokeStyle = gate.open ? '#8a94b8' : GOLD;
  ctx.lineWidth = Math.max(2, cell * 0.09);
  const bars = 4;
  for (let i = 0; i < bars; i++) {
    const bx = (w - cell * 0.32) * (i / (bars - 1));
    ctx.beginPath(); ctx.moveTo(bx, -h / 2 + 2); ctx.lineTo(bx, h / 2 - 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, -h * 0.22); ctx.lineTo(w - cell * 0.32, -h * 0.22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, h * 0.22); ctx.lineTo(w - cell * 0.32, h * 0.22); ctx.stroke();
  ctx.restore();
  if (!gate.open) {
    const pulse = 0.75 + Math.sin(time * 3) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawKeyIcon(ctx, cx, cy - cell * 0.02, cell * 0.52);
    ctx.restore();
  }
}

function drawExitDoor(ctx, cx, cy, cell, time) {
  const pulse = 0.5 + Math.sin(time * 2.6) * 0.5;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.7);
  glow.addColorStop(0, 'rgba(63,232,189,' + (0.55 + pulse * 0.25) + ')');
  glow.addColorStop(1, 'rgba(63,232,189,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.7, cy - cell * 1.7, cell * 3.4, cell * 3.4);
  // Arched door.
  const w = cell * 0.78, h = cell * 0.95;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.12);
  ctx.quadraticCurveTo(cx, cy - h * 0.72, cx + w / 2, cy - h * 0.12);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = '#0e4d3d';
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - h * 0.42); ctx.lineTo(cx, cy + h / 2);
  ctx.strokeStyle = 'rgba(63,232,189,.65)';
  ctx.lineWidth = Math.max(1.5, cell * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#d9fff2';
  ctx.beginPath(); ctx.arc(cx - w * 0.13, cy + h * 0.05, Math.max(2, cell * 0.07), 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + w * 0.13, cy + h * 0.05, Math.max(2, cell * 0.07), 0, Math.PI * 2); ctx.fill();
  // EXIT banner above the arch.
  const bw = Math.max(52, cell * 1.9), bh = Math.max(19, cell * 0.62);
  roundRect(ctx, cx - bw / 2, cy - h / 2 - bh - 3, bw, bh, 6);
  ctx.fillStyle = '#06382b';
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, 'EXIT →', cx, cy - h / 2 - bh / 2 - 2, Math.max(13, cell * 0.44), '#a9ffe4', 'center', '800', 'Arial, sans-serif');
  ctx.restore();
}

function drawCartographer(ctx, cx, cy, cell, face, time, moving) {
  const bob = moving ? Math.sin(time * 16) * cell * 0.045 : Math.sin(time * 2.4) * cell * 0.02;
  ctx.save();
  ctx.translate(cx, cy + bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.ellipse(0, cell * 0.40, cell * 0.30, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.42);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.1, cell * 0.30, cell * 0.40);
  ctx.quadraticCurveTo(0, cell * 0.30, -cell * 0.30, cell * 0.40);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.1, 0, -cell * 0.42);
  ctx.closePath();
  const cloak = ctx.createLinearGradient(0, -cell * 0.42, 0, cell * 0.42);
  cloak.addColorStop(0, '#e08a3c');
  cloak.addColorStop(1, '#9c521f');
  ctx.fillStyle = cloak;
  ctx.fill();
  ctx.strokeStyle = '#5e3010';
  ctx.lineWidth = Math.max(1.5, cell * 0.05);
  ctx.stroke();
  // Hood and face, turned toward travel.
  ctx.fillStyle = '#f2c894';
  ctx.beginPath(); ctx.arc(face[0] * cell * 0.07, -cell * 0.24 + face[1] * cell * 0.04, cell * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a3f16';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.beginPath(); ctx.arc(0, -cell * 0.25, cell * 0.21, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  // Lantern held out front.
  const lx = face[0] * cell * 0.42 + (face[1] !== 0 ? cell * 0.30 : 0);
  const ly = cell * 0.06 + face[1] * cell * 0.30;
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.85);
  lg.addColorStop(0, 'rgba(255,214,130,.95)');
  lg.addColorStop(0.35, 'rgba(255,176,66,.45)');
  lg.addColorStop(1, 'rgba(255,176,66,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(lx - cell * 0.85, ly - cell * 0.85, cell * 1.7, cell * 1.7);
  ctx.fillStyle = '#3a2a12';
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.16, cell * 0.22, cell * 0.32, 3);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  roundRect(ctx, lx - cell * 0.07, ly - cell * 0.10, cell * 0.14, cell * 0.20, 2);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, cx, cy, cell, time) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 5 + cx) * cell * 0.03);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.ellipse(0, cell * 0.40, cell * 0.32, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Crimson hood, taller and narrower than the cartographer.
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.52);
  ctx.quadraticCurveTo(cell * 0.30, -cell * 0.15, cell * 0.27, cell * 0.42);
  ctx.quadraticCurveTo(0, cell * 0.32, -cell * 0.27, cell * 0.42);
  ctx.quadraticCurveTo(-cell * 0.30, -cell * 0.15, 0, -cell * 0.52);
  ctx.closePath();
  const robe = ctx.createLinearGradient(0, -cell * 0.52, 0, cell * 0.42);
  robe.addColorStop(0, '#a8323e');
  robe.addColorStop(1, '#571c2b');
  ctx.fillStyle = robe;
  ctx.fill();
  ctx.strokeStyle = '#2c0d16';
  ctx.lineWidth = Math.max(1.5, cell * 0.05);
  ctx.stroke();
  // Pale mask and burning eyes.
  ctx.fillStyle = '#e9ddc8';
  ctx.beginPath(); ctx.ellipse(0, -cell * 0.26, cell * 0.15, cell * 0.19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CRIMSON;
  ctx.beginPath(); ctx.arc(-cell * 0.06, -cell * 0.28, Math.max(1.8, cell * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cell * 0.06, -cell * 0.28, Math.max(1.8, cell * 0.045), 0, Math.PI * 2); ctx.fill();
  // Patrol lantern, cold red.
  const lg = ctx.createRadialGradient(cell * 0.34, cell * 0.08, 1, cell * 0.34, cell * 0.08, cell * 0.7);
  lg.addColorStop(0, 'rgba(255,107,94,.55)');
  lg.addColorStop(1, 'rgba(255,107,94,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(-cell * 0.4, -cell * 0.62, cell * 1.5, cell * 1.4);
  ctx.restore();
}

function drawMazeBoard(ctx, run, time, now) {
  const { maze } = run;
  const geo = boardGeometry(maze);
  const { cell, ox, oy } = geo;
  const p = run.player;
  const px = p.px + (p.tx - p.px) * p.t;
  const py = p.py + (p.ty - p.py) * p.t;
  const shakeX = run.shake > 0 ? (Math.random() - 0.5) * run.shake * 14 : 0;
  const shakeY = run.shake > 0 ? (Math.random() - 0.5) * run.shake * 10 : 0;

  panelBox(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, '#0d1326');
  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.beginPath();
  ctx.rect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  ctx.clip();

  // Floors: checkerboard slate, warmed where your boots have inked the chart.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (maze.walls[y * maze.w + x]) continue;
      const cx = ox + x * cell, cy = oy + y * cell;
      const visits = run.visitedCount.get(keyOf(x, y)) || 0;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#3a4880' : '#333f73';
      ctx.fillRect(cx, cy, cell + 0.5, cell + 0.5);
      if (visits > 0) {
        ctx.fillStyle = 'rgba(255,176,66,' + Math.min(0.20, 0.07 + visits * 0.03) + ')';
        ctx.fillRect(cx, cy, cell + 0.5, cell + 0.5);
      }
      if (run.deadEnds.has(keyOf(x, y)) && visits > 0 && !(x === run.exit[0] && y === run.exit[1])) {
        ctx.strokeStyle = 'rgba(255,154,138,.55)';
        ctx.lineWidth = Math.max(1.5, cell * 0.06);
        const m = cell * 0.30;
        ctx.beginPath();
        ctx.moveTo(cx + m, cy + m); ctx.lineTo(cx + cell - m, cy + cell - m);
        ctx.moveTo(cx + cell - m, cy + m); ctx.lineTo(cx + m, cy + cell - m);
        ctx.stroke();
      }
    }
  }

  // Breadcrumb ink trail.
  ctx.fillStyle = 'rgba(255,217,138,.75)';
  const seenTrail = new Set();
  for (const [x, y] of run.trail) {
    const k = keyOf(x, y);
    if (seenTrail.has(k)) continue;
    seenTrail.add(k);
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, Math.max(2, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  // Walls: stone blocks with a lit top edge, so corridors read instantly.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!maze.walls[y * maze.w + x]) continue;
      const cx = ox + x * cell, cy = oy + y * cell;
      const grad = ctx.createLinearGradient(cx, cy, cx, cy + cell);
      grad.addColorStop(0, '#7d8fc0');
      grad.addColorStop(0.22, '#5d6ea3');
      grad.addColorStop(1, '#44537f');
      ctx.fillStyle = grad;
      ctx.fillRect(cx, cy, cell + 0.5, cell + 0.5);
      ctx.fillStyle = 'rgba(190,205,245,.55)';
      ctx.fillRect(cx, cy, cell + 0.5, Math.max(2, cell * 0.09));
      ctx.strokeStyle = 'rgba(13,18,38,.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
      if ((x * 7 + y * 13) % 5 === 0) {
        ctx.fillStyle = 'rgba(20,27,52,.5)';
        ctx.fillRect(cx + cell * 0.18, cy + cell * 0.55, cell * 0.3, Math.max(2, cell * 0.08));
      }
    }
  }

  // Start marker.
  const sx = ox + (run.start[0] + 0.5) * cell, sy = oy + (run.start[1] + 0.5) * cell;
  ctx.strokeStyle = 'rgba(232,226,208,.8)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, cell * 0.34, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'START', sx + cell * 0.9, sy, Math.max(10, cell * 0.36), 'rgba(232,226,208,.92)', 'left', '700', 'Arial, sans-serif');

  // Pickups and gates (only where charted, so discovery still matters).
  for (const flask of run.oil) {
    if (flask.taken || !run.explored.has(keyOf(flask.x, flask.y))) continue;
    const cx = ox + (flask.x + 0.5) * cell, cy = oy + (flask.y + 0.5) * cell + Math.sin(time * 3 + flask.x) * 2;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.8);
    g.addColorStop(0, 'rgba(255,157,46,.5)'); g.addColorStop(1, 'rgba(255,157,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - cell * 0.8, cy - cell * 0.8, cell * 1.6, cell * 1.6);
    drawFlaskIcon(ctx, cx, cy, cell * 0.8);
  }
  for (const key of run.keys) {
    if (key.taken || !run.explored.has(keyOf(key.x, key.y))) continue;
    const cx = ox + (key.x + 0.5) * cell, cy = oy + (key.y + 0.5) * cell + Math.sin(time * 3.4 + key.y) * 2;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.85);
    g.addColorStop(0, 'rgba(255,217,138,.55)'); g.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - cell * 0.85, cy - cell * 0.85, cell * 1.7, cell * 1.7);
    drawKeyIcon(ctx, cx, cy, cell * 0.85);
  }
  for (const gate of run.gates) {
    drawGate(ctx, ox + (gate.x + 0.5) * cell, oy + (gate.y + 0.5) * cell, cell, gate, time);
  }

  // Fog of the uncharted: explored stays readable, unexplored is dim stone.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const d = Math.hypot(x - px, y - py);
      let alpha = 0;
      if (d > run.lightRadius) alpha = run.explored.has(keyOf(x, y)) ? 0.28 : 0.44;
      else if (d > run.lightRadius - 1.6) alpha = 0.22 * (d - (run.lightRadius - 1.6)) / 1.6;
      if (alpha > 0.01) {
        ctx.fillStyle = 'rgba(6,9,20,' + alpha.toFixed(3) + ')';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
  }

  // Lantern warmth over everything near the cartographer.
  const pcx = ox + (px + 0.5) * cell, pcy = oy + (py + 0.5) * cell;
  const warm = ctx.createRadialGradient(pcx, pcy, cell * 0.4, pcx, pcy, cell * run.lightRadius);
  warm.addColorStop(0, 'rgba(255,190,90,.30)');
  warm.addColorStop(0.55, 'rgba(255,160,60,.13)');
  warm.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);

  // The EXIT beacon shines through fog: worth finding, always marked.
  drawExitDoor(ctx, ox + (run.exit[0] + 0.5) * cell, oy + (run.exit[1] + 0.5) * cell, cell, time);

  for (const wd of run.wardens) {
    const wx = wd.px + (wd.tx - wd.px) * wd.t;
    const wy = wd.py + (wd.ty - wd.py) * wd.t;
    if (!run.explored.has(keyOf(Math.round(wx), Math.round(wy))) && Math.hypot(wx - px, wy - py) > run.lightRadius) continue;
    drawWarden(ctx, ox + (wx + 0.5) * cell, oy + (wy + 0.5) * cell, cell, time);
  }

  // Compass needle: a rationed arrow toward the EXIT.
  if (now < run.compassUntil) {
    const ang = Math.atan2(run.exit[1] - py, run.exit[0] - px);
    const remain = Math.min(1, (run.compassUntil - now) / 0.8);
    ctx.save();
    ctx.globalAlpha = remain;
    ctx.translate(pcx, pcy);
    ctx.rotate(ang);
    ctx.fillStyle = TEAL;
    ctx.strokeStyle = '#06382b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cell * 1.55, 0);
    ctx.lineTo(cell * 0.95, -cell * 0.34);
    ctx.lineTo(cell * 1.12, 0);
    ctx.lineTo(cell * 0.95, cell * 0.34);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    text(ctx, 'EXIT', pcx + Math.cos(ang) * cell * 2.15, pcy + Math.sin(ang) * cell * 2.15 - cell * 0.55, 15, TEAL, 'center', '800', 'Arial, sans-serif');
  }

  drawCartographer(ctx, pcx, pcy, cell, p.face, time, p.t < 1);

  for (const pt of run.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(ox + (pt.x + 0.5) * cell, oy + (pt.y + 0.5) * cell, Math.max(1.6, pt.size * cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of run.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    text(ctx, f.text, ox + (f.x + 0.5) * cell, oy + (f.y + 0.5) * cell, 19, f.colour, 'center', '800', 'Arial, sans-serif');
  }
  ctx.globalAlpha = 1;

  if (run.bumpFlash > 0) {
    ctx.fillStyle = 'rgba(255,107,94,' + (run.bumpFlash * 0.35) + ')';
    ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  }
  ctx.restore();

  // Message ribbon along the board foot.
  if (now < run.messageUntil && run.message) {
    const w = Math.min(BOARD.w - 60, 30 + run.message.length * 9.2);
    roundRect(ctx, BOARD.x + (BOARD.w - w) / 2, BOARD.y + BOARD.h - 46, w, 36, 9);
    ctx.fillStyle = 'rgba(10,14,30,.88)';
    ctx.fill();
    ctx.strokeStyle = '#8a6a34';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, run.message, BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h - 27, 17, '#ffe3ae', 'center', '600');
  }
  return geo;
}

function drawHud(ctx, run, shell) {
  panelBox(ctx, 18, 14, VIEW.w - 36, 58, '#111830');
  text(ctx, '🏮 LANTERNFALL', 38, 36, 24, GOLD, 'left', '800');
  text(ctx, 'The Cartographer’s Lantern', 40, 58, 13, DIM, 'left', 'italic 500');
  const stats = [
    ['LEVEL', run.level.n + ' · ' + run.level.name, INK],
    ['TIME', formatTime(run.elapsed), '#ffffff'],
    ['STEPS', String(run.steps), '#ffffff'],
    ['KEYS', String(run.keysHeld), GOLD],
    ['COMPASS', '× ' + run.compassLeft, TEAL],
    ['CHARTED', Math.round(exploredFraction(run) * 100) + '%', '#c9b98a'],
  ];
  let x = 330;
  const widths = [215, 105, 100, 92, 118, 110];
  stats.forEach(([label, value, colour], i) => {
    text(ctx, label, x, 30, 12, DIM, 'left', '800', 'Arial, sans-serif');
    text(ctx, value, x, 54, i === 0 ? 19 : 25, colour, 'left', '800', 'Arial, sans-serif');
    if (label === 'KEYS') drawKeyIcon(ctx, x + 52, 54, 22);
    x += widths[i];
  });
  if (shell.muted) text(ctx, 'MUTED (M)', VIEW.w - 42, 43, 14, CRIMSON, 'right', '800', 'Arial, sans-serif');
}

function drawMinimap(ctx, run, time) {
  const { maze } = run;
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.w, 330, '#171e36');
  text(ctx, 'MAP', PANEL.x + 22, PANEL.y + 30, 26, GOLD, 'left', '800', 'Arial, sans-serif');
  text(ctx, 'fills as you explore', PANEL.x + 96, PANEL.y + 32, 15, DIM, 'left', 'italic 500');
  text(ctx, Math.round(exploredFraction(run) * 100) + '% charted', PANEL.x + PANEL.w - 22, PANEL.y + 31, 17, '#c9b98a', 'right', '800', 'Arial, sans-serif');

  const mapX = PANEL.x + 22, mapY = PANEL.y + 52;
  const mapW = PANEL.w - 44, mapH = 252;
  const cell = Math.min(mapW / maze.w, mapH / maze.h);
  const ox = mapX + (mapW - cell * maze.w) / 2;
  const oy = mapY + (mapH - cell * maze.h) / 2;
  // Parchment.
  roundRect(ctx, mapX - 4, mapY - 4, mapW + 8, mapH + 8, 8);
  ctx.fillStyle = '#0c1122';
  ctx.fill();
  ctx.strokeStyle = '#3a4470';
  ctx.stroke();
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const explored = run.explored.has(keyOf(x, y));
      const wall = maze.walls[y * maze.w + x];
      if (!explored) ctx.fillStyle = wall ? '#232d52' : '#1a2140';
      else if (wall) ctx.fillStyle = '#46548a';
      else ctx.fillStyle = (run.visitedCount.get(keyOf(x, y)) || 0) > 0 ? '#e6cf9e' : '#b8a67e';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.4, cell + 0.4);
    }
  }
  // Ink trail on the parchment.
  ctx.fillStyle = '#8a5a1e';
  for (const [x, y] of run.trail) {
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, Math.max(1.4, cell * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const gate of run.gates) {
    ctx.fillStyle = gate.open ? '#7d8a5a' : GOLD;
    ctx.fillRect(ox + gate.x * cell + 1, oy + gate.y * cell + 1, cell - 2, cell - 2);
  }
  for (const key of run.keys) {
    if (key.taken || !run.explored.has(keyOf(key.x, key.y))) continue;
    drawKeyIcon(ctx, ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(11, cell * 1.1), '#8a5a00');
  }
  for (const wd of run.wardens) {
    if (!run.explored.has(keyOf(wd.x, wd.y))) continue;
    ctx.fillStyle = CRIMSON;
    ctx.beginPath();
    ctx.arc(ox + (wd.x + 0.5) * cell, oy + (wd.y + 0.5) * cell, Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // EXIT and player pins, always charted: the goal is marked, the route is not.
  const ex = ox + (run.exit[0] + 0.5) * cell, ey = oy + (run.exit[1] + 0.5) * cell;
  ctx.fillStyle = TEAL;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(5, cell * 0.5), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#06382b'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'EXIT', ex - 4, ey - Math.max(13, cell), 13, TEAL, 'right', '800', 'Arial, sans-serif');
  const p = run.player;
  const px = ox + (p.px + (p.tx - p.px) * p.t + 0.5) * cell;
  const py = oy + (p.py + (p.ty - p.py) * p.t + 0.5) * cell;
  const pulse = 1 + Math.sin(time * 4) * 0.18;
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(px, py, Math.max(5, cell * 0.5) * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.2; ctx.stroke();
  if (px > mapX + mapW - 52) text(ctx, 'YOU', px - 10, py - 12, 12, AMBER, 'right', '800', 'Arial, sans-serif');
  else text(ctx, 'YOU', px + 10, py - 10, 12, AMBER, 'left', '800', 'Arial, sans-serif');
}

function drawSidePanel(ctx, run, shell) {
  drawMinimap(ctx, run, shell.time);
  const y0 = PANEL.y + 344;
  panelBox(ctx, PANEL.x, y0, PANEL.w, PANEL.h - 344, '#141b31');
  text(ctx, 'THE CHART', PANEL.x + 22, y0 + 26, 15, GOLD, 'left', '800', 'Arial, sans-serif');
  const lines = [];
  const gatesLeft = run.gates.filter((g) => !g.open).length;
  const keysLeft = run.keys.filter((k) => !k.taken).length;
  lines.push(gatesLeft > 0
    ? '🔒 ' + gatesLeft + ' locked gate' + (gatesLeft > 1 ? 's' : '') + ' · ' +
      (run.keysHeld > 0 ? 'you hold a brass key!' : keysLeft + ' brass key' + (keysLeft === 1 ? '' : 's') + ' in dead ends')
    : '✦ Reach the glowing EXIT door.');
  if (run.wardens.length) lines.push('🟥 Wardens patrol — caught = START, +10s.');
  lines.push(run.lightBoost > 0
    ? '🪔 Lantern flaring wide (' + Math.ceil(run.lightBoost) + 's of oil left).'
    : '🪔 Find lamp oil to widen your light.');
  lines.push('🧭 Compass (H): ' + run.compassLeft + ' needle' + (run.compassLeft === 1 ? '' : 's') + ' left.');
  lines.forEach((line, i) => {
    text(ctx, line, PANEL.x + 22, y0 + 52 + i * 23, 15, INK, 'left', '500');
  });

  // Clickable controls.
  const buttons = [
    ['compass', '🧭 Compass  H'],
    ['restart', '↻ Restart  R'],
    ['pause', shell.screen === 'paused' ? '▶ Resume  P' : '⏸ Pause  P'],
    ['mute', shell.muted ? '🔇 Unmute  M' : '🔊 Sound  M'],
  ];
  const bw = (PANEL.w - 44 - 12) / 2;
  buttons.forEach(([id, label], i) => {
    const bx = PANEL.x + 22 + (i % 2) * (bw + 12);
    const by = y0 + 146 + Math.floor(i / 2) * 46;
    roundRect(ctx, bx, by, bw, 38, 9);
    ctx.fillStyle = '#1f2a4d';
    ctx.fill();
    ctx.strokeStyle = '#44548c';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, label, bx + bw / 2, by + 20, 16, INK, 'center', '700', 'Arial, sans-serif');
    BUTTONS.push({ id, x: bx, y: by, w: bw, h: 38 });
  });
  text(ctx, 'Move WASD / arrows · click a corridor to walk there', PANEL.x + PANEL.w / 2, y0 + PANEL.h - 344 - 13, 13.5, DIM, 'center', '500');
}

function drawMenu(ctx, run, shell) {
  ctx.fillStyle = 'rgba(7,10,22,.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 860, h = 596, x = (VIEW.w - w) / 2, y = 62;
  panelBox(ctx, x, y, w, h, 'rgba(17,23,44,.97)');
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 2;
  roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 10);
  ctx.stroke();
  text(ctx, '🏮', VIEW.w / 2, y + 52, 40, GOLD, 'center');
  text(ctx, 'LANTERNFALL', VIEW.w / 2, y + 104, 58, GOLD, 'center', '800');
  text(ctx, 'The Cartographer’s Lantern', VIEW.w / 2, y + 142, 22, '#c9b98a', 'center', 'italic 500');
  text(ctx, 'Chart five stone labyrinths by lantern-light. Your MAP fills as you walk —', VIEW.w / 2, y + 182, 18, INK, 'center', '500');
  text(ctx, 'find the brass keys, slip past the wardens, and reach the glowing EXIT.', VIEW.w / 2, y + 206, 18, INK, 'center', '500');

  const how = [
    ['🚶 Move', 'WASD / arrow keys, or click a corridor'],
    ['🗝 Keys & gates', 'a key opens one locked gate on the true route'],
    ['🟥 Wardens', 'caught = back to START and +10 seconds'],
    ['🪔 Lamp oil', 'widens your lantern light for 25 seconds'],
    ['🧭 Compass (H)', 'a rationed needle points to the EXIT'],
    ['⏱ The run', 'timed and step-counted — graded S / A / B / C'],
  ];
  how.forEach(([a, b], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const hx = x + 70 + col * 390;
    const hy = y + 248 + row * 44;
    text(ctx, a, hx, hy, 17, GOLD, 'left', '800', 'Arial, sans-serif');
    text(ctx, b, hx, hy + 20, 14.5, DIM, 'left', '500');
  });

  text(ctx, 'CHOOSE A CHART', VIEW.w / 2, y + 398, 15, DIM, 'center', '800', 'Arial, sans-serif');
  const cardW = 148, gap = 14;
  const totalW = LEVELS.length * cardW + (LEVELS.length - 1) * gap;
  LEVELS.forEach((level, i) => {
    const cx = VIEW.w / 2 - totalW / 2 + i * (cardW + gap);
    const cy = y + 418;
    const unlocked = level.n <= shell.progress.unlocked;
    const selected = level.n === shell.menuLevel;
    roundRect(ctx, cx, cy, cardW, 104, 11);
    ctx.fillStyle = selected ? '#2a3a6e' : '#182242';
    ctx.fill();
    ctx.strokeStyle = selected ? GOLD : '#3a4470';
    ctx.lineWidth = selected ? 2.6 : 1.4;
    ctx.stroke();
    text(ctx, 'LEVEL ' + level.n, cx + cardW / 2, cy + 24, 14, DIM, 'center', '800', 'Arial, sans-serif');
    text(ctx, unlocked ? level.name : '🔒 Locked', cx + cardW / 2, cy + 50, 16.5, unlocked ? INK : DIM, 'center', '700');
    const best = shell.progress.best[level.n];
    text(ctx, unlocked ? (best ? 'Best ' + formatTime(best.time) + ' · ' + best.grade : 'Par ' + formatTime(level.par)) : 'finish the chart before',
      cx + cardW / 2, cy + 76, 13.5, unlocked ? '#c9b98a' : DIM, 'center', '500', 'Arial, sans-serif');
    if (unlocked) BUTTONS.push({ id: 'level:' + level.n, x: cx, y: cy, w: cardW, h: 104 });
  });

  const bw = 300, bx = VIEW.w / 2 - bw / 2, by = y + h - 66;
  roundRect(ctx, bx, by, bw, 48, 11);
  const grad = ctx.createLinearGradient(bx, by, bx, by + 48);
  grad.addColorStop(0, '#ffb042');
  grad.addColorStop(1, '#e07f1f');
  ctx.fillStyle = grad;
  ctx.fill();
  text(ctx, '▶  Begin Level ' + shell.menuLevel + '   (Enter)', VIEW.w / 2, by + 25, 20, '#2a1802', 'center', '800', 'Arial, sans-serif');
  BUTTONS.push({ id: 'begin', x: bx, y: by, w: bw, h: 48 });
}

function drawWin(ctx, run, shell) {
  ctx.fillStyle = 'rgba(7,10,22,.66)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 620, h = 500, x = (VIEW.w - w) / 2, y = 104;
  panelBox(ctx, x, y, w, h, 'rgba(15,26,38,.98)');
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 10);
  ctx.stroke();
  text(ctx, '✦ CHART COMPLETE ✦', VIEW.w / 2, y + 52, 30, TEAL, 'center', '800', 'Arial, sans-serif');
  text(ctx, 'Level ' + run.level.n + ' · ' + run.level.name + ' — the EXIT door swings wide.', VIEW.w / 2, y + 88, 17, INK, 'center', '500');
  // Grade medallion.
  const gx = VIEW.w / 2, gy = y + 178;
  const medal = ctx.createRadialGradient(gx - 18, gy - 18, 8, gx, gy, 66);
  medal.addColorStop(0, '#ffe9b0');
  medal.addColorStop(1, '#d98a1f');
  ctx.fillStyle = medal;
  ctx.beginPath(); ctx.arc(gx, gy, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, run.grade || 'B', gx, gy + 4, 72, '#4a2c00', 'center', '800');
  text(ctx, 'GRADE', gx, gy + 88, 14, DIM, 'center', '800', 'Arial, sans-serif');

  const rows = [
    ['⏱ TIME', formatTime(run.elapsed), 'par ' + formatTime(run.level.par)],
    ['👣 STEPS', String(run.steps), 'charted ' + Math.round(exploredFraction(run) * 100) + '%'],
    ['🟥 CAUGHT', String(run.catches) + (run.catches ? '  (+' + run.catches * 10 + 's)' : ''), 'keys held ' + run.keysHeld],
  ];
  rows.forEach(([label, value, note], i) => {
    const ry = y + 302 + i * 42;
    text(ctx, label, x + 90, ry, 17, DIM, 'left', '800', 'Arial, sans-serif');
    text(ctx, value, VIEW.w / 2, ry, 26, '#ffffff', 'center', '800', 'Arial, sans-serif');
    text(ctx, note, x + w - 90, ry, 15, '#c9b98a', 'right', '500', 'Arial, sans-serif');
  });

  const hasNext = run.level.n < LEVELS.length;
  const bw = 264, gap = 18;
  const bx = VIEW.w / 2 - (hasNext ? bw + gap / 2 : bw / 2);
  const by = y + h - 70;
  if (hasNext) {
    roundRect(ctx, bx, by, bw, 50, 11);
    const grad = ctx.createLinearGradient(bx, by, bx, by + 50);
    grad.addColorStop(0, '#3fe8bd');
    grad.addColorStop(1, '#17a37e');
    ctx.fillStyle = grad;
    ctx.fill();
    text(ctx, 'Next chart →  (Enter)', bx + bw / 2, by + 26, 19, '#04241b', 'center', '800', 'Arial, sans-serif');
    BUTTONS.push({ id: 'next', x: bx, y: by, w: bw, h: 50 });
  }
  const mx = hasNext ? bx + bw + gap : bx;
  roundRect(ctx, mx, by, bw, 50, 11);
  ctx.fillStyle = '#1f2a4d';
  ctx.fill();
  ctx.strokeStyle = '#44548c';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, hasNext ? '↻ Replay / Menu  (Esc)' : '↻ Back to menu  (Enter)', mx + bw / 2, by + 26, 18, INK, 'center', '700', 'Arial, sans-serif');
  BUTTONS.push({ id: 'menu', x: mx, y: by, w: bw, h: 50 });
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(7,10,22,.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 460, h = 250, x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  panelBox(ctx, x, y, w, h, 'rgba(17,23,44,.97)');
  text(ctx, '⏸ PAUSED', VIEW.w / 2, y + 62, 36, GOLD, 'center', '800', 'Arial, sans-serif');
  text(ctx, 'The lantern waits. The clock is stopped.', VIEW.w / 2, y + 104, 17, INK, 'center', '500');
  text(ctx, 'P / Esc resume · R restart · M mute', VIEW.w / 2, y + 140, 15, DIM, 'center', '500', 'Arial, sans-serif');
  const bw = 240, bx = VIEW.w / 2 - bw / 2, by = y + 168;
  roundRect(ctx, bx, by, bw, 46, 10);
  ctx.fillStyle = '#ffb042';
  ctx.fill();
  text(ctx, '▶ Resume', VIEW.w / 2, by + 24, 19, '#2a1802', 'center', '800', 'Arial, sans-serif');
  BUTTONS.push({ id: 'pause', x: bx, y: by, w: bw, h: 46 });
}

// One frame. `shell` carries screen, clock, mute and saved progress.
export function drawGame(ctx, run, shell) {
  BUTTONS.length = 0;
  const bg = ctx.createRadialGradient(440, 380, 120, 640, 360, 900);
  bg.addColorStop(0, '#131a33');
  bg.addColorStop(1, '#080b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawHud(ctx, run, shell);
  drawMazeBoard(ctx, run, shell.time, shell.now);
  drawSidePanel(ctx, run, shell);
  if (shell.screen === 'menu') drawMenu(ctx, run, shell);
  else if (shell.screen === 'win') drawWin(ctx, run, shell);
  else if (shell.screen === 'paused') drawPaused(ctx);
}
