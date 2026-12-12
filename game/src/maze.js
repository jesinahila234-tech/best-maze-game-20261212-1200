// maze.js — seeded maze generation and grid search for Lanternfall.
// A maze is a wall grid: 1 = stone, 0 = corridor. Corridors live on odd
// coordinates, so a cols×rows cell maze becomes a (2*cols+1)×(2*rows+1) grid.

export function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function nextRandom() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function shuffleWith(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Recursive-backtracker carve, then knock out a few extra walls so the maze
// has loops: a wrong turn can be recovered from, at the cost of time.
export function generateMaze(cols, rows, seed, loopCount) {
  const rng = makeRng(seed);
  const w = cols * 2 + 1;
  const h = rows * 2 + 1;
  const walls = new Uint8Array(w * h).fill(1);
  const at = (x, y) => y * w + x;
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  visited[0] = 1;
  walls[at(1, 1)] = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs.filter(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    walls[at(cx * 2 + 1 + dx, cy * 2 + 1 + dy)] = 0;
    walls[at((cx + dx) * 2 + 1, (cy + dy) * 2 + 1)] = 0;
    visited[(cy + dy) * cols + (cx + dx)] = 1;
    stack.push([cx + dx, cy + dy]);
  }
  // Braid in loops: remove interior walls that join two corridors.
  let knocked = 0, guard = 0;
  while (knocked < loopCount && guard++ < loopCount * 60 + 60) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (!walls[at(x, y)]) continue;
    const horiz = !walls[at(x - 1, y)] && !walls[at(x + 1, y)] && walls[at(x, y - 1)] && walls[at(x, y + 1)];
    const vert = !walls[at(x, y - 1)] && !walls[at(x, y + 1)] && walls[at(x - 1, y)] && walls[at(x + 1, y)];
    if (horiz || vert) { walls[at(x, y)] = 0; knocked++; }
  }
  return { cols, rows, w, h, walls, rng };
}

export const keyOf = (x, y) => x + ',' + y;

// Breadth-first shortest path over corridors. `blocked` is a Set of "x,y"
// cells treated as walls (locked gates the runner cannot yet open).
export function findPath(maze, sx, sy, tx, ty, blocked) {
  const { w, h, walls } = maze;
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(w * h).fill(-2);
  prev[sy * w + sx] = -1;
  const queue = [sx, sy];
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head], y = queue[head + 1];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const idx = ny * w + nx;
      if (prev[idx] !== -2 || walls[idx]) continue;
      if (blocked && blocked.has(keyOf(nx, ny))) continue;
      prev[idx] = y * w + x;
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = idx;
        while (cur !== -1) { path.push([cur % w, Math.floor(cur / w)]); cur = prev[cur]; }
        path.reverse();
        return path.slice(1);
      }
      queue.push(nx, ny);
    }
  }
  return null;
}

// Distance (in corridor steps) from a cell to every reachable corridor.
export function distanceField(maze, sx, sy, blocked) {
  const { w, h, walls } = maze;
  const dist = new Int32Array(w * h).fill(-1);
  dist[sy * w + sx] = 0;
  const queue = [sx, sy];
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head], y = queue[head + 1];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const idx = ny * w + nx;
      if (dist[idx] !== -1 || walls[idx]) continue;
      if (blocked && blocked.has(keyOf(nx, ny))) continue;
      dist[idx] = dist[y * w + x] + 1;
      queue.push(nx, ny);
    }
  }
  return dist;
}

export function corridorCells(maze) {
  const cells = [];
  for (let y = 1; y < maze.h - 1; y++)
    for (let x = 1; x < maze.w - 1; x++)
      if (!maze.walls[y * maze.w + x]) cells.push([x, y]);
  return cells;
}

// Corridor cells with exactly one open neighbour: the dead ends. The game
// marks the ones you have already wasted steps on, so backtracking is legible.
export function deadEndCells(maze) {
  const { w, h, walls } = maze;
  const ends = new Set();
  for (const [x, y] of corridorCells(maze)) {
    let open = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (!walls[(y + dy) * w + (x + dx)]) open++;
    if (open === 1) ends.add(keyOf(x, y));
  }
  return ends;
}
