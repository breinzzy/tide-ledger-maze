// TIDE LEDGER — game loop and campaign state.
// Sari, sluice keeper of a sinking market town, has 9 nights to
// carry Mbok Rini's crates through the canal maze to Pak Darma's
// ferry before the tide clock runs out. Wrong turns flood, crank
// plates swing walls, brass keys open sluice doors, chalk marks
// hold back the water, and between nights she picks 1 refit of 3.

import { NIGHTS, REFITS, SET_BONUS, RADIO, GRADES, WALK_CELLS_PER_SEC,
  DEAD_END_TIDE_COST, BELL_TIDE_COST, CRATE_SCORE, KEY_SCORE,
  SECOND_LEFT_SCORE, STEP_OVER_PAR_COST } from "./config.js";
import { generateMaze, edgeState, shortestPath, DIRS, makeRng } from "./maze.js";
import { createWorld } from "./world3d.js";
import { updateHud, setNightHead, setRadio, renderKit, toast, showCard, hideCard, fmtClock } from "./hud.js";
import { ensureAudio, sfx } from "./audio.js";

const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");
const BASE_SEED = Number(params.get("seed") || 20261212);

const world = createWorld(document.getElementById("game"));

const S = {
  mode: "title", nightIndex: 0, maze: null, seed: BASE_SEED,
  px: 0, py: 0, cx: 0, cy: 0, tx: 0, ty: 0, moving: false, facing: Math.PI,
  steps: 0, deadEnds: 0, cratesGot: 0, keysHeld: 0, chalkLeft: 6,
  tideLeft: 150, tideTotal: 150, score: 0, nightScore: 0,
  walked: new Set(), flooded: new Set(), chalk: new Set(), trail: [],
  seenCount: 0, kit: [], bearingUntil: 0, time: 0, radioIdx: 0,
  ropeUsed: false, lamp: false, results: [], offers: [],
};
const has = id => S.kit.some(r => r.id === id);
const setCount = set => S.kit.filter(r => r.set === set).length;

function startNight(index, keepScore = true) {
  const night = NIGHTS[index];
  S.nightIndex = index;
  S.seed = BASE_SEED + index * 7919;
  S.maze = generateMaze(night, S.seed);
  const m = S.maze;
  S.cx = S.tx = S.px = m.start.x;
  S.cy = S.ty = S.py = m.start.y;
  S.moving = false; S.facing = 0;
  S.steps = 0; S.deadEnds = 0; S.cratesGot = 0;
  S.keysHeld = has("keyring") ? 1 : 0;
  S.chalkLeft = 6 + (has("chalk") ? 6 : 0);
  S.walked = new Set(); S.flooded = new Set(); S.chalk = new Set();
  S.trail = [{ x: S.cx, y: S.cy }]; S.ropeUsed = false;
  S.lamp = has("lamp");
  // Tide clock from the balance table in config.js.
  const parSeconds = m.par / WALK_CELLS_PER_SEC;
  S.tideTotal = Math.round(parSeconds * night.slack + night.crates * 18 +
    (setCount("WATER") >= 2 ? 12 : 0));
  S.tideLeft = S.tideTotal;
  if (!keepScore) { S.score = 0; S.results = []; }
  S.nightScore = 0;
  for (const c of m.cells) c.seen = false;
  if (has("ledger")) {  // Dry Ledger: old routes remembered
    const rng = makeRng(S.seed ^ 0x5eed);
    for (const c of m.cells) if (rng() < 0.25) c.seen = true;
  }
  markSeen(S.cx, S.cy);
  world.setMaze(m, S.seed);
  setNightHead(S, night);
  const [who, text] = RADIO[index % RADIO.length];
  setRadio(who, text);
  renderKit(S, REFITS, SET_BONUS);
  S.mode = "play";
  hideCard();
  refreshSeen(); updateHud(S);
}

function markSeen(x, y) {
  const m = S.maze;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) + Math.abs(dy) > 2) continue;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
    m.cells[ny * m.w + nx].seen = true;
  }
}
function refreshSeen() {
  S.seenCount = S.maze.cells.filter(c => c.seen).length;
}

