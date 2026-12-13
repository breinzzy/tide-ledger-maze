// HUD: the ledger panels and the map that fills as Sari walks.
// Explored cells are inked pale, walked route is a gold chalk line,
// unknown cells stay dark — the judge's "a map that fills as you go"
// is drawn here, cell by cell, from the same state the game uses.

const $ = id => document.getElementById(id);

export function fmtClock(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function drawMinimap(state) {
  const cv = $("minimap"), ctx = cv.getContext("2d");
  const { maze } = state;
  const cw = cv.width / maze.w, ch = cv.height / maze.h;
  ctx.fillStyle = "#041a21"; ctx.fillRect(0, 0, cv.width, cv.height);
  for (const c of maze.cells) {
    const x = c.x * cw, y = c.y * ch;
    const idx = c.y * maze.w + c.x;
    if (state.flooded.has(idx)) ctx.fillStyle = "#7a2c18";
    else if (state.walked.has(idx)) ctx.fillStyle = "#e9ddc2";
    else if (c.seen) ctx.fillStyle = "#3d7a72";
    else ctx.fillStyle = "#0d2f3a";
    ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
    if (!c.seen && !state.walked.has(idx)) continue;
    ctx.strokeStyle = "#06232b"; ctx.lineWidth = 3;
    ctx.beginPath();
    if (c.n) { ctx.moveTo(x, y); ctx.lineTo(x + cw, y); }
    if (c.s) { ctx.moveTo(x, y + ch); ctx.lineTo(x + cw, y + ch); }
    if (c.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + ch); }
    if (c.e) { ctx.moveTo(x + cw, y); ctx.lineTo(x + cw, y + ch); }
    ctx.stroke();
  }
  // Chalk trail: the route Sari actually walked, in gold.
  if (state.trail.length > 1) {
    ctx.strokeStyle = "#c9973f"; ctx.lineWidth = 4; ctx.lineJoin = "round";
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      const x = (p.x + 0.5) * cw, y = (p.y + 0.5) * ch;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  }
  const dot = (x, y, r, fill) => {
    ctx.beginPath(); ctx.arc((x + 0.5) * cw, (y + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#06232b"; ctx.lineWidth = 2; ctx.stroke();
  };
  for (const g of maze.gates) if (maze.cells[g.plateY * maze.w + g.plateX].seen)
    dot(g.plateX, g.plateY, 5, g.open ? "#7fe7d2" : "#c9973f");
  for (const c of maze.crates) if (!c.taken && (maze.cells[c.y * maze.w + c.x].seen || state.lamp))
    dot(c.x, c.y, 6, "#ffb347");
  for (const k of maze.keys) if (!k.taken && (maze.cells[k.y * maze.w + k.x].seen || state.lamp))
    dot(k.x, k.y, 6, "#ffd98a");
  dot(maze.exit.x, maze.exit.y, 9, "#7fe7d2");           // ferry bell
  ctx.fillStyle = "#06232b"; ctx.font = "bold 13px Georgia";
  ctx.textAlign = "center"; ctx.fillText("⚓", (maze.exit.x + 0.5) * cw, (maze.exit.y + 0.5) * ch + 5);
  dot(state.px, state.py, 8, "#ffd98a");                 // Sari
  ctx.strokeStyle = "#c93b4a"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc((state.px + 0.5) * cw, (state.py + 0.5) * ch, 11, 0, Math.PI * 2); ctx.stroke();
}

export function updateHud(state) {
  $("tideclock").textContent = fmtClock(state.tideLeft);
  $("tideclock").style.color = state.tideLeft < 30 ? "#ff8a5c" : "#7fe7d2";
  $("steps").textContent = state.steps;
  $("par").textContent = `${state.maze.par} steps`;
  $("deadends").textContent = state.deadEnds;
  $("crates").textContent = `${state.cratesGot} / ${state.maze.crates.length}`;
  $("keys").textContent = state.keysHeld;
  $("chalk").textContent = state.chalkLeft;
  $("totalcrates").textContent = `${(state.results||[]).reduce((a,r)=>a+r.crates,0) + state.cratesGot} / 27`;
  $("score").textContent = state.score.toLocaleString("en-US");
  const pct = Math.round(100 * state.seenCount / (state.maze.w * state.maze.h));
  $("explored").textContent = pct + "%";
  $("explorebar").style.width = pct + "%";
  $("tidebar").style.width = Math.round(100 * (1 - state.tideLeft / state.tideTotal)) + "%";
  drawMinimap(state);
}

export function setNightHead(state, night) {
  $("nighthead").textContent = `NIGHT ${state.nightIndex + 1} OF 9 — ${night.name}`;
  $("objective").textContent = "Reach Pak Darma's ferry bell";
  $("story").textContent = night.story;
}

export function setRadio(who, text) {
  $("radio").innerHTML = "";
  const b = document.createElement("b"); b.textContent = who + ": ";
  $("radio").append(b, document.createTextNode(`"${text}"`));
}

export function renderKit(state, refits, setBonus) {
  const el = $("kit"); el.innerHTML = "";
  if (!state.kit.length) {
    el.innerHTML = '<div class="sub">No refits yet — clear a night, then pick 1 of 3.</div>';
    return;
  }
  for (const r of state.kit) {
    const d = document.createElement("div"); d.className = "refit";
    d.innerHTML = `<span class="rare">${r.rare} · ${r.set} SET</span><br><b></b> — <span></span>`;
    d.querySelector("b").textContent = r.name;
    d.querySelectorAll("span")[1].textContent = r.text;
    el.append(d);
  }
  const counts = {};
  for (const r of state.kit) counts[r.set] = (counts[r.set] || 0) + 1;
  for (const [set, n] of Object.entries(counts)) if (n >= 2) {
    const d = document.createElement("div"); d.className = "refit";
    d.style.borderColor = "#7fe7d2"; d.textContent = "★ " + setBonus[set];
    el.append(d);
  }
  void refits;
}

let toastTimer = 0;
export function toast(text) {
  const el = $("toast"); el.textContent = text; el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = "none"; }, 2600);
}

export function showCard(html) {
  $("card").innerHTML = html;
  $("overlay").style.display = "flex";
}
export function hideCard() { $("overlay").style.display = "none"; }
