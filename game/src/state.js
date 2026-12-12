// state.js — one Lanternfall run: where the keys, gates, wardens and oil
// sit, how the cartographer moves, and what a wrong turn costs.
// Placement rule: a gate stands on the true route to the EXIT, and its key
// always lies in the region reachable before that gate — so the detour is
// forced, but the chart is always solvable.

import { generateMaze, findPath, distanceField, corridorCells, deadEndCells, keyOf, shuffleWith } from './maze.js';
import { levelByNumber, gradeRun } from './levels.js';

export const STEP_SECONDS = 0.115;   // one corridor cell of smooth travel
export const CATCH_PENALTY = 10;     // seconds added when a warden catches you

export function createRun(levelNumber, seed) {
  const level = levelByNumber(levelNumber);
  const maze = generateMaze(level.cols, level.rows, seed * 7919 + levelNumber * 104729, level.loops);
  const start = [1, 1];
  const exit = [maze.w - 2, maze.h - 2];
  const route = findPath(maze, start[0], start[1], exit[0], exit[1], null) || [];
  const taken = new Set([keyOf(...start), keyOf(...exit)]);
  const rng = maze.rng;

  // Gates on the true route, spread along it. A gate is the short way:
  // loops may let you walk around it, at the cost of time — or a key opens it.
  const gates = [];
  for (let g = 0; g < level.gates; g++) {
    const frac = (g + 1) / (level.gates + 1);
    let idx = Math.floor(route.length * frac);
    let cell = null;
    for (let probe = 0; probe < route.length; probe++) {
      const cand = route[(idx + probe) % route.length];
      if (cand && !taken.has(keyOf(...cand)) && (cand[0] % 2 === 1) !== (cand[1] % 2 === 1)) { cell = cand; break; }
    }
    if (!cell) continue;
    gates.push({ x: cell[0], y: cell[1], open: false, swing: 0 });
    taken.add(keyOf(cell[0], cell[1]));
  }
  // Every key lies in the region reachable without crossing any gate, in a
  // dead end where one exists — the detour is forced, the chart solvable.
  const keys = [];
  if (gates.length > 0) {
    const allGates = new Set(gates.map((g) => keyOf(g.x, g.y)));
    const dist = distanceField(maze, start[0], start[1], allGates);
    const ends = shuffleWith(rng, [...deadEndCells(maze)]
      .map((k) => k.split(',').map(Number))
      .filter(([x, y]) => dist[y * maze.w + x] > 6 && !taken.has(keyOf(x, y))));
    const far = shuffleWith(rng, corridorCells(maze)
      .filter(([x, y]) => dist[y * maze.w + x] > 8 && !taken.has(keyOf(x, y))));
    for (const minSpread of [8, 0]) {
      for (const spot of [...ends, ...far]) {
        if (keys.length >= gates.length) break;
        if (taken.has(keyOf(spot[0], spot[1]))) continue;
        if (keys.some((k) => Math.abs(k.x - spot[0]) + Math.abs(k.y - spot[1]) < minSpread)) continue;
        keys.push({ x: spot[0], y: spot[1], taken: false });
        taken.add(keyOf(spot[0], spot[1]));
      }
    }
  }

  // Oil flasks in side passages: light you have to detour for.
  const oil = [];
  const oilPool = shuffleWith(rng, corridorCells(maze)
    .filter(([x, y]) => !taken.has(keyOf(x, y)) && Math.abs(x - start[0]) + Math.abs(y - start[1]) > 7));
  for (const [x, y] of oilPool) {
    if (oil.length >= level.oil) break;
    if (oil.some((o) => Math.abs(o.x - x) + Math.abs(o.y - y) < 6)) continue;
    oil.push({ x, y, taken: false });
    taken.add(keyOf(x, y));
  }

  // Wardens patrol a straight-ish beat far from the start.
  const wardens = [];
  const distFromStart = distanceField(maze, start[0], start[1], null);
  const beats = shuffleWith(rng, corridorCells(maze)
    .filter(([x, y]) => distFromStart[y * maze.w + x] > 14 && !taken.has(keyOf(x, y))));
  for (const [x, y] of beats) {
    if (wardens.length >= level.wardens) break;
    if (wardens.some((wd) => Math.abs(wd.x - x) + Math.abs(wd.y - y) < 9)) continue;
    wardens.push({ x, y, px: x, py: y, tx: x, ty: y, t: 0, wait: rng() * 0.6, speed: 3.4 + rng() * 0.9, dir: [1, 0] });
    taken.add(keyOf(x, y));
  }

  const run = {
    level, seed, maze, start, exit, route, gates, keys, oil, wardens,
    deadEnds: deadEndCells(maze),
    player: { x: start[0], y: start[1], px: start[0], py: start[1], tx: start[0], ty: start[1], t: 1, face: [1, 0] },
    heldDir: null, queuedDir: null, autoPath: [],
    keysHeld: 0, steps: 0, catches: 0, elapsed: 0, started: false,
    compassLeft: level.compass, compassUntil: 0,
    lightRadius: 5.2, lightBoost: 0,
    explored: new Set(), trail: [], visitedCount: new Map(),
    particles: [], floaters: [], shake: 0, bumpFlash: 0,
    message: '', messageUntil: 0, finished: false, grade: null,
    events: [],
  };
  revealAround(run, start[0], start[1]);
  run.trail.push([...start]);
  run.visitedCount.set(keyOf(...start), 1);
  return run;
}

