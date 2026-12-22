// node src/engine.test.js — whole games between bots, checking the rules at every move
import { Game, think, applyMove, seeded, square, SAFE, HOME, viewFor, adopt } from './engine.js';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } };

let games = 0, moves = 0, hits = 0;
for (let s = 1; s <= 600; s++) {
  const n = 2 + (s % 3), rnd = seeded(s), g = new Game({ n, rnd, quick: s % 4 === 0 });
  for (let guard = 0; guard < 20000 && !g.over; guard++) {
    const p = g.turn, a = think(g, rnd);
    ok(!applyMove(g, (p + 1) % n, a), 'out of turn refused');
    if (a.t === 'move') {
      ok(!applyMove(g, p, { t: 'move', k: 7 }), 'no such token');
      const from = g.tokens[p][a.k], d = g.die, res = applyMove(g, p, a); ok(res, 'bot move legal'); moves++;
      ok(from < 0 ? res.to === 0 : res.to === from + d, 'moves by the die');
      for (const h of res.hit) { hits++; ok(g.tokens[h.p][h.k] === -1, 'captured token goes home'); ok(!SAFE.has(square(g.quads[h.p], h.from)), 'no capture on a safe square'); }
    } else {
      const res = applyMove(g, p, a); ok(res && res.die >= 1 && res.die <= 6, 'die 1..6');
      if (res.stuck) ok(g.turn !== p || g.n === 1, 'stuck passes the turn');
    }
    ok(g.tokens.every(ts => ts.every(t => t >= -1 && t <= HOME)), 'tokens on the board');
  }
  ok(g.over && g.tokens[g.winner].every(t => t === HOME), 'game ends with all four home');
  games++;
  const v = viewFor(g); ok(!('rnd' in v), 'no random state in view'); ok(adopt(v).tokens.length === n, 'adopt');
}
// exact count home, six rule
const g = new Game({ n: 2, rnd: seeded(1) }); g.turn = 0; g.tokens[0] = [54, -1, -1, -1];
ok(g.roll(0, 5).stuck, 'overshoot and yard without six: stuck'); g.turn = 0; g.phase = 'roll';
ok(g.roll(0, 2) && g.move(0, 0).to === HOME, 'exact roll home');
console.log(`OK ${games} games, ${moves} moves, ${hits} captures`);
