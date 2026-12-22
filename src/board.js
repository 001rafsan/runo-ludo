// The Ludo board on the table: painted board, pawns that hop square by square, and a die that tumbles.
// Board space: 15 x 15 cells, (0, 0) the far left corner; corner q of the board belongs to colour COLORS[q].
import * as THREE from 'three';
import { LUDO, dieFace, toTexture } from './cards.js';
import { COLORS, HOME } from './engine.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const CELL = .43, SIZE = CELL * 15;
const rot = ([x, y], q) => { for (let i = 0; i < q; i++) [x, y] = [15 - y, x]; return [x, y]; }; // a quarter turn clockwise, q times
// the shared track from red's start square, clockwise; cells as their centres
const PATH = (() => {
  const P = [], add = (c, r) => P.push([c + .5, r + .5]);
  for (let c = 1; c <= 5; c++) add(c, 6); for (let r = 5; r >= 0; r--) add(6, r); add(7, 0); add(8, 0);
  for (let q = 1; q < 4; q++) for (const [x, y] of P.slice(0, 13)) P.push(rot([x, y], q));
  return P;
})();
const YARD = [[1.75, 1.75], [4.25, 1.75], [1.75, 4.25], [4.25, 4.25]], HOMECOL = [1, 2, 3, 4, 5].map(c => [c + .5, 7.5]);
const FINISH = [[6.35, 7.1], [6.35, 7.9], [6.7, 7.5], [6.05, 7.5]];
export const SAFE_CELLS = [0, 8, 13, 21, 26, 34, 39, 47];
// where token k of corner q stands for a progress value
export function spot(q, prog, k) {
  if (prog < 0) return rot(YARD[k], q);
  if (prog <= 50) return PATH[(q * 13 + prog) % 52];
  if (prog < HOME) return rot(HOMECOL[prog - 51], q);
  return rot(FINISH[k], q);
}

