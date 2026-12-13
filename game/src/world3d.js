// The 3D flooded market: stone embankment walls with terracotta
// caps, canal water that rises with the tide clock, market stalls
// and rooftops on the walls, brass crank plates, wooden sluice
// gates, iron doors, and Pak Darma's ferry with its gold bell at
// the way out. Three.js is vendored under game/lib/ (no network).

const C = {
  water: 0x17a398, waterDeep: 0x073f4a, stone: 0xf2e3bc, stoneAlt: 0xe6cf9e,
  cap: 0xc25430, capAlt: 0xd96f38, wood: 0x7a4a26, woodDark: 0x5b3519,
  gold: 0xffc94d, brass: 0xc9973f, iron: 0x3d4a52, crate: 0xa9743a,
  dress: 0xc93b4a, skin: 0xe8b48c, straw: 0xe8c96a, teal: 0x1fb6a6,
  roofBlue: 0x2e6f8e, leaf: 0x3f8e4d,
};

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
}
function box(w, h, d, color, x = 0, y = 0, z = 0, rough) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, rough));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a5a6e);
  scene.fog = new THREE.Fog(0x1a5a6e, 40, 85);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);

  scene.add(new THREE.HemisphereLight(0xd8f4ec, 0x2a4a3a, 1.25));
  const sun = new THREE.DirectionalLight(0xffe9c0, 1.95);
  sun.position.set(14, 22, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
  scene.add(sun);
  const lampLight = new THREE.PointLight(0xffc94d, 14, 7, 1.6);
  scene.add(lampLight);

  let group = null, maze = null, t = 0;
  const dyn = { crates: [], keys: [], gates: [], doors: [], flooded: new Map(),
    player: null, bell: null, boat: null, water: null, chalk: new Map(), bearing: null };

  const gx = x => x - (maze.w - 1) / 2;
  const gz = y => y - (maze.h - 1) / 2;

  function buildPlayer() {
    const p = new THREE.Group();
    const dress = cyl(0.13, 0.30, 0.62, C.dress, 0, 0.34, 0, 16); p.add(dress);
    p.add(cyl(0.16, 0.16, 0.10, C.teal, 0, 0.68, 0, 16));            // sash
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), mat(C.skin, 0.6));
    head.position.y = 0.92; head.castShadow = true; p.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.20, 18), mat(C.straw));
    hat.position.y = 1.08; hat.castShadow = true; p.add(hat);
    p.add(box(0.30, 0.34, 0.10, C.wood, 0, 0.55, -0.20));            // ledger satchel
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb347, emissiveIntensity: 2.2 }));
    lamp.position.set(0.34, 0.62, 0.14); p.add(lamp);
    p.add(cyl(0.02, 0.02, 0.34, C.woodDark, 0.30, 0.80, 0.10, 6));  // lamp pole
    return p;
  }

  function buildFerry(ex, ez) {
    const g = new THREE.Group(); g.position.set(ex, 0, ez);
    g.add(box(1.15, 0.16, 1.15, C.wood, 0, 0.10, 0));                 // pier deck
    for (const [px, pz] of [[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5],[0.5,0.5]])
      g.add(cyl(0.06, 0.06, 0.5, C.woodDark, px, -0.1, pz, 8));
    // Bell frame + gold bell: the way out, readable across the maze.
    g.add(box(0.09, 1.55, 0.09, C.woodDark, -0.42, 0.85, -0.30));
    g.add(box(0.09, 1.55, 0.09, C.woodDark, 0.42, 0.85, -0.30));
    g.add(box(1.05, 0.10, 0.12, C.cap, 0, 1.66, -0.30));
    const bell = new THREE.Group(); bell.position.set(0, 1.60, -0.30);
    const bellBody = cyl(0.10, 0.27, 0.42, C.gold, 0, -0.26, 0, 18);
    bellBody.material = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.3, metalness: 0.75, emissive: 0x7a4d00, emissiveIntensity: 0.35 });
    bell.add(bellBody);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.20 }));
    glow.position.y = -0.26; bell.add(glow);
    g.add(bell); dyn.bell = bell;
    // Pak Darma's ferry boat beside the pier.
    const boat = new THREE.Group(); boat.position.set(0.15, 0.02, 0.95); boat.rotation.y = -0.5;
    const hull = box(1.7, 0.30, 0.55, C.woodDark, 0, 0.10, 0); boat.add(hull);
    boat.add(box(1.45, 0.10, 0.42, C.cap, 0, 0.30, 0));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), mat(C.woodDark));
    bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(1.12, 0.12, 0);
    bow.castShadow = true; boat.add(bow);
    boat.add(cyl(0.035, 0.035, 1.15, C.wood, -0.2, 0.85, 0, 8));     // mast
    const flag = box(0.52, 0.30, 0.02, C.teal, 0.08, 1.28, 0); boat.add(flag);
    const darma = new THREE.Group(); darma.position.set(-0.55, 0.32, 0);
    darma.add(cyl(0.11, 0.22, 0.52, C.roofBlue, 0, 0.26, 0, 12));
    const dh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), mat(C.skin, 0.6));
    dh.position.y = 0.68; dh.castShadow = true; darma.add(dh);
    const dhat = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.16, 14), mat(C.straw));
    dhat.position.y = 0.82; darma.add(dhat);
    boat.add(darma);
    g.add(boat); dyn.boat = boat;
    return g;
  }

  function setMaze(m, seed) {
    maze = m;
    if (group) { scene.remove(group); }
    group = new THREE.Group(); scene.add(group);
    dyn.crates = []; dyn.keys = []; dyn.gates = []; dyn.doors = [];
    dyn.flooded.clear(); dyn.chalk.clear();
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    // Canal water under everything; rises with the tide clock.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(m.w + 14, m.h + 14),
      new THREE.MeshStandardMaterial({ color: C.water, roughness: 0.25, metalness: 0.35, transparent: true, opacity: 0.94 }));
    water.rotation.x = -Math.PI / 2; water.position.y = -0.16; water.receiveShadow = true;
    group.add(water); dyn.water = water;

    // Distant rooftops of the sinking town around the maze.
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2 + rnd() * 0.1;
      const rad = Math.max(m.w, m.h) * 0.72 + 3.5 + rnd() * 5;
      const hx = Math.cos(ang) * rad, hz = Math.sin(ang) * rad * 0.78;
      const hh = 1 + rnd() * 2.4;
      group.add(box(1.6 + rnd() * 1.6, hh, 1.6 + rnd(), 0x1f6274, hx, hh / 2 - 0.4, hz));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5 + rnd(), 0.8, 4),
        mat(rnd() < 0.5 ? 0x8a4526 : 0x1f5568));
      roof.rotation.y = Math.PI / 4; roof.position.set(hx, hh + 0.05, hz);
      group.add(roof);
    }

    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const bx = side * (m.w / 2 + 1.2 + rnd() * 2.2), bz = (rnd() - 0.5) * m.h;
      const boat = new THREE.Group(); boat.position.set(bx, -0.05, bz); boat.rotation.y = rnd() * 3;
      boat.add(box(1.3, 0.24, 0.44, C.woodDark, 0, 0.08, 0));
      boat.add(box(0.7, 0.3, 0.4, [C.cap, C.teal, C.gold][i % 3], -0.1, 0.32, 0));
      group.add(boat);
      const buoy = cyl(0.09, 0.13, 0.3, i % 2 ? C.dress : C.gold, -bx * 0.92, 0.02, bz + 1.4, 10);
      group.add(buoy);
    }
    // Stone slab floors, chequered so corridors read instantly.
    for (const c of m.cells) {
      const slab = box(0.98, 0.12, 0.98, (c.x + c.y) % 2 ? C.stone : C.stoneAlt, gx(c.x), 0, gz(c.y));
      slab.castShadow = false; group.add(slab);
      const flood = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94),
        new THREE.MeshStandardMaterial({ color: 0x8a3a1e, roughness: 0.2, transparent: true, opacity: 0 }));
      flood.rotation.x = -Math.PI / 2; flood.position.set(gx(c.x), 0.085, gz(c.y));
      group.add(flood); dyn.flooded.set(c.y * m.w + c.x, flood);
    }

    // Embankment walls (each shared edge drawn once) with terracotta
    // caps; some carry a market stall awning or a rooftop.
    const wallH = 0.62;
    const addWall = (x, z, horiz) => {
      const len = 1.04, th = 0.20;
      group.add(box(horiz ? len : th, wallH, horiz ? th : len, C.stone, x, wallH / 2 + 0.05, z));
      group.add(box(horiz ? len : th + 0.10, 0.13, horiz ? th + 0.10 : len,
        rnd() < 0.5 ? C.cap : C.capAlt, x, wallH + 0.11, z));
      const r = rnd();
      if (r < 0.055) {  // stall awning over the wall
        const awn = box(horiz ? 0.80 : 0.48, 0.05, horiz ? 0.48 : 0.80,
          [C.teal, C.dress, C.gold, C.roofBlue][Math.floor(rnd() * 4)], x, wallH + 0.42, z);
        awn.rotation[horiz ? "x" : "z"] = 0.28; group.add(awn);
        group.add(cyl(0.025, 0.025, 0.5, C.woodDark, x + (horiz ? -0.42 : 0.26), wallH + 0.2, z + (horiz ? 0.26 : -0.42), 6));
        group.add(cyl(0.025, 0.025, 0.5, C.woodDark, x + (horiz ? 0.42 : 0.26), wallH + 0.2, z + (horiz ? 0.26 : 0.42), 6));
      } else if (r < 0.10) {  // potted plant on the embankment
        group.add(cyl(0.11, 0.08, 0.16, C.cap, x, wallH + 0.25, z, 10));
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 9), mat(C.leaf));
        bush.position.set(x, wallH + 0.48, z); bush.castShadow = true; group.add(bush);
      }
    };
    for (const c of m.cells) {
      if (c.n) addWall(gx(c.x), gz(c.y) - 0.5, true);
      if (c.w) addWall(gx(c.x) - 0.5, gz(c.y), false);
      if (c.y === m.h - 1 && c.s) addWall(gx(c.x), gz(c.y) + 0.5, true);
      if (c.x === m.w - 1 && c.e) addWall(gx(c.x) + 0.5, gz(c.y), false);
    }

    // Crank gates: wooden sluice planks in the wall gap + brass plate.
    for (const g of m.gates) {
      const horiz = g.ay === g.by;
      const ex = (gx(g.ax) + gx(g.bx)) / 2, ez = (gz(g.ay) + gz(g.by)) / 2;
      const grp = new THREE.Group(); grp.position.set(ex, 0, ez);
      for (let i = -1; i <= 1; i++)
        grp.add(box(horiz ? 0.10 : 0.30, 0.78, horiz ? 0.30 : 0.10, i ? C.wood : C.woodDark,
          horiz ? 0 : i * 0.31, 0.45, horiz ? i * 0.31 : 0));
      grp.add(box(horiz ? 0.14 : 0.98, 0.12, horiz ? 0.98 : 0.14, C.brass, 0, 0.88, 0));
      group.add(grp);
      const plate = cyl(0.30, 0.34, 0.07, C.brass, gx(g.plateX), 0.10, gz(g.plateY), 18);
      group.add(plate);
      const crank = box(0.08, 0.42, 0.08, C.iron, gx(g.plateX) + 0.24, 0.30, gz(g.plateY) + 0.24);
      group.add(crank);
      dyn.gates.push({ gate: g, grp, lift: 0 });
    }
    // Locked sluice doors: iron bars with a gold padlock.
    for (const d of m.doors) {
      const horiz = d.ay === d.by;
      const ex = (gx(d.ax) + gx(d.bx)) / 2, ez = (gz(d.ay) + gz(d.by)) / 2;
      const grp = new THREE.Group(); grp.position.set(ex, 0, ez);
      for (let i = -2; i <= 2; i++)
        grp.add(cyl(0.035, 0.035, 0.95, C.iron, horiz ? 0 : i * 0.20, 0.53, horiz ? i * 0.20 : 0, 8));
      grp.add(box(horiz ? 0.08 : 0.98, 0.10, horiz ? 0.98 : 0.08, C.iron, 0, 0.98, 0));
      grp.add(box(0.20, 0.24, 0.10, C.gold, 0, 0.55, 0));
      group.add(grp);
      dyn.doors.push({ door: d, grp, lift: 0 });
    }
    // Market crates (Mbok Rini's) and brass keys.
    for (const c of m.crates) {
      const grp = new THREE.Group(); grp.position.set(gx(c.x), 0.06, gz(c.y));
      grp.add(box(0.52, 0.44, 0.52, C.crate, 0, 0.22, 0));
      grp.add(box(0.56, 0.08, 0.56, C.woodDark, 0, 0.46, 0));
      grp.add(box(0.54, 0.10, 0.12, C.dress, 0, 0.24, 0.24));
      grp.add(box(0.12, 0.10, 0.54, C.dress, 0.24, 0.24, 0));
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10),
        new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.16 }));
      glow.position.y = 0.3; grp.add(glow);
      group.add(grp); dyn.crates.push({ crate: c, grp });
    }
    for (const k of m.keys) {
      const grp = new THREE.Group(); grp.position.set(gx(k.x), 0.42, gz(k.y));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 10, 20),
        new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.3, metalness: 0.8, emissive: 0x7a4d00, emissiveIntensity: 0.4 }));
      ring.castShadow = true; grp.add(ring);
      grp.add(box(0.07, 0.34, 0.07, C.gold, 0, -0.28, 0));
      grp.add(box(0.16, 0.07, 0.07, C.gold, 0.06, -0.40, 0));
      group.add(grp); dyn.keys.push({ key: k, grp });
    }

    const ferry = buildFerry(gx(m.exit.x), gz(m.exit.y)); ferry.scale.setScalar(1.32); ferry.position.x -= 0.25; group.add(ferry);
    // Start pier marker: Sari's sluice house corner.
    const sh = new THREE.Group(); sh.position.set(gx(m.start.x), 0.06, gz(m.start.y));
    sh.add(cyl(0.34, 0.38, 0.06, C.teal, 0, 0.03, 0, 20));
    group.add(sh);

    dyn.player = buildPlayer(); dyn.player.scale.setScalar(1.72); group.add(dyn.player);
    const pring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    pring.rotation.x = Math.PI / 2; pring.position.y = 0.10; dyn.player.add(pring);
    // Bearing arrow (hand-bell / compass): a gold cone over Sari.
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.66, 12),
      new THREE.MeshStandardMaterial({ color: C.gold, emissive: 0xcc8800, emissiveIntensity: 0.8 }));
    cone.visible = false; group.add(cone); dyn.bearing = cone;

    fitCamera();
  }

  function fitCamera() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const span = Math.max(maze.w * 1.10, maze.h * 1.44);
    const dist = span * 1.10;
    camera.position.set(0, dist * 0.88, dist * 0.60);
    camera.lookAt(0, 0, maze.h * 0.02);
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", () => { if (maze) fitCamera(); });

  // state: {px, py (float cells), facing, tideFrac, flooded:Set,
  // chalk:Set, bearingAngle|null, moving}
  function sync(state, dt) {
    t += dt;
    if (!maze) return;
    const p = dyn.player;
    p.position.set(gx(state.px), 0.06 + Math.abs(Math.sin(t * (state.moving ? 11 : 2.2))) * (state.moving ? 0.07 : 0.02), gz(state.py));
    p.rotation.y = state.facing;
    lampLight.position.set(p.position.x + 0.3, 1.1, p.position.z + 0.2);
    if (dyn.water) dyn.water.position.y = -0.16 + state.tideFrac * 0.30 + Math.sin(t * 1.4) * 0.012;
    if (dyn.bell) dyn.bell.rotation.z = Math.sin(t * 2.6) * 0.16;
    if (dyn.boat) { dyn.boat.position.y = 0.02 + Math.sin(t * 1.8) * 0.045; dyn.boat.rotation.z = Math.sin(t * 1.5) * 0.03; }
    for (const { crate, grp } of dyn.crates) {
      grp.visible = !crate.taken;
      grp.rotation.y = Math.sin(t * 1.6 + crate.x) * 0.08;
    }
    for (const { key, grp } of dyn.keys) {
      grp.visible = !key.taken;
      grp.rotation.y = t * 2.2; grp.position.y = 0.42 + Math.sin(t * 3 + key.x) * 0.07;
    }
    for (const g of dyn.gates) {
      g.lift += ((g.gate.open ? 1 : 0) - g.lift) * Math.min(1, dt * 5);
      g.grp.position.y = g.lift * 0.85;
    }
    for (const d of dyn.doors) {
      d.lift += ((d.door.locked ? 0 : 1) - d.lift) * Math.min(1, dt * 4);
      d.grp.position.y = d.lift * 1.0;
    }
    for (const [i, mesh] of dyn.flooded) {
      const target = state.flooded.has(i) ? 0.82 : 0;
      mesh.material.opacity += (target - mesh.material.opacity) * Math.min(1, dt * 2.5);
    }
    // Chalk marks: white rings that appear where Sari marked.
    for (const i of state.chalk) {
      if (dyn.chalk.has(i)) continue;
      const cx = i % maze.w, cy = Math.floor(i / maze.w);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.045, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      ring.rotation.x = Math.PI / 2; ring.position.set(gx(cx), 0.10, gz(cy));
      group.add(ring); dyn.chalk.set(i, ring);
    }
    if (state.bearingAngle != null) {
      dyn.bearing.visible = true;
      dyn.bearing.position.set(p.position.x + Math.sin(state.bearingAngle) * 0.95, 2.0 + Math.sin(t * 4) * 0.08,
        p.position.z + Math.cos(state.bearingAngle) * 0.85);
      dyn.bearing.rotation.set(Math.PI / 2, 0, -state.bearingAngle, "YXZ");
      dyn.bearing.rotation.y = state.bearingAngle;
    } else dyn.bearing.visible = false;
  }

  return {
    setMaze, sync,
    render: () => renderer.render(scene, camera),
    cellFromScreen(clientX, clientY) {
      if (!maze) return null;
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.06);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return { x: Math.round(hit.x + (maze.w - 1) / 2), y: Math.round(hit.z + (maze.h - 1) / 2) };
    },
  };
}