export function revealAround(run, cx, cy) {
  const r = Math.ceil(run.lightRadius) + 1;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= run.maze.w || y >= run.maze.h) continue;
      if (Math.hypot(x - cx, y - cy) <= run.lightRadius + 0.6) run.explored.add(keyOf(x, y));
    }
}

export function lockedGateCells(run) {
  return new Set(run.gates.filter((g) => !g.open).map((g) => keyOf(g.x, g.y)));
}

function gateAt(run, x, y) { return run.gates.find((g) => g.x === x && g.y === y); }

function say(run, text, now, seconds = 2.6) {
  run.message = text;
  run.messageUntil = now + seconds;
}

function burst(run, x, y, colour, count, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random() * 0.9) * speed;
    run.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.5, life: 0.7 + Math.random() * 0.6, age: 0, colour, size: 0.05 + Math.random() * 0.07 });
  }
}

function floater(run, x, y, text, colour) {
  run.floaters.push({ x, y, text, colour, age: 0, life: 1.5 });
}

// Try to step the cartographer one cell. Returns true when she sets off.
export function tryStep(run, dx, dy, now) {
  const p = run.player;
  if (p.t < 1 || run.finished) { run.queuedDir = [dx, dy]; return false; }
  const nx = p.x + dx, ny = p.y + dy;
  p.face = [dx, dy];
  if (run.maze.walls[ny * run.maze.w + nx]) {
    run.shake = Math.max(run.shake, 0.14);
    run.bumpFlash = 0.18;
    run.events.push('bump');
    return false;
  }
  const gate = gateAt(run, nx, ny);
  if (gate && !gate.open) {
    if (run.keysHeld > 0) {
      run.keysHeld--;
      gate.open = true;
      run.events.push('gate');
      say(run, 'The brass gate swings open. One key spent.', now);
      burst(run, nx, ny, '#ffd98a', 22, 1.4);
    } else {
      run.shake = Math.max(run.shake, 0.2);
      run.events.push('locked');
      say(run, 'Locked. A brass key lies somewhere on this chart…', now);
      return false;
    }
  }
  p.px = p.x; p.py = p.y; p.tx = nx; p.ty = ny; p.t = 0;
  run.started = true;
  return true;
}