function tryMove(dx, dy) {
  if (S.mode !== "play" || S.moving) return;
  const nx = S.cx + dx, ny = S.cy + dy, m = S.maze;
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) { sfx.bump(); return; }
  const edge = edgeState(m, S.cx, S.cy, nx, ny);
  if (edge === "wall" || edge === "gate-shut") {
    sfx.bump();
    toast(edge === "gate-shut" ? "Crank gate shut — find its brass plate" : "Embankment wall — no way through");
    return;
  }
  if (edge === "door-locked") {
    if (S.keysHeld > 0) {
      S.keysHeld--;
      m.doors.find(d => (d.ax === S.cx && d.ay === S.cy && d.bx === nx && d.by === ny) ||
        (d.ax === nx && d.ay === ny && d.bx === S.cx && d.by === S.cy)).locked = false;
      sfx.unlock(); toast("Brass key turns — sluice door open");
      addScore(KEY_SCORE);
    } else {
      sfx.bump(); toast("Locked sluice door — a brass key waits in a dead end");
      return;
    }
  }
  S.tx = nx; S.ty = ny; S.moving = true;
  S.facing = Math.atan2(dx, dy);
  sfx.step();
}

function addScore(n) { S.score += n; S.nightScore += n; }

function onArrive() {
  const m = S.maze, idx = S.cy * m.w + S.cx;
  S.steps++;
  S.walked.add(idx);
  S.trail.push({ x: S.cx, y: S.cy });
  markSeen(S.cx, S.cy); refreshSeen();
  if (setCount("LEDGER") >= 2) addScore(2);

  for (const c of m.crates) if (!c.taken && c.x === S.cx && c.y === S.cy) {
    c.taken = true; S.cratesGot++; addScore(CRATE_SCORE); sfx.crate();
    toast(`Crate rescued ${S.cratesGot}/${m.crates.length} — Mbok Rini's dry season, saved (+${CRATE_SCORE})`);
  }
  for (const k of m.keys) if (!k.taken && k.x === S.cx && k.y === S.cy) {
    k.taken = true; S.keysHeld++; sfx.key();
    toast("Brass sluice key — it opens one locked door");
  }
  for (const g of m.gates) if (g.plateX === S.cx && g.plateY === S.cy) {
    g.open = !g.open; sfx.crank();
    toast(g.open ? "Crank plate! A sluice gate swings OPEN somewhere" : "Crank plate! The gate swings SHUT");
  }
  // A wrong turn costs something: an unflooded dead end floods
  // under your boots and the tide clock jumps.
  const cell = m.cells[idx];
  const openings = [cell.n, cell.e, cell.s, cell.w].filter(v => !v).length;
  const isDeadEnd = openings === 1 && !(S.cx === m.start.x && S.cy === m.start.y) &&
    !(S.cx === m.exit.x && S.cy === m.exit.y);
  if (isDeadEnd && !S.flooded.has(idx) && !S.chalk.has(idx)) {
    S.flooded.add(idx); S.deadEnds++;
    const cost = has("oilskin") ? 3 : DEAD_END_TIDE_COST;
    S.tideLeft -= cost; sfx.flood();
    toast(`DEAD END FLOODED — tide +${cost}s. Chalk it, or remember it.`);
  }
  if (S.cx === m.exit.x && S.cy === m.exit.y) { nightClear(); return; }
  updateHud(S);
}

