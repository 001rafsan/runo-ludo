// Ludo (লুডু): 2 to 4 players, four tokens each. Pure rules: no screen, no network.
// The same file runs in the browser (bots, offline play) and on the server (the real online game, where the dice live).
// A token's progress: -1 in the yard, 0 its start square, 0..50 round the track, 51..55 its home column, 56 home.
export const HOME = 56, TRACK = 52;
export const QUADS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] }; // which corner of the board each seat owns
export const COLORS = ['r', 'g', 'y', 'b'];
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// a square of the shared track, or -1 off it
export const square = (q, prog) => prog >= 0 && prog <= 50 ? (q * 13 + prog) % TRACK : -1;
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]); // start squares and stars

export class Game {
  // quick: a 1 or a 6 brings a token out, and everyone starts with one token on the board
  constructor({ n = 4, rnd = Math.random, quick = false } = {}) {
    n = QUADS[n] ? n : 4;
    Object.assign(this, { n, rnd, quick, quads: QUADS[n], round: 1, over: false, winner: -1, gained: 0, prize: 0, phase: 'roll', turn: 0, die: 0, sixes: 0, last: null, done: [] });
    this.tokens = Array.from({ length: n }, () => [-1, -1, -1, -1]);
    if (quick) this.tokens.forEach(t => { t[0] = 0; });
    this.turn = Math.floor(rnd() * n);
  }
  // where a token of seat p would land with the die, or null if it cannot move
  target(p, k, d = this.die) {
    const t = this.tokens[p][k]; if (t === HOME) return null;
    if (t < 0) return d === 6 || (this.quick && d === 1) ? 0 : null;
    return t + d <= HOME ? t + d : null;
  }
  movable(p = this.turn) { return this.phase === 'move' && p === this.turn ? [0, 1, 2, 3].filter(k => this.target(p, k) !== null) : []; }
  roll(p, value) {
    if (this.phase !== 'roll' || p !== this.turn) return false;
    const d = value ?? 1 + Math.floor(this.rnd() * 6); this.die = d; this.sixes = d === 6 ? this.sixes + 1 : 0;
    if (this.sixes === 3) { this.last = { p, die: d, lost: true }; this.pass(); return { die: d, lost: true }; } // three sixes in a row: the turn is gone
    this.phase = 'move';
    if (!this.movable().length) { this.last = { p, die: d, stuck: true }; this.pass(); return { die: d, stuck: true }; }
    this.last = { p, die: d }; return { die: d };
  }
  pass() { this.phase = 'roll'; this.sixes = 0; this.die = 0; do this.turn = (this.turn + 1) % this.n; while (this.done.includes(this.turn) && this.done.length < this.n); }
  move(p, k) {
    if (!this.movable(p).includes(k)) return false;
    const from = this.tokens[p][k], to = this.target(p, k); this.tokens[p][k] = to;
    const res = { k, from, to, hit: [] };
    const sq = square(this.quads[p], to);
    if (sq >= 0 && !SAFE.has(sq)) // anyone else alone or not on that square goes back to the yard
      this.tokens.forEach((ts, q) => { if (q === p) return; ts.forEach((t, j) => { if (square(this.quads[q], t) === sq) { ts[j] = -1; res.hit.push({ p: q, k: j, from: t }); } }); });
    if (to === HOME && this.tokens[p].every(t => t === HOME)) { // all four home: this seat wins
      this.done.push(p); this.phase = 'over'; this.over = true; this.winner = p;
      this.gained = this.tokens.reduce((a, ts, q) => q === p ? a : a + ts.filter(t => t !== HOME).length, 0) * 10; this.prize = Math.max(20, this.gained * 2);
      this.last = { p, ...res }; return res;
    }
    const again = this.die === 6 || res.hit.length > 0 || to === HOME; // a six, a capture or a token home: roll again
    this.last = { p, ...res, again };
    if (again) { this.phase = 'roll'; this.die = 0; if (res.hit.length || to === HOME) this.sixes = 0; } else this.pass();
    return { ...res, again };
  }
  snapshot() { const { rnd, ...s } = this; return JSON.parse(JSON.stringify(s)); }
  static fromSnapshot(s, rnd = Math.random) { const g = Object.create(Game.prototype); Object.assign(g, JSON.parse(JSON.stringify(s)), { rnd }); return g; }
}

// nothing is hidden in Ludo; the dice are rolled where the game lives
export const viewFor = g => g.snapshot();
export const adopt = s => Game.fromSnapshot(s);

// ---- bots: weigh each token's move
function danger(g, p, sq) { // could someone behind hit this square with one roll?
  if (sq < 0 || SAFE.has(sq)) return 0;
  let n = 0; g.tokens.forEach((ts, q) => { if (q === p) return; ts.forEach(t => { const s = square(g.quads[q], t); if (s < 0) return; const gap = (sq - s + TRACK) % TRACK; if (gap >= 1 && gap <= 6) n++; }); });
  return n;
}
export function think(g, rnd = Math.random) {
  if (g.phase === 'roll') return { t: 'roll' };
  const p = g.turn, opts = g.movable(p); if (!opts.length) return null;
  let best = opts[0], score = -1e9;
  for (const k of opts) {
    const from = g.tokens[p][k], to = g.target(p, k), sq = square(g.quads[p], to), was = square(g.quads[p], from);
    let s = to * .6 + rnd() * 2;
    if (from < 0) s += 30; if (to === HOME) s += 45; if (to > 50 && from <= 50) s += 18;
    if (sq >= 0 && !SAFE.has(sq) && g.tokens.some((ts, q) => q !== p && ts.some(t => square(g.quads[q], t) === sq))) s += 60; // a capture
    if (sq >= 0 && SAFE.has(sq)) s += 8;
    s -= danger(g, p, sq) * 14; s += danger(g, p, was) * 10; // leave danger, avoid it
    if (s > score) { score = s; best = k; }
  }
  return { t: 'move', k: best };
}

// One move by seat p; false if not allowed. 'deal' is unused (a Ludo match is one game).
export function applyMove(g, p, a) {
  if (!a || typeof a.t !== 'string') return false;
  if (a.t === 'roll') return g.roll(p);
  if (a.t === 'move') return g.move(p, a.k);
  return false;
}
export function sanitize(m) { const t = String(m?.t || ''); if (t === 'roll') return { t }; if (t === 'move') return { t, k: m.k | 0 }; return null; }
// how long a move takes to watch before the next player's clock starts
export function waitFor(g, a, res) {
  if (a.t === 'deal') return 1500;
  if (a.t === 'roll') return res?.stuck || res?.lost ? 1700 : 1000;
  const steps = res ? (res.from < 0 ? 1 : res.to - res.from) : 3; return 500 + steps * 170 + (res?.hit?.length ? 1100 : 0) + (res?.to === HOME ? 600 : 0);
}
export const GAME = { id: 'ludo', min: 2, max: 4, modes: [2, 3, 4], mode: 4 };
export const VARIANTS = ['classic', 'quick'];
export const create = ({ n, rnd, rules }) => new Game({ n, rnd, quick: rules === 'quick' });
