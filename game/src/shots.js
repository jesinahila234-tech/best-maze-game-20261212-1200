// shots.js — deterministic mid-run states for screenshots (?shot=cover|menu|
// deep|win&seed=N). Each state is built by actually walking the cartographer
// along real paths — collecting keys, opening gates, inking the map — so a
// screenshot shows the game exactly as a player would meet it mid-run.

import { createRun, revealAround } from './state.js';
import { findPath, keyOf } from './maze.js';
import { gradeRun } from './levels.js';

// Walk a path cell by cell, recording trail, steps and pickups as play does.
function walkPath(run, path, stopShort = 0) {
  const cells = stopShort > 0 ? path.slice(0, Math.max(0, path.length - stopShort)) : path;
  for (const [x, y] of cells) {
    const gate = run.gates.find((g) => g.x === x && g.y === y);
    if (gate && !gate.open) {
      if (run.keysHeld <= 0) break;
      run.keysHeld--;
      gate.open = true;
      gate.swing = 1;
    }
    run.player.x = x; run.player.y = y;
    run.player.px = x; run.player.py = y;
    run.player.tx = x; run.player.ty = y; run.player.t = 1;
    run.steps++;
    run.trail.push([x, y]);
    run.visitedCount.set(keyOf(x, y), (run.visitedCount.get(keyOf(x, y)) || 0) + 1);
    revealAround(run, x, y);
    for (const key of run.keys) {
      if (!key.taken && key.x === x && key.y === y) { key.taken = true; run.keysHeld++; }
    }
    for (const flask of run.oil) {
      if (!flask.taken && flask.x === x && flask.y === y) { flask.taken = true; run.lightBoost = 14; }
    }
  }
  run.started = true;
}

function pathTo(run, tx, ty, throughGates = false) {
  const blocked = throughGates ? null
    : new Set(run.gates.filter((g) => !g.open).map((g) => keyOf(g.x, g.y)));
  return findPath(run.maze, run.player.x, run.player.y, tx, ty, blocked) || [];
}

// Park a warden on a charted corridor a few cells from the cartographer,
// where its patrol would plausibly have brought it.
function stageWarden(run, warden, minDist) {
  const p = run.player;
  let best = null, bestScore = Infinity;
  for (const k of run.explored) {
    const [x, y] = k.split(',').map(Number);
    if (run.maze.walls[y * run.maze.w + x]) continue;
    const d = Math.abs(x - p.x) + Math.abs(y - p.y);
    if (d < minDist || d > minDist + 7) continue;
    if (run.gates.some((g) => g.x === x && g.y === y)) continue;
    if (x === run.exit[0] && y === run.exit[1]) continue;
    const score = Math.abs(d - (minDist + 2));
    if (score < bestScore) { bestScore = score; best = [x, y]; }
  }
  if (best) {
    warden.x = best[0]; warden.y = best[1];
    warden.px = best[0]; warden.py = best[1];
    warden.tx = best[0]; warden.ty = best[1];
    warden.t = 1; warden.wait = 999; // hold the pose for the shutter
    revealAround(run, best[0], best[1]);
  }
}

function coverState(seed, now) {
  const run = createRun(3, seed);
  // Detour toward the brass key, stopping short: key charted, not yet taken.
  if (run.keys[0]) {
    walkPath(run, pathTo(run, run.keys[0].x, run.keys[0].y), 3);
    walkPath(run, pathTo(run, run.start[0], run.start[1]));
  }
  // Then push along the true route until the locked gate is in lantern light.
  const gate = run.gates[0];
  if (gate) {
    const toGate = pathTo(run, gate.x, gate.y, true);
    walkPath(run, toGate, 4);
    revealAround(run, gate.x, gate.y);
  }
  if (run.wardens[0]) stageWarden(run, run.wardens[0], 4);
  run.elapsed = 94;
  run.compassLeft = Math.max(0, run.compassLeft - 1);
  run.compassUntil = now + 3.4;
  run.message = 'Locked gate ahead — the brass key is charted on your MAP.';
  run.messageUntil = now + 30;
  return run;
}

function deepState(seed, now) {
  const run = createRun(5, seed);
  // A wrong turn into a dead end and back, as any honest chart shows.
  const wrongTurn = [...run.deadEnds]
    .map((k) => k.split(',').map(Number))
    .filter(([x, y]) => !(x === run.exit[0] && y === run.exit[1]))
    .map(([x, y]) => ({ x, y, len: pathTo(run, x, y).length }))
    .filter((c) => c.len >= 14 && c.len <= 42)
    .sort((a, b) => b.len - a.len)[0];
  if (wrongTurn) {
    walkPath(run, pathTo(run, wrongTurn[0], wrongTurn[1]));
    walkPath(run, pathTo(run, run.start[0], run.start[1]));
  }
  // Earn the first key, spend it on the first gate, press toward the second.
  if (run.keys[0]) walkPath(run, pathTo(run, run.keys[0].x, run.keys[0].y));
  if (run.gates[0]) walkPath(run, pathTo(run, run.gates[0].x, run.gates[0].y, true));
  const secondGate = run.gates[1] || run.gates[0];
  if (secondGate && !secondGate.open) {
    walkPath(run, pathTo(run, secondGate.x, secondGate.y, true), 4);
    revealAround(run, secondGate.x, secondGate.y);
  }
  if (run.keys[1] && !run.keys[1].taken) revealAround(run, run.keys[1].x, run.keys[1].y);
  run.wardens.forEach((warden, i) => stageWarden(run, warden, 4 + i * 3));
  run.elapsed = 141;
  run.catches = 1;
  run.lightBoost = 16;
  revealAround(run, run.player.x, run.player.y);
  run.message = 'Twin locks: one gate open, one still barred. Wardens near…';
  run.messageUntil = now + 30;
  return run;
}

function winState(seed) {
  const run = createRun(3, seed);
  if (run.keys[0]) walkPath(run, pathTo(run, run.keys[0].x, run.keys[0].y));
  walkPath(run, pathTo(run, run.exit[0], run.exit[1], true));
  run.elapsed = 83;
  run.finished = true;
  run.grade = gradeRun(run.level, run.elapsed, run.steps, run.catches);
  return run;
}

export function applyShot(shell, name, seed) {
  const now = shell.now;
  if (name === 'menu') {
    shell.run = createRun(3, seed);
    shell.screen = 'menu';
    shell.menuLevel = 3;
    shell.progress = {
      unlocked: 4,
      best: {
        1: { time: 48, grade: 'A' },
        2: { time: 71, grade: 'A' },
        3: { time: 96, grade: 'B' },
      },
    };
  } else if (name === 'deep') {
    shell.run = deepState(seed, now);
    shell.screen = 'playing';
    shell.progress.unlocked = Math.max(shell.progress.unlocked, 5);
  } else if (name === 'win') {
    shell.run = winState(seed);
    shell.screen = 'win';
    shell.progress.unlocked = Math.max(shell.progress.unlocked, 4);
  } else {
    shell.run = coverState(seed, now);
    shell.screen = 'playing';
    shell.progress.unlocked = Math.max(shell.progress.unlocked, 3);
  }
  shell.frozen = true; // hold timers/wardens still for a clean shutter
  return shell.screen;
}
