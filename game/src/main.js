// main.js — Lanternfall's shell: screens (menu / playing / paused / win),
// the frame loop, sound cues from run events, and saved progress.
// URL knobs: ?seed=N makes a chart reproducible; ?shot=cover|menu|deep|win
// opens a deterministic mid-run state for screenshots.

import { createRun, updateRun, tryStep, planAutoWalk, useCompass } from './state.js';
import { drawGame, VIEW } from './render.js';
import { bindInput } from './input.js';
import { LanternAudio } from './audio.js';
import { applyShot } from './shots.js';
import { loadProgress, saveProgress, LEVELS } from './levels.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || 20261212;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = Math.floor(VIEW.w * scale) + 'px';
  canvas.style.height = Math.floor(VIEW.h * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const audio = new LanternAudio();
const shell = {
  screen: 'menu',
  run: createRun(1, baseSeed),
  menuLevel: 1,
  progress: loadProgress(),
  muted: false,
  time: 0,
  now: 0,
  frozen: false,
};
shell.menuLevel = Math.min(shell.progress.unlocked, LEVELS.length);
shell.run = createRun(shell.menuLevel, baseSeed);

function startLevel(levelNumber) {
  shell.run = createRun(levelNumber, baseSeed + Math.floor(Math.random() * 0));
  shell.screen = 'playing';
  shell.frozen = false;
  audio.click();
}

function recordWin() {
  const run = shell.run;
  const prev = shell.progress.best[run.level.n];
  if (!prev || run.elapsed < prev.time) {
    shell.progress.best[run.level.n] = { time: Math.round(run.elapsed), grade: run.grade };
  }
  shell.progress.unlocked = Math.max(shell.progress.unlocked, Math.min(LEVELS.length, run.level.n + 1));
  saveProgress(shell.progress);
}

const EVENT_SOUNDS = {
  step: () => audio.footstep(),
  bump: () => audio.bump(),
  locked: () => audio.lockedRattle(),
  key: () => audio.keyPickup(),
  oil: () => audio.oilPickup(),
  gate: () => audio.gateOpen(),
  compass: () => audio.compassPing(),
  caught: () => audio.caught(),
  win: () => audio.win(),
};

const actions = {
  anyInput() { audio.ensureStarted(); },
  compass() {
    if (shell.screen === 'playing') useCompass(shell.run, shell.now);
  },
  restart() {
    if (shell.screen === 'playing' || shell.screen === 'paused' || shell.screen === 'win') {
      startLevel(shell.run.level.n);
    }
  },
  mute() { shell.muted = audio.toggleMute(); },
  pauseToggle() {
    if (shell.screen === 'playing') shell.screen = 'paused';
    else if (shell.screen === 'paused') shell.screen = 'playing';
  },
  escape() {
    if (shell.screen === 'playing') shell.screen = 'paused';
    else if (shell.screen === 'paused') shell.screen = 'playing';
    else if (shell.screen === 'win') { shell.screen = 'menu'; shell.menuLevel = shell.run.level.n; }
  },
  confirm() {
    if (shell.screen === 'menu') startLevel(shell.menuLevel);
    else if (shell.screen === 'win') {
      if (shell.run.level.n < LEVELS.length) startLevel(shell.run.level.n + 1);
      else { shell.screen = 'menu'; shell.menuLevel = shell.run.level.n; }
    } else if (shell.screen === 'paused') shell.screen = 'playing';
  },
  pickLevel(n) {
    if (shell.screen === 'menu' && n <= shell.progress.unlocked) {
      shell.menuLevel = n;
      shell.run = createRun(n, baseSeed);
      audio.click();
    }
  },
  clickCell(x, y) {
    const run = shell.run;
    const dx = x - run.player.x, dy = y - run.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      run.autoPath = [];
      tryStep(run, dx, dy, shell.now);
    } else if (!planAutoWalk(run, x, y)) {
      run.message = 'No charted way there — a locked gate may bar the route.';
      run.messageUntil = shell.now + 2.2;
      audio.lockedRattle();
    }
  },
  button(id) {
    if (id === 'compass') actions.compass();
    else if (id === 'restart') actions.restart();
    else if (id === 'pause') actions.pauseToggle();
    else if (id === 'mute') actions.mute();
    else if (id === 'begin') startLevel(shell.menuLevel);
    else if (id === 'next') startLevel(Math.min(LEVELS.length, shell.run.level.n + 1));
    else if (id === 'menu') { shell.screen = 'menu'; shell.menuLevel = shell.run.level.n; }
    else if (id.startsWith('level:')) actions.pickLevel(Number(id.slice(6)));
  },
};
bindInput(canvas, shell, actions);

const shot = params.get('shot');
if (shot) applyShot(shell, shot, baseSeed);

let lastStamp = performance.now();
let winRecorded = shell.screen === 'win';
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  shell.time += dt;
  shell.now += dt;
  if (shell.screen === 'playing' && !shell.frozen) {
    updateRun(shell.run, dt, shell.now);
    for (const event of shell.run.events.splice(0)) {
      if (EVENT_SOUNDS[event]) EVENT_SOUNDS[event]();
    }
    if (shell.run.finished && !winRecorded) {
      winRecorded = true;
      recordWin();
      setTimeout(() => { if (shell.run.finished) shell.screen = 'win'; }, 650);
    }
  }
  if (!shell.run.finished) winRecorded = false;
  drawGame(ctx, shell.run, shell);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small debug handle so automated checks can verify movement and timing.
window.__lanternfall = {
  shell,
  startLevel,
  snapshot() {
    const run = shell.run;
    return {
      screen: shell.screen,
      level: run.level.n,
      player: [run.player.x, run.player.y],
      steps: run.steps,
      elapsed: run.elapsed,
      keysHeld: run.keysHeld,
      finished: run.finished,
    };
  },
};