function arriveAtCell(run, now) {
  const p = run.player;
  p.x = p.tx; p.y = p.ty;
  run.steps++;
  run.events.push('step');
  const k = keyOf(p.x, p.y);
  run.visitedCount.set(k, (run.visitedCount.get(k) || 0) + 1);
  run.trail.push([p.x, p.y]);
  if (run.trail.length > 400) run.trail.shift();
  revealAround(run, p.x, p.y);

  for (const key of run.keys) {
    if (!key.taken && key.x === p.x && key.y === p.y) {
      key.taken = true;
      run.keysHeld++;
      run.events.push('key');
      say(run, 'Brass key found! It will open one locked gate.', now);
      burst(run, p.x, p.y, '#ffd98a', 20);
      floater(run, p.x, p.y - 0.6, '+ KEY', '#ffd98a');
    }
  }
  for (const flask of run.oil) {
    if (!flask.taken && flask.x === p.x && flask.y === p.y) {
      flask.taken = true;
      run.lightBoost = 25;
      run.events.push('oil');
      say(run, 'Lamp oil! Your lantern burns wider for a while.', now);
      burst(run, p.x, p.y, '#ffb042', 24);
      floater(run, p.x, p.y - 0.6, '+ LIGHT', '#ffb042');
      revealAround(run, p.x, p.y);
    }
  }
  if (run.deadEnds.has(k) && !(p.x === run.exit[0] && p.y === run.exit[1])) {
    say(run, 'A dead end — inked on your map so you need not return.', now, 1.8);
  }
  if (p.x === run.exit[0] && p.y === run.exit[1]) {
    run.finished = true;
    run.grade = gradeRun(run.level, run.elapsed, run.steps, run.catches);
    run.events.push('win');
    burst(run, p.x, p.y, '#7df0c8', 46, 2.4);
    burst(run, p.x, p.y, '#ffd98a', 30, 1.8);
  }
}

function catchPlayer(run, now) {
  const p = run.player;
  run.catches++;
  run.elapsed += CATCH_PENALTY;
  run.events.push('caught');
  say(run, 'Caught by a warden! Back to the chart’s edge, +' + CATCH_PENALTY + 's.', now, 3.2);
  burst(run, p.x, p.y, '#ff7a6b', 26, 2);
  floater(run, p.x, p.y - 0.6, '+' + CATCH_PENALTY + 's', '#ff9a8a');
  p.x = run.start[0]; p.y = run.start[1];
  p.px = p.x; p.py = p.y; p.tx = p.x; p.ty = p.y; p.t = 1;
  run.autoPath = [];
  run.shake = 0.35;
  revealAround(run, p.x, p.y);
}

// Click-to-walk: path to a corridor cell, through gates only with a key.
export function planAutoWalk(run, tx, ty) {
  if (run.maze.walls[ty * run.maze.w + tx]) return false;
  const blocked = run.keysHeld > 0 ? null : lockedGateCells(run);
  const path = findPath(run.maze, run.player.x, run.player.y, tx, ty, blocked);
  if (!path || path.length === 0) return false;
  run.autoPath = path;
  return true;
}

export function useCompass(run, now) {
  if (run.compassLeft <= 0 || run.finished) {
    if (run.compassLeft <= 0) say(run, 'The compass needle is spent for this chart.', now);
    return false;
  }
  run.compassLeft--;
  run.compassUntil = now + 3.5;
  run.events.push('compass');
  say(run, 'The needle trembles toward the EXIT…', now, 2);
  return true;
}

