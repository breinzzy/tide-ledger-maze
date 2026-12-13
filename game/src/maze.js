// Seeded maze generation for TIDE LEDGER: a recursive-backtracker
// canal maze, then the furniture that makes route choice matter —
// crank gates (a wall that swings open/shut), locked sluice doors
// with brass keys placed before them, market crates in dead ends,
// and flood that creeps into dead ends as the tide clock runs down.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, wall: "n", opp: "s" },
  { dx: 1, dy: 0, wall: "e", opp: "w" },
  { dx: 0, dy: 1, wall: "s", opp: "n" },
  { dx: -1, dy: 0, wall: "w", opp: "e" },
];

// One cell: walls n/e/s/w true = embankment. Special edges carry a
// gate or door object instead of a plain opening.
// Pick the seed whose par route lands near the night's target length
// (about 1.9x the Manhattan distance): a maze that is neither a
// straight walk nor an endless snake, every night, every run.
export function generateMaze(night, seed) {
  const target = (night.w + night.h) * 1.9;
  let best = null, bestErr = 1e9;
  for (let i = 0; i < 40; i++) {
    const m = buildMaze(night, seed + i * 104729);
    const err = Math.abs(m.par - target) + (m.doors.length < night.doors ? 100 : 0) +
      (m.gates.length < night.gates ? 100 : 0);
    if (err < bestErr) { bestErr = err; best = m; }
    if (err < 4) break;
  }
  return best;
}