function nightClear() {
  S.mode = "clear"; sfx.ferry();
  const timeBonus = Math.max(0, Math.floor(S.tideLeft)) * SECOND_LEFT_SCORE;
  const overPar = Math.max(0, S.steps - S.maze.par) * STEP_OVER_PAR_COST;
  addScore(timeBonus - overPar);
  const night = NIGHTS[S.nightIndex];
  S.results.push({ night: S.nightIndex + 1, name: night.name, steps: S.steps,
    par: S.maze.par, crates: S.cratesGot, deadEnds: S.deadEnds,
    timeLeft: Math.max(0, Math.floor(S.tideLeft)), score: S.nightScore });
  updateHud(S);
  if (S.nightIndex >= NIGHTS.length - 1) { debrief(); return; }
  // Pick 1 of 3 refits, rarity-weighted, never a duplicate.
  const rng = makeRng(S.seed ^ (S.score + 13));
  const pool = REFITS.filter(r => !has(r.id));
  const weighted = [];
  for (const r of pool) {
    const wgt = r.rare === "COMMON" ? 5 : r.rare === "RARE" ? 3 : 1;
    for (let i = 0; i < wgt; i++) weighted.push(r);
  }
  S.offers = [];
  while (S.offers.length < 3 && weighted.length) {
    const pick = weighted[Math.floor(rng() * weighted.length)];
    if (!S.offers.includes(pick)) S.offers.push(pick);
  }
  showCard(`
    <h1>NIGHT ${S.nightIndex + 1} CLEAR</h1>
    <div class="spec">${night.name} — Sari reaches the ferry with ${fmtClock(S.tideLeft)} of tide to spare</div>
    <p>Steps <b>${S.steps}</b> (par ${S.maze.par}) · Crates <b>${S.cratesGot}/${S.maze.crates.length}</b> ·
       Dead ends flooded <b>${S.deadEnds}</b> · Time bonus <b>+${timeBonus}</b>${overPar ? ` · Over par <b>−${overPar}</b>` : ""}</p>
    <p><b>Pick 1 refit for the nights ahead</b> — sets of 2 grant a bonus:</p>
    <div class="choices">${S.offers.map((r, i) => `
      <div class="choice" data-refit="${i}"><b>${r.name}</b>${r.rare} · ${r.set} SET<br>${r.text}<br><span class="key">${i + 1}</span></div>`).join("")}
    </div>`);
  document.querySelectorAll("[data-refit]").forEach(el =>
    el.addEventListener("click", () => pickRefit(Number(el.dataset.refit))));
}

function pickRefit(i) {
  if (S.mode !== "clear" || !S.offers[i]) return;
  S.kit.push(S.offers[i]); sfx.win();
  startNight(S.nightIndex + 1);
  toast(`${S.offers[i].name} fitted — Night ${S.nightIndex + 1} of 9`);
}

function drowned() {
  S.mode = "drowned"; sfx.lose();
  showCard(`
    <h1>THE TIDE TOOK THE PIER</h1>
    <div class="spec">Night ${S.nightIndex + 1} — ${NIGHTS[S.nightIndex].name}</div>
    <p>Pak Darma casts off into the dark. Sari climbs onto a stall roof,
       opens the ledger, and studies the map she filled: <b>${Math.round(100 * S.seenCount / (S.maze.w * S.maze.h))}% explored</b>,
       ${S.steps} steps, ${S.deadEnds} dead ends flooded.</p>
    <p>The chalk marks will still be there tomorrow. The crates might not.</p>
    <p><span class="key">R</span> or <span class="key">Enter</span> — walk the night again</p>`);
}

function debrief() {
  S.mode = "debrief"; sfx.win();
  const grade = GRADES.find(([min]) => S.score >= min)[1];
  const maxScore = Math.max(...S.results.map(r => r.score));
  const rows = S.results.map(r =>
    `<div class="row"><span>Night ${r.night} — ${r.name}</span><b>${r.steps} steps (par ${r.par}) · ${r.crates} crates · ${r.timeLeft}s left · ${r.score}</b></div>
     <div class="bar" style="margin:2px 0 6px"><i style="width:${Math.round(100 * r.score / maxScore)}%"></i></div>`).join("");
  const crates = S.results.reduce((a, r) => a + r.crates, 0);
  showCard(`
    <h1>THE LAST FERRY SAILS</h1>
    <div class="spec">9 nights · ${crates} of 27 crates aboard · final score ${S.score.toLocaleString("en-US")} · ledger seed ${BASE_SEED}</div>
    ${rows}
    <p style="font-size:24px;color:#ffd98a"><b>${grade}</b></p>
    <p>Pak Darma rings the bell a third time — for Sari, this time.
       The ledger closes on a town the tide keeps, and a keeper it could not.</p>
    <p><span class="key">Enter</span> — a new ledger, night 1</p>`);
}

