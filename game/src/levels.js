// levels.js — the five charts of Lanternfall and how a run is graded.
// Each deeper chart is bigger for a reason: gates force detours for keys,
// wardens patrol the long corridors, and oil decides how much you can see.

export const LEVELS = [
  { n: 1, name: 'First Chart',    cols: 11, rows: 8,  loops: 3,  gates: 0, wardens: 0, oil: 2, compass: 3, par: 55 },
  { n: 2, name: 'The Brass Gate', cols: 13, rows: 9,  loops: 4,  gates: 1, wardens: 0, oil: 2, compass: 3, par: 80 },
  { n: 3, name: 'Warden’s Walk',  cols: 15, rows: 10, loops: 5,  gates: 1, wardens: 1, oil: 3, compass: 2, par: 110 },
  { n: 4, name: 'Twin Locks',     cols: 17, rows: 11, loops: 6,  gates: 2, wardens: 2, oil: 3, compass: 2, par: 145 },
  { n: 5, name: 'The Deep Atlas', cols: 19, rows: 12, loops: 8,  gates: 2, wardens: 3, oil: 4, compass: 2, par: 185 },
];

export function levelByNumber(n) {
  return LEVELS[Math.max(1, Math.min(LEVELS.length, n)) - 1];
}

// Grade a finished run against par: time is the score, steps break ties,
// and every warden catch already cost +10s on the clock.
export function gradeRun(level, seconds, steps, catches) {
  const score = seconds + Math.max(0, steps - level.par * 2) * 0.15 + catches * 4;
  if (score <= level.par * 0.75) return 'S';
  if (score <= level.par * 1.05) return 'A';
  if (score <= level.par * 1.45) return 'B';
  return 'C';
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

// Best times and unlocked charts survive between visits; storage may be
// unavailable (file://, private mode), so every touch is guarded.
const STORE_KEY = 'lanternfall-progress-v1';

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') return { unlocked: data.unlocked || 1, best: data.best || {} };
    }
  } catch (err) { /* storage unavailable: play without saving */ }
  return { unlocked: 1, best: {} };
}

export function saveProgress(progress) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); }
  catch (err) { /* storage unavailable: ignore */ }
}