function paintBoard() {
  const S = 1536, c = S / 15, k = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = k.getContext('2d');
  const box = (x, y, w, h, fill, line = '#17161a', lw = 3) => { g.fillStyle = fill; g.fillRect(x * c, y * c, w * c, h * c); if (line) { g.lineWidth = lw; g.strokeStyle = line; g.strokeRect(x * c, y * c, w * c, h * c); } };
  const at = (q, x, y) => rot([x, y], q);
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, S, S);
  for (let q = 0; q < 4; q++) {
    const [a, b] = LUDO[COLORS[q]], [x0, y0] = at(q, 0, 0), [x1, y1] = at(q, 6, 6), X = Math.min(x0, x1), Y = Math.min(y0, y1);
    const gr = g.createLinearGradient(X * c, Y * c, (X + 6) * c, (Y + 6) * c); gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(X * c, Y * c, 6 * c, 6 * c); g.lineWidth = 6; g.strokeStyle = '#17161a'; g.strokeRect(X * c, Y * c, 6 * c, 6 * c);
    g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect((X + .8) * c, (Y + .8) * c, 4.4 * c, 4.4 * c, c * .6); g.fill(); g.lineWidth = 5; g.stroke();
    for (const [x, y] of YARD) { const [u, v] = at(q, x, y); g.beginPath(); g.arc(u * c, v * c, c * .62, 0, 7); g.fillStyle = a; g.fill(); g.lineWidth = 4; g.stroke(); }
    for (const [x, y] of HOMECOL) { const [u, v] = at(q, x, y); box(u - .5, v - .5, 1, 1, a); }
    // the triangle in the middle that leads home
    const t = [[6, 6], [6, 9], [7.5, 7.5]].map(([x, y]) => at(q, x, y)); g.beginPath(); t.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * c, y * c)); g.closePath(); g.fillStyle = a; g.fill(); g.lineWidth = 4; g.stroke();
  }
  PATH.forEach(([x, y], i) => {
    const q = Math.floor(i / 13), start = i % 13 === 0, star = i % 13 === 8;
    box(x - .5, y - .5, 1, 1, start ? LUDO[COLORS[q]][0] : '#fffaf0');
    if (star || start) { // a star: nobody can be captured here
      g.save(); g.translate(x * c, y * c); g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? c * .17 : c * .38, a = j / 10 * PI * 2 - PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath();
      g.fillStyle = start ? '#fffaf0' : '#d8d0c0'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#17161a'; g.stroke(); g.restore();
    }
  });
  g.lineWidth = 8; g.strokeStyle = '#17161a'; g.strokeRect(4, 4, S - 8, S - 8);
  return k;
}
// a pawn: a turned body with a ball on top, with a comic outline
function pawnGeometry() {
  const p = [[0, 0], [.2, 0], [.21, .03], [.17, .07], [.1, .12], [.075, .26], [.11, .3], [.07, .33], [0, .34]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(p, 28), head = new THREE.SphereGeometry(.1, 24, 16); head.translate(0, .4, 0);
  return [body, head];
}

export function createBoard({ scene, camera }) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#3d3550', 2.4)); const sun = new THREE.DirectionalLight('#ffffff', 2.2); sun.position.set(-3, 9, 7); scene.add(sun);
  const root = new THREE.Group(); root.position.set(0, .02, .35); scene.add(root);
  const tex = toTexture(paintBoard()); tex.anisotropy = 4;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshBasicMaterial({ map: tex })); top.rotation.x = -PI / 2; top.position.y = .133; root.add(top);
  const base = new THREE.Mesh(new THREE.BoxGeometry(SIZE + .34, .13, SIZE + .34), new THREE.MeshLambertMaterial({ color: '#2a1a12' })); base.position.y = .065; root.add(base);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 1.2, SIZE + 1.2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .35, depthWrite: false })); shadow.rotation.x = -PI / 2; shadow.position.set(.18, .005, .25); root.add(shadow);
  const local = ([x, y]) => V((x - 7.5) * CELL, .13, (y - 7.5) * CELL);

  const [gBody, gHead] = pawnGeometry(), ink = new THREE.MeshBasicMaterial({ color: '#17161a', side: THREE.BackSide });
  const ringGeo = new THREE.RingGeometry(.2, .27, 32); ringGeo.rotateX(-PI / 2);
  const pawns = []; // [seat][k] -> { g, ring, prog, q }
  function makePawn(color) {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: LUDO[color][0] });
    for (const geo of [gBody, gHead]) { const a = new THREE.Mesh(geo, m), o = new THREE.Mesh(geo, ink); o.scale.setScalar(1.09); o.position.y = -.006; g.add(o, a); }
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff36a', transparent: true, opacity: .95, depthWrite: false })); ring.position.y = .01; ring.visible = false; g.add(ring);
    g.scale.setScalar(.95); root.add(g); return { g, ring, prog: null };
  }
  // ---- the die
  const faces = [3, 4, 1, 6, 2, 5]; // +x -x +y -y +z -z: opposite faces add up to 7
  const die = new THREE.Mesh(new THREE.BoxGeometry(.42, .42, .42), faces.map(v => new THREE.MeshLambertMaterial({ map: toTexture(dieFace(v, 192)) })));
  const dieInk = new THREE.Mesh(new THREE.BoxGeometry(.45, .45, .45), ink); die.add(dieInk); die.position.set(0, .45, 0); die.rotation.order = 'YXZ'; root.add(die);
  const UP = { 1: [0, 0, 0], 6: [PI, 0, 0], 3: [0, 0, PI / 2], 4: [0, 0, -PI / 2], 2: [-PI / 2, 0, 0], 5: [PI / 2, 0, 0] };

  const jobs = new Set(); let now = 0;
  const tween = (dur, f) => new Promise(done => jobs.add({ t0: now, dur, f, done }));
  let turns = 0; // quarter turns so that your corner is nearest you
  function orient(q) { turns = (3 - q + 4) % 4; root.rotation.y = -turns * PI / 2; }
  // move one pawn along its way, hopping square by square
  async function walk(o, q, k, from, to) {
    const pts = [];
    if (from === null || to < from) pts.push(spot(q, to, k));
    else if (from < 0) pts.push(spot(q, 0, k));
    else for (let s = from + 1; s <= to; s++) pts.push(spot(q, s, k));
    const fly = from !== null && to < from; // captured: back to the yard in one big jump
    for (const p of pts) {
      const a = o.g.position.clone(), b = local(p), h = fly ? 1.4 : .32;
      await tween(fly ? .6 : .16, e => { o.g.position.lerpVectors(a, b, e); o.g.position.y += Math.sin(PI * e) * h; });
    }
  }
  return {
    root,
    // put the pawns where the game says; changed ones walk. game: { tokens, quads }, me: your engine seat
    async sync(game, me, { instant = false } = {}) {
      orient(game.quads[me]);
      const walks = [];
      game.tokens.forEach((ts, p) => {
        pawns[p] ??= []; const q = game.quads[p];
        ts.forEach((prog, k) => {
          const o = pawns[p][k] ??= makePawn(COLORS[q]); o.g.visible = true; if (o.q !== q) { o.q = q; o.g.children.forEach(m => { if (m.material?.color && m.material !== ink && m !== o.ring) m.material.color.set(LUDO[COLORS[q]][0]); }); o.prog = null; }
          if (o.prog === prog) return;
          const from = o.prog; o.prog = prog;
          if (instant || from === null) { o.g.position.copy(local(spot(q, prog, k))); return; }
          walks.push(walk(o, q, k, from, prog));
        });
      });
      pawns.forEach((ps, p) => { if (p >= game.tokens.length) ps?.forEach(o => { o.g.visible = false; o.prog = null; }); });
      // two pawns on one square stand side by side
      const seen = new Map(); game.tokens.forEach((ts, p) => ts.forEach((prog, k) => { if (prog < 0 || prog >= HOME) return; const key = spot(game.quads[p], prog, k).join(); seen.set(key, (seen.get(key) || 0) + 1); }));
      await Promise.all(walks);
      const count = new Map();
      game.tokens.forEach((ts, p) => ts.forEach((prog, k) => { const o = pawns[p][k]; if (prog < 0 || prog >= HOME) { o.g.scale.setScalar(.95); return; } const key = spot(game.quads[p], prog, k).join(), n = seen.get(key), i = count.get(key) || 0; count.set(key, i + 1);
        const base = local(spot(game.quads[p], prog, k)); if (n > 1) { base.x += (i - (n - 1) / 2) * .16; base.z += (i % 2 ? .06 : -.06); } o.g.position.copy(base); o.g.scale.setScalar(n > 1 ? .78 : .95); }));
    },
    // which of your pawns can move: they glow
    hilite(me, list) { pawns.forEach((ps, p) => ps?.forEach((o, k) => { o.ring.visible = p === me && list.includes(k); })); },
    async roll(v, ms = 750) {
      const [x, y, z] = UP[v], ry = Math.random() * PI * 2, s = [x + PI * 2 * (2 + Math.floor(Math.random() * 2)), ry + PI * 2, z + PI * 2 * (1 + Math.floor(Math.random() * 2))];
      await tween(ms / 1000, e => { die.rotation.set(s[0] + (x - s[0]) * e, s[1] + (ry - s[1]) * e, s[2] + (z - s[2]) * e); die.position.y = .45 + Math.abs(Math.sin(e * PI * 2.5)) * (1 - e) * 1.1; });
    },
    show(v) { const [x, y, z] = UP[v || 6]; die.rotation.set(x, y, z); },
    // which of seat me's pawns is under a screen point (-1: none)
    pick(cx, cy, me) {
      const r = new THREE.Raycaster(), p = new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); r.setFromCamera(p, camera);
      let best = -1, d = Infinity; (pawns[me] || []).forEach((o, k) => { const hit = r.intersectObject(o.g, true)[0]; if (hit && hit.distance < d) { d = hit.distance; best = k; } });
      if (best < 0) { // near misses on a phone: the closest movable pawn within a finger's reach
        (pawns[me] || []).forEach((o, k) => { if (!o.ring.visible) return; const w = o.g.getWorldPosition(V(0, 0, 0)).project(camera), dx = (w.x - p.x) * innerWidth / 2, dy = (w.y - p.y) * innerHeight / 2, dd = Math.hypot(dx, dy); if (dd < 40 && dd < d) { d = dd; best = k; } });
      }
      return best;
    },
    // where a pawn shows in the window (for tests and hints)
    screen(p, k) { const o = pawns[p]?.[k]; if (!o) return null; const w = o.g.getWorldPosition(V(0, 0, 0)).project(camera); return [(w.x + 1) / 2 * innerWidth, (1 - w.y) / 2 * innerHeight]; },
    dieAt() { return die.getWorldPosition(V(0, 0, 0)); },
    update(dt, T) {
      now += dt; for (const j of [...jobs]) { const k = Math.min(1, (now - j.t0) / j.dur), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; j.f(e); if (k === 1) { jobs.delete(j); j.done(); } }
      pawns.forEach(ps => ps?.forEach(o => { if (o.ring.visible) { const s = 1 + Math.sin(T * 6) * .12; o.ring.scale.set(s, 1, s); } }));
    },
    clear() { pawns.forEach(ps => ps?.forEach(o => { o.prog = null; o.ring.visible = false; })); },
  };
}