function titleCard() {
  S.mode = "title";
  showCard(`
    <h1>TIDE LEDGER</h1>
    <div class="spec">9 NIGHTS · 27 CRATES · 12 CRANK GATES · 18 REFITS · 1 LAST FERRY</div>
    <p>Sari keeps the sluices of a market town the tide is taking, one pier a night.
       Cross the canal maze, rescue <b>Mbok Rini's crates</b> from the dead ends,
       and reach <b>Pak Darma's ferry bell</b> before the tide clock runs out.</p>
    <p><b>Wrong turns flood</b> (+6s of tide). <b>Crank plates</b> swing walls.
       <b>Brass keys</b> open sluice doors. <b>Chalk</b> holds back water.
       The <b>ledger map fills as you walk</b> — it is the only light left.</p>
    <p><span class="key">WASD</span> walk · <span class="key">C</span> chalk ·
       <span class="key">B</span> hand-bell bearing (−8s) · <span class="key">Enter</span> begin Night 1</p>`);
}

// ---- input -------------------------------------------------------
const held = new Set();
const KEYDIR = { ArrowUp: [0,-1], KeyW: [0,-1], ArrowDown: [0,1], KeyS: [0,1],
  ArrowLeft: [-1,0], KeyA: [-1,0], ArrowRight: [1,0], KeyD: [1,0] };
addEventListener("keydown", e => {
  ensureAudio();
  if (KEYDIR[e.code]) { held.add(e.code); e.preventDefault(); }
  if (S.mode === "title" && (e.code === "Enter" || e.code === "Space")) startNight(0, false);
  else if (S.mode === "clear" && ["Digit1","Digit2","Digit3"].includes(e.code))
    pickRefit(Number(e.code.slice(-1)) - 1);
  else if (S.mode === "drowned" && (e.code === "KeyR" || e.code === "Enter")) startNight(S.nightIndex);
  else if (S.mode === "debrief" && e.code === "Enter") { S.kit = []; startNight(0, false); }
  else if (S.mode === "play") {
    if (e.code === "KeyR") startNight(S.nightIndex);
    if (e.code === "KeyC") chalkHere();
    if (e.code === "KeyB") ringBell();
    if (e.code === "KeyT") ropeBack();
  }
});
addEventListener("keyup", e => held.delete(e.code));
document.getElementById("game").addEventListener("pointerdown", e => {
  ensureAudio();
  if (S.mode !== "play") return;
  const cell = world.cellFromScreen(e.clientX, e.clientY);
  if (!cell) return;
  const dx = cell.x - S.cx, dy = cell.y - S.cy;
  if (Math.abs(dx) + Math.abs(dy) === 1) tryMove(dx, dy);
});
document.getElementById("overlay").addEventListener("pointerdown", () => {
  ensureAudio();
  if (S.mode === "title") startNight(0, false);
});

function chalkHere() {
  const idx = S.cy * S.maze.w + S.cx;
  if (S.chalk.has(idx)) { toast("Already chalked — this cell will not flood"); return; }
  if (S.chalkLeft <= 0) { toast("Chalk pouch empty"); return; }
  S.chalkLeft--; S.chalk.add(idx); sfx.chalk();
  toast(`Chalk mark set (${S.chalkLeft} left) — the tide cannot eat chalk`);
  updateHud(S);
}
function ringBell() {
  const cost = has("bell") ? 3 : BELL_TIDE_COST;
  S.tideLeft -= cost; S.bearingUntil = S.time + 4; sfx.bell();
  toast(`Hand-bell rung (−${cost}s) — gold needle points to the ferry`);
  updateHud(S);
}
function ropeBack() {
  if (!has("rope") || S.ropeUsed || !S.chalk.size) {
    toast(has("rope") ? "Rope needs a chalk mark, once a night" : "No ferryman's rope in the kit");
    return;
  }
  const last = [...S.chalk].pop();
  S.cx = S.tx = S.px = last % S.maze.w;
  S.cy = S.ty = S.py = Math.floor(last / S.maze.w);
  S.moving = false; S.ropeUsed = true; sfx.crank();
  toast("Roped back to your chalk mark");
  markSeen(S.cx, S.cy); refreshSeen(); updateHud(S);
}