function buildMaze(night, seed) {
  const { w, h } = night;
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false, visited: false });
  const at = (x, y) => cells[y * w + x];

  // Recursive backtracker: a perfect maze, one route between cells.
  const stack = [at(0, h - 1)];
  stack[0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = DIRS.filter(d => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !at(nx, ny).visited;
    });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[Math.floor(rng() * opts.length)];
    const nxt = at(cur.x + d.dx, cur.y + d.dy);
    cur[d.wall] = false; nxt[d.opp] = false;
    nxt.visited = true; stack.push(nxt);
  }
  // Knock out a few extra walls: loops make route choice real and
  // give the crank gates something to shortcut.
  const loops = Math.floor(w * h / 7);
  for (let i = 0; i < loops; i++) {
    const c = cells[Math.floor(rng() * cells.length)];
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = c.x + d.dx, ny = c.y + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    c[d.wall] = false; at(nx, ny)[d.opp] = false;
  }

  const start = { x: 0, y: h - 1 };
  const exit = { x: w - 1, y: 0 };
  const dist = bfs(cells, w, h, start, e => !!e.open);
  const par = dist[exit.y * w + exit.x];

  // Dead ends (one opening), far from start: where crates hide and
  // where the flood arrives first.
  const deadEnds = cells.filter(c =>
    [c.n, c.e, c.s, c.w].filter(v => !v).length === 1 &&
    !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y) &&
    dist[c.y * w + c.x] > 4);
  shuffle(deadEnds, rng);

  const crates = deadEnds.slice(0, night.crates).map(c => ({ x: c.x, y: c.y, taken: false }));
  const crateSet = new Set(crates.map(c => c.y * w + c.x));

  // Crank gates: pick walled edges whose opening would shortcut the
  // par route; each starts shut and swings when its plate is stepped
  // on. The plate sits a few cells before the gate on the start side.
  const gates = [];
  const walled = [];
  for (const c of cells) for (const d of [DIRS[1], DIRS[2]]) {
    const nx = c.x + d.dx, ny = c.y + d.dy;
    if (nx >= w || ny >= h || !c[d.wall]) continue;
    const gain = Math.abs(dist[c.y * w + c.x] - dist[ny * w + nx]);
    if (gain >= 6) walled.push({ a: c, b: at(nx, ny), dir: d, gain });
  }
  shuffle(walled, rng);
  walled.sort((p, q) => q.gain - p.gain);
  for (const cand of walled) {
    if (gates.length >= night.gates) break;
    if (gates.some(g => Math.abs(g.ax - cand.a.x) + Math.abs(g.ay - cand.a.y) < 4)) continue;
    const near = dist[cand.a.y * w + cand.a.x] < dist[cand.b.y * w + cand.b.x] ? cand.a : cand.b;
    gates.push({
      ax: cand.a.x, ay: cand.a.y, bx: cand.b.x, by: cand.b.y,
      wall: cand.dir.wall, open: false,
      plateX: near.x, plateY: near.y,
    });
  }

  // Sluice doors: lock an opening on the par route; its brass key
  // waits in a dead end on the start side, so the detour is forced
  // but always solvable.
  const doors = [];
  const keys = [];
  if (night.doors > 0) {
    const path = shortestPath(cells, w, h, start, exit);
    const spots = path.slice(Math.floor(path.length * 0.35), Math.floor(path.length * 0.8));
    shuffle(spots, rng);
    for (const spot of spots) {
      if (doors.length >= night.doors) break;
      const next = path[path.indexOf(spot) + 1];
      if (!next) continue;
      if (doors.some(d => Math.abs(d.ax - spot.x) + Math.abs(d.ay - spot.y) < 5)) continue;
      const dir = DIRS.find(d => spot.x + d.dx === next.x && spot.y + d.dy === next.y);
      doors.push({ ax: spot.x, ay: spot.y, bx: next.x, by: next.y, wall: dir.wall, locked: true });
      const keyCell = deadEnds.find(c => !crateSet.has(c.y * w + c.x) &&
        dist[c.y * w + c.x] < dist[spot.y * w + spot.x] &&
        !keys.some(k => k.x === c.x && k.y === c.y));
      if (keyCell) keys.push({ x: keyCell.x, y: keyCell.y, taken: false });
      else doors.pop();
    }
  }

  return { w, h, cells, start, exit, par, crates, gates, doors, keys, deadEnds };
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Breadth-first distances over open edges; `passable(edge)` lets the
// caller treat shut gates / locked doors as walls or not.
export function bfs(cells, w, h, from, passable) {
  const dist = new Array(w * h).fill(-1);
  const q = [from]; dist[from.y * w + from.x] = 0;
  while (q.length) {
    const cur = q.shift();
    const cell = cells[cur.y * w + cur.x];
    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (dist[ny * w + nx] >= 0) continue;
      if (!passable({ ax: cur.x, ay: cur.y, bx: nx, by: ny, open: !cell[d.wall] })) continue;
      dist[ny * w + nx] = dist[cur.y * w + cur.x] + 1;
      q.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function shortestPath(cells, w, h, from, to) {
  const prev = new Array(w * h).fill(-1);
  const q = [from]; prev[from.y * w + from.x] = from.y * w + from.x;
  while (q.length) {
    const cur = q.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    const cell = cells[cur.y * w + cur.x];
    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || cell[d.wall]) continue;
      if (prev[ny * w + nx] >= 0) continue;
      prev[ny * w + nx] = cur.y * w + cur.x;
      q.push({ x: nx, y: ny });
    }
  }
  const path = [];
  let i = to.y * w + to.x;
  while (i !== from.y * w + from.x && i >= 0) {
    path.push({ x: i % w, y: Math.floor(i / w) });
    i = prev[i];
  }
  path.push({ ...from });
  return path.reverse();
}

// Is the edge between two neighbouring cells walkable right now?
export function edgeState(maze, ax, ay, bx, by) {
  const gate = maze.gates.find(g =>
    (g.ax === ax && g.ay === ay && g.bx === bx && g.by === by) ||
    (g.ax === bx && g.ay === by && g.bx === ax && g.by === ay));
  if (gate) return gate.open ? "open" : "gate-shut";
  const door = maze.doors.find(d =>
    (d.ax === ax && d.ay === ay && d.bx === bx && d.by === by) ||
    (d.ax === bx && d.ay === by && d.bx === ax && d.by === ay));
  if (door) return door.locked ? "door-locked" : "open";
  const cell = maze.cells[ay * maze.w + ax];
  const dir = DIRS.find(d => ax + d.dx === bx && ay + d.dy === by);
  return cell[dir.wall] ? "wall" : "open";
}