// Advance the whole run by dt seconds. `now` is the shell clock in seconds.
export function updateRun(run, dt, now) {
  if (run.started && !run.finished) run.elapsed += dt;
  run.lightBoost = Math.max(0, run.lightBoost - dt);
  run.lightRadius = 5.2 + (run.lightBoost > 0 ? 2.6 : 0);
  run.shake = Math.max(0, run.shake - dt * 2.2);
  run.bumpFlash = Math.max(0, run.bumpFlash - dt);
  for (const gate of run.gates) gate.swing = Math.min(1, gate.swing + (gate.open ? dt * 2.4 : 0));

  const p = run.player;
  if (!run.finished) {
    if (p.t < 1) {
      p.t = Math.min(1, p.t + dt / STEP_SECONDS);
      if (p.t >= 1) arriveAtCell(run, now);
    }
    if (p.t >= 1 && !run.finished) {
      let moved = false;
      if (run.autoPath.length > 0) {
        const [nx, ny] = run.autoPath[0];
        if (Math.abs(nx - p.x) + Math.abs(ny - p.y) === 1 && tryStep(run, nx - p.x, ny - p.y, now)) {
          run.autoPath.shift();
          moved = true;
        } else run.autoPath = [];
      }
      if (!moved && run.queuedDir) {
        const [dx, dy] = run.queuedDir;
        run.queuedDir = null;
        moved = tryStep(run, dx, dy, now);
      }
      if (!moved && run.heldDir) tryStep(run, run.heldDir[0], run.heldDir[1], now);
    }
  }

  // Wardens wander their beat; touching one (same or crossing cell) costs.
  for (const wd of run.wardens) {
    if (wd.t < 1) {
      wd.t = Math.min(1, wd.t + dt * wd.speed);
      if (wd.t >= 1) { wd.x = wd.tx; wd.y = wd.ty; wd.px = wd.x; wd.py = wd.y; }
    } else if (!run.finished) {
      wd.wait -= dt;
      if (wd.wait <= 0) {
        const options = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) =>
          !run.maze.walls[(wd.y + dy) * run.maze.w + (wd.x + dx)] && !gateAt(run, wd.x + dx, wd.y + dy));
        if (options.length) {
          const forward = options.find(([dx, dy]) => dx === wd.dir[0] && dy === wd.dir[1]);
          const pick = forward && Math.random() < 0.72 ? forward : options[Math.floor(Math.random() * options.length)];
          wd.dir = pick;
          wd.px = wd.x; wd.py = wd.y;
          wd.tx = wd.x + pick[0]; wd.ty = wd.y + pick[1];
          wd.t = 0;
        }
        wd.wait = 0.12 + Math.random() * 0.35;
      }
    }
    const wpx = wd.px + (wd.tx - wd.px) * wd.t;
    const wpy = wd.py + (wd.ty - wd.py) * wd.t;
    const ppx = p.px + (p.tx - p.px) * p.t;
    const ppy = p.py + (p.ty - p.py) * p.t;
    if (!run.finished && run.started && Math.hypot(wpx - ppx, wpy - ppy) < 0.55) catchPlayer(run, now);
  }

  for (const particle of run.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 1.1 * dt;
  }
  run.particles = run.particles.filter((pt) => pt.age < pt.life);
  for (const f of run.floaters) { f.age += dt; f.y -= dt * 0.7; }
  run.floaters = run.floaters.filter((f) => f.age < f.life);
  // Exit light-dust, so the way out breathes even from across the chart.
  if (Math.random() < dt * 7) {
    run.particles.push({
      x: run.exit[0] + (Math.random() - 0.5) * 0.8, y: run.exit[1] + (Math.random() - 0.5) * 0.8,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.35 - Math.random() * 0.4,
      life: 1.1 + Math.random() * 0.7, age: 0, colour: '#7df0c8', size: 0.045 + Math.random() * 0.05,
    });
  }
}

export function exploredFraction(run) {
  let corridors = 0, seen = 0;
  for (let y = 0; y < run.maze.h; y++)
    for (let x = 0; x < run.maze.w; x++) {
      if (run.maze.walls[y * run.maze.w + x]) continue;
      corridors++;
      if (run.explored.has(keyOf(x, y))) seen++;
    }
  return corridors ? seen / corridors : 0;
}