// ---- simulation --------------------------------------------------
function update(dt) {
  S.time += dt;
  if (S.mode === "play") {
    S.tideLeft -= dt;
    // Flood creep: dead ends fill in order as the tide rises.
    const night = NIGHTS[S.nightIndex];
    const frac = 1 - S.tideLeft / S.tideTotal;
    const creep = Math.floor(frac * night.flood * S.maze.deadEnds.length);
    S.maze.deadEnds.slice(0, creep).forEach(c => {
      const idx = c.y * S.maze.w + c.x;
      if (!S.chalk.has(idx)) S.flooded.add(idx);
    });
    if (S.tideLeft <= 0) { S.tideLeft = 0; updateHud(S); drowned(); }
    if (!S.moving && held.size) {
      const code = [...held].pop();
      tryMove(...KEYDIR[code]);
    }
    if (S.moving) {
      const floodedHere = S.flooded.has(S.cy * S.maze.w + S.cx);
      const speed = WALK_CELLS_PER_SEC * (floodedHere && !has("boots") ? 0.62 : 1) *
        (has("boots") ? 1.18 : 1);
      const dx = S.tx - S.px, dy = S.ty - S.py;
      const dist = Math.hypot(dx, dy), step = speed * dt;
      if (step >= dist) {
        S.px = S.tx; S.py = S.ty; S.cx = S.tx; S.cy = S.ty; S.moving = false;
        onArrive();
      } else { S.px += dx / dist * step; S.py += dy / dist * step; }
    }
    updateHud(S);
  }
  const bearing = (has("compass") || S.time < S.bearingUntil) && S.maze
    ? Math.atan2(S.maze.exit.x - S.px, S.maze.exit.y - S.py) : null;
  world.sync({ px: S.px, py: S.py, facing: S.facing, moving: S.moving,
    tideFrac: S.tideTotal ? 1 - S.tideLeft / S.tideTotal : 0,
    flooded: S.flooded, chalk: S.chalk, bearingAngle: bearing }, dt);
  world.render();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  requestAnimationFrame(frame);
}

// Deterministic hooks for scripted play-testing (develop-web-game).
window.render_game_to_text = () => JSON.stringify({
  mode: S.mode, night: S.nightIndex + 1, cell: [S.cx, S.cy],
  steps: S.steps, par: S.maze?.par, tideLeft: Math.round(S.tideLeft),
  crates: S.cratesGot, keys: S.keysHeld, deadEnds: S.deadEnds,
  exploredPct: S.maze ? Math.round(100 * S.seenCount / (S.maze.w * S.maze.h)) : 0,
  score: S.score, kit: S.kit.map(r => r.id),
  note: "grid x east, y south; exit is the ferry bell cell",
});
window.advanceTime = ms => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) update(1 / 60);
};

// ---- staged screenshots: real renders of real states -------------
function stageShot(kind) {
  // A believable late run: night 7, most of the par route walked,
  // crates in hand, dead ends flooded, chalk down, tide closing in.
  S.kit = [REFITS[3], REFITS[2]]; // compass + chalk (LEDGER set bonus)
  startNight(7, false);
  S.results = NIGHTS.slice(0, 7).map((n, i) => ({ night: i + 1, name: n.name, steps: 40 + i * 3, par: 38 + i * 3, crates: 3, deadEnds: 2, timeLeft: 40, score: 700 + i * 60 }));
  S.score = 6120; S.nightScore = 640;
  const m = S.maze;
  const path = shortestPath(m.cells, m.w, m.h, m.start, m.exit);
  // Stage Sari mid-maze, where the cover frame can see her.
  let upto = Math.floor(path.length * 0.62), bestD = 1e9;
  for (let i = Math.floor(path.length * 0.4); i < path.length * 0.8; i++) {
    const d = Math.hypot(path[i].x - m.w / 2, path[i].y - m.h / 2);
    if (d < bestD) { bestD = d; upto = i; }
  }
  for (let i = 0; i <= upto; i++) {
    const p = path[i];
    S.cx = S.tx = S.px = p.x; S.cy = S.ty = S.py = p.y;
    S.walked.add(p.y * m.w + p.x); S.trail.push({ ...p }); markSeen(p.x, p.y);
  }
  const nxt = path[upto + 1] || path[upto];
  S.facing = Math.atan2(nxt.x - S.cx, nxt.y - S.cy);
  S.steps = upto + 11; S.deadEnds = 3;
  m.crates[0].taken = true; m.crates[1].taken = true; S.cratesGot = 2;
  if (m.keys[0]) { m.keys[0].taken = true; }
  S.keysHeld = 1; S.chalkLeft = 4;
  m.deadEnds.slice(0, 5).forEach(c => S.flooded.add(c.y * m.w + c.x));
  [path[6], path[Math.floor(upto / 2)]].forEach(p => { if (p) S.chalk.add(p.y * m.w + p.x); });
  S.tideLeft = 63;
  refreshSeen(); renderKit(S, REFITS, SET_BONUS); updateHud(S);
  if (kind === "refit") {
    S.cx = S.tx = S.px = m.exit.x; S.cy = S.ty = S.py = m.exit.y;
    S.steps = m.par + 9; S.cratesGot = 3; m.crates.forEach(c => c.taken = true);
    S.tideLeft = 41; updateHud(S);
    nightClear();
  } else if (kind === "debrief") {
    S.results = NIGHTS.map((n, i) => ({ night: i + 1, name: n.name,
      steps: 34 + i * 7, par: 30 + i * 7, crates: 3,
      deadEnds: 1 + (i % 3), timeLeft: 58 - i * 4, score: 720 + i * 65 }));
    S.score = 8240; S.nightIndex = 8; setNightHead(S, NIGHTS[8]); updateHud(S);
    debrief();
  } else if (kind === "early") {
    S.kit = [REFITS[0], REFITS[5]];
    startNight(4, false); S.score = 2860;
    S.results = NIGHTS.slice(0, 4).map((n, i) => ({ night: i + 1, name: n.name, steps: 42, par: 40, crates: 3, deadEnds: 1, timeLeft: 44, score: 720 }));
    const m2 = S.maze;
    const path2 = shortestPath(m2.cells, m2.w, m2.h, m2.start, m2.exit);
    const up2 = Math.floor(path2.length * 0.5);
    for (let i = 0; i <= up2; i++) {
      const p = path2[i];
      S.cx = S.tx = S.px = p.x; S.cy = S.ty = S.py = p.y;
      S.walked.add(p.y * m2.w + p.x); S.trail.push({ ...p }); markSeen(p.x, p.y);
    }
    // Stand Sari on a crank plate so gate + key + crate all read.
    if (m2.gates[0]) {
      const g = m2.gates[0]; g.open = true;
      S.cx = S.tx = S.px = g.plateX; S.cy = S.ty = S.py = g.plateY;
      S.walked.add(g.plateY * m2.w + g.plateX); S.trail.push({ x: g.plateX, y: g.plateY });
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const nx = g.plateX + dx, ny = g.plateY + dy;
        if (nx >= 0 && ny >= 0 && nx < m2.w && ny < m2.h) m2.cells[ny * m2.w + nx].seen = true;
      }
      toast("Crank plate! A sluice gate swings OPEN — brass key ahead");
    }
    S.steps = up2 + 5; S.deadEnds = 2; S.cratesGot = 2; S.keysHeld = 1;
    if (m2.crates[0]) m2.crates[0].taken = true;
    m2.deadEnds.slice(0, 2).forEach(c => S.flooded.add(c.y * m2.w + c.x));
    S.tideLeft = Math.round(S.tideTotal * 0.55);
    refreshSeen(); renderKit(S, REFITS, SET_BONUS); updateHud(S);
  } else if (kind === "title") {
    titleCard();
  }
  update(1 / 60);
}

if (SHOT) stageShot(SHOT);
else { startNight(0, false); titleCard(); update(1 / 60); }
requestAnimationFrame(frame);
void DIRS;
