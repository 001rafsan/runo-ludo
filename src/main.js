import '@fontsource/arimo/latin-700.css';
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/hind-siliguri/bengali-500.css';
import '@fontsource/hind-siliguri/bengali-600.css';
import '@fontsource/hind-siliguri/latin-500.css';
import '@fontsource-variable/onest';
import '@fontsource-variable/anek-bangla';
import './style.css';
import './intro.css';
import './login.css';
import { Game, think, adopt, VARIANTS, GAME, COLORS, HOME } from './engine.js';
import { drawLogo, dieFace, LUDO } from './cards.js';
import { CAST, CHARS, faceUrl } from './characters.js';
import { createScene, L } from './scene.js';
import { createIntro } from './intro.js';
import { createLogin } from './login.js';
import { createRooms } from './rooms.js';
import * as net from './net.js';
import * as sfx from './sound.js';
import { createVoice } from './voice.js';
import { createVoiceUI } from './voiceui.js';
import { createAccount } from './account.js';
import { installGuard } from './guard.js';
import './extra.css';
installGuard();

document.body.classList.add('booted', 'menu-on'); // logo and 0% are on screen while the table is painted

const $ = id => document.getElementById(id), bn = x => String(x).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const KEY = 'runo-ludo', cfg = { mode: 4, speed: 1, sound: true, theme: 'arena', rules: 'classic', name: 'তুমি', char: 'shark', bots: {}, pic: null };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* first visit */ }
if (!CAST[cfg.char]) cfg.char = 'shark'; if (!GAME.modes.includes(+cfg.mode)) cfg.mode = GAME.mode; if (!VARIANTS.includes(cfg.rules)) cfg.rules = VARIANTS[0];
let rulesShown = null; // the rules page opens on the set being played, tabs flip between both
function rulesText(r = rulesShown || cfg.rules) { rulesShown = r; const d = $('d-rules'); d.dataset.r = r; d.querySelectorAll('.r-tabs button').forEach(b => b.classList.toggle('on', b.dataset.r === r)); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { note('ব্রাউজারে জায়গা কম, সেটিংস সেভ হয়নি'); } };
let noteT; const note = (t, ms = 3200) => { const e = $('note'); e.textContent = t; e.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => e.classList.remove('on'), ms); };

const COLOR_NAME = { r: 'লাল', g: 'সবুজ', y: 'হলুদ', b: 'নীল' };
let G, S, me = 0, run = 0, input = null, busy = true, toastT;
let table = []; // who sits where, by engine seat: { name, char, bot }
let online = null; // { queue, wake, due, turnMs } while playing over the network
const N = () => G?.n || cfg.mode;
const at = p => (p - me + N()) % N(); // engine seat -> screen seat; you are always 0
const seatEl = p => $('seats').children[at(p)], name = p => p === me ? (online ? table[p].name : cfg.name) : table[p].name;
const colorOf = p => COLORS[G.quads[p]], homeCount = p => G.tokens[p].filter(t => t === HOME).length;
const sleep = ms => new Promise(r => setTimeout(r, ms / (online ? online.queue.length > 1 ? 2.5 : 1 : cfg.speed)));
const botName = c => cfg.bots[c] || CAST[c].name;
const localTable = n => [{ name: cfg.name, char: cfg.char }, ...CHARS.filter(c => c !== cfg.char).slice(0, n - 1).map(c => ({ name: botName(c), char: c, bot: true }))];

function toast(t, ms = 2000) { $('toast').innerHTML = ''; $('toast').append(Object.assign(document.createElement('span'), { textContent: t })); $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); }
function burst(t, color = '#fff') { const b = $('burst'); b.textContent = t; b.style.color = color; b.style.fontSize = t.length > 9 ? L.tall ? '104px' : '120px' : ''; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
function emoImg(em, hd = false) {
  const hex = [...em].map(c => c.codePointAt(0).toString(16)).filter(h => h !== 'fe0f').join('-');
  const img = Object.assign(document.createElement('img'), { className: 'emo-img', alt: em, draggable: false, decoding: 'async',
    src: hd ? `https://cdn.jsdelivr.net/gh/iamcal/emoji-data@master/img-apple-160/${hex}.png` : `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/${hex}.png` });
  img.onerror = () => img.replaceWith(document.createTextNode(em)); return img;
}
function say(p, text, mood = '') { const e = seatEl(p).querySelector('.say'); if (mood === 'emo') e.replaceChildren(emoImg(text, true)); else e.textContent = text; e.className = 'say ' + mood; void e.offsetWidth; e.classList.add('go'); }

// ---- seats on screen
$('seats').append(...Array.from({ length: 7 }, (_, i) => { const d = document.createElement('div'); d.className = 'seat'; d.innerHTML = `${i ? '' : '<img alt="" hidden><video muted playsinline autoplay hidden></video>'}<div class="plate"><b></b><small>চালছে</small><u></u></div><i class="count wide"></i><div class="say"></div>`; return d; }));
function layout() { // after a resize or a change of table
  const st = document.documentElement.style; for (const k of ['W', 'H', 'cx', 'cy', 'k']) st.setProperty('--' + k, L[k]); st.setProperty('--raise', S.raised + 'px');
  document.body.classList.toggle('tall', L.tall); document.body.classList.toggle('small', L.small);
  [...$('seats').children].forEach((el, i) => {
    const s = S.slots[i]; el.hidden = !s || !G || i >= N(); if (!s) return; const w = Math.min(s.w, s.h * 1.05), x = s.x - w / 2, y = s.y - s.h, put = (q, X, Y) => { const e = el.querySelector(q); e.style.left = X - x + 'px'; e.style.top = Y - y + 'px'; };
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${s.h}px`; put('.plate', ...s.plate); put('.count', ...s.count);
    const b = el.querySelector('.say');
    if (i === 0) { b.style.top = '-22px'; b.style.left = w * .08 + 'px'; b.style.right = 'auto'; }
    else { b.style.top = Math.max(6 - y, s.h * .1) + 'px'; b.style.left = s.x < L.W * .62 ? w * .72 + 'px' : 'auto'; b.style.right = s.x < L.W * .62 ? 'auto' : w * .8 + 'px'; }
  });
}
function sit(players, mine) { table = players; me = mine; S.arrange(N()); const cast = []; players.forEach((q, p) => { cast[at(p)] = q.char; }); S.chars.seat(cast, S.slots); S.chars.calm(); layout(); paintPics(); }
const reseat = () => { const cast = []; table.forEach((q, p) => { cast[at(p)] = q.char; }); S.chars.seat(cast, S.slots); };
function resized() { fit(); if (!G) return; reseat(); layout(); paintPics(); S.board.sync(G, me, { instant: true }); }

// the dice button: shows the last throw, lights up when it is your turn to roll
const rollBtn = $('roll'), rollPic = rollBtn.querySelector('canvas');
function paintDie(v) { const g = rollPic.getContext('2d'); g.clearRect(0, 0, 120, 120); g.drawImage(dieFace(v || 6, 120), 0, 0); }
function hud() {
  G.tokens.forEach((ts, p) => {
    const el = seatEl(p); if (!el) return; const c = el.querySelector('.count'), on = G.turn === p && G.phase !== 'over'; el.hidden = false;
    c.textContent = `${bn(homeCount(p))}/৪`; c.title = 'ঘরে ওঠা গুটি'; c.classList.toggle('made', homeCount(p) > 0);
    el.style.setProperty('--pc', LUDO[colorOf(p)][0]);
    el.querySelector('.plate b').textContent = name(p);
    el.querySelector('.plate small').textContent = p === me ? (G.phase === 'move' && on ? 'গুটি বাছো' : on ? 'তোমার চাল' : COLOR_NAME[colorOf(p)]) : on ? 'চালছে' : COLOR_NAME[colorOf(p)]; el.classList.toggle('on', on);
  });
  const sc = $('score'); sc.hidden = false;
  sc.innerHTML = G.tokens.map((_, p) => `<span style="color:${LUDO[colorOf(p)][0]}">●</span> ${name(p)}: <b>${bn(homeCount(p))}</b>`).join(' · ');
  rollBtn.hidden = false; rollBtn.disabled = !(input && !busy && G.turn === me && G.phase === 'roll'); paintDie(G.die || G.last?.die);
  S.turn(G.phase === 'over' ? -1 : at(G.turn), 1); paintClock();
}
let localClock = null; const TURN_MS = 30_000; // nobody may think longer than this offline
function paintClock() { // time left for the current player
  const k = online || localClock; document.querySelectorAll('.plate u').forEach(u => { u.className = ''; }); if (!k?.due || G.phase === 'over' || k.queue.length) return;
  const left = k.due - performance.now(), u = seatEl(G.turn).querySelector('u'); if (left <= 0 || table[G.turn].bot) return;
  void u.offsetWidth; u.style.animationDuration = k.turnMs + 'ms'; u.style.animationDelay = Math.min(0, left - k.turnMs) + 'ms'; u.className = 'run';
}
let cancelAsk = null; // closes an open picker when the turn is taken away
async function redraw(opts) { hud(); await S.board.sync(G, me, opts); }

// ---- a game on this device, against bots
const SAVE_KEY = 'runo-ludo-saved';
function saveGame() { if (online || !G || menu.open) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ g: G.snapshot(), table, me, at: Date.now() })); } catch {} }
function clearSavedGame() { try { localStorage.removeItem(SAVE_KEY); } catch {} }
function loadSavedGame() {
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY)); if (!raw?.g?.tokens || !Array.isArray(raw.table)) return null;
    if (Date.now() - (raw.at || 0) > 86_400_000) { clearSavedGame(); return null; } return raw; } catch { return null; }
}
async function begin(live) { busy = true; S.board.clear(); S.chars.calm(); S.board.show(6); await redraw({ instant: true }); sfx.shuffle(); await sleep(400); }
async function round() {
  const id = ++run, live = () => id === run;
  await begin(live); if (!live()) return; saveGame();
  while (live() && G.phase !== 'over') {
    const p = G.turn, act = p === me ? await human(live) : await bot(p, live); if (!live()) return; if (!act) continue;
    await perform(p, act, live); if (!live()) return; saveGame();
  }
  if (live()) { saveGame(); await sleep(500); if (live()) ending(); }
}
async function human(live) {
  busy = false; let timer = 0;
  if (!online) { // the table plays for you when time runs out (online the server keeps this clock)
    localClock = { due: performance.now() + TURN_MS, turnMs: TURN_MS, queue: [] };
    timer = setTimeout(() => { if (!live()) return; note('সময় শেষ, তোমার হয়ে চাল দেওয়া হলো'); input?.(think(G)); }, TURN_MS);
  }
  try {
    const wait = new Promise(res => { input = res; cancelAsk = () => res(null); });
    if (G.phase === 'move') {
      const opts = G.movable(me); S.board.hilite(me, opts);
      if (opts.length === 1 || (opts.length && opts.every(k => G.tokens[me][k] === G.tokens[me][opts[0]]))) setTimeout(() => input?.({ t: 'move', k: opts[0] }), 450); // only one real choice: it moves by itself
    }
    hud(); const act = await wait; return act;
  } finally { input = null; cancelAsk = null; busy = true; clearTimeout(timer); localClock = null; S.board.hilite(me, []); rollBtn.disabled = true; }
}
async function bot(p, live) { hud(); await sleep(G.phase === 'roll' ? 550 : 380); while (live() && document.querySelector('dialog[open]')) await new Promise(r => setTimeout(r, 200)); return think(G); }
// Show one move: a local choice or an entry of the online log (e: the state after it, and what it showed)
async function perform(p, a, live, e) {
  if (a.t === 'roll') {
    let res; if (e) res = e.x; else res = G.roll(p); if (!res) { if (e) { G = adopt(e.s); await redraw(); } return; }
    sfx.shuffle(); S.chars.act(at(p), 'toss'); await S.board.roll(res.die, 650 / (online ? 1 : cfg.speed)); paintDie(res.die); sfx.tick(); if (e) G = adopt(e.s); if (!live()) return;
    if (res.die === 6 && !res.lost) say(p, 'ছক্কা!', 'joy');
    if (res.lost) { say(p, 'তিন ছক্কা!', 'cry'); S.chars.act(at(p), 'cry', 1.2); toast(`${name(p)}: পরপর তিন ছক্কা, চাল বাতিল`); await sleep(700); }
    else if (res.stuck) { say(p, 'চাল নেই'); await sleep(600); }
    hud(); await sleep(200); return;
  }
  if (a.t !== 'move') return;
  let res; if (e) { res = e.x; G = adopt(e.s); } else res = G.move(p, a.k);
  if (!res) { if (e) await redraw(); return; }
  sfx.card(); hud(); await S.board.sync(G, me); if (!live()) return;
  if (res.hit?.length) { burst('কাটা!', '#ffe51a'); sfx.special(); S.shake(.14); S.chars.act(at(p), 'joy', 1); res.hit.forEach(h => { S.chars.act(at(h.p), 'cry', 1.4); }); say(p, 'কেটে দিলাম!', 'joy'); await sleep(500); }
  if (res.to === HOME) { toast(`${name(p)}-এর একটা গুটি ঘরে উঠেছে!`); sfx.win?.(); await sleep(300); }
  if (res.again && !G.over) say(p, 'আবার চাল!');
}

// ---- a game over the network: the server's log decides, this device only shows it
async function onlineRound(fresh) {
  const id = ++run, live = () => id === run && !!online, next = () => new Promise(r => { online.wake = r; });
  if (fresh) await begin(live); else { busy = true; await redraw({ instant: true }); }
  while (live()) {
    if (!online.queue.length) {
      if (G.phase === 'over') { hud(); if (!$('d-end').open) { await sleep(600); if (live() && !online.queue.length) ending(); } if (live() && !online.queue.length) await next(); continue; }
      if (G.turn !== me) { busy = true; hud(); if (!online.queue.length) await next(); continue; }
      const act = await human(live); if (!live()) return; if (!act) continue;
      busy = true; hud(); if (!net.send({ t: 'act', a: act })) toast('সংযোগ নেই, আবার যুক্ত হচ্ছে…', 4000); if (!online.queue.length) await next(); continue;
    }
    const e = online.queue.shift(), { p, a } = e; if (a.t === 'again') continue;
    await perform(p, a, live, e);
  }
}
function feed(e) { if (!online) return; online.queue.push(e); const w = online.wake; online.wake = null; w?.(); cancelAsk?.(); }
const clockFrom = left => performance.now() + left;
net.on('start', async m => {
  run++; cancelAsk?.(); input = null; online = { queue: [], wake: null, due: clockFrom(m.left), turnMs: m.turnMs }; const mine = online;
  await started; if (login.open) { login.close(); while (login.open || menu.busy) await new Promise(r => setTimeout(r, 100)); }
  while (menu.open && menu.busy) await new Promise(r => setTimeout(r, 60));
  if (online !== mine) return; document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const go = () => { clearSavedGame(); G = adopt(m.s); S.setDeckStyle(m.rules); S.clear(); S.board.clear(); sit(m.seats, m.me); onlineRound(m.fresh); };
  if (menu.open) { arrive = go; if (!await menu.play(m.seats.length)) go(); } else go();
});
net.on('act', m => { if (!online || !m.s) return; online.due = clockFrom(m.left); feed({ p: m.p, a: m.a, s: m.s, x: m.x }); });
net.on('no', () => feed({ p: me, a: { t: 'again' } }));
net.on('seat', m => { if (online && table[m.p]) { note(`${table[m.p].name} চলে গেছে, তার জায়গায় বট খেলছে`); table[m.p].bot = true; } });
net.on('room', m => { if (online) table.forEach((q, p) => { const x = m.players.find(y => y.uid && y.uid === q.uid); seatEl(p)?.classList.toggle('away', !!x && !x.on); }); });
net.on('down', () => { if (online) toast('সংযোগ গেছে, আবার যুক্ত হচ্ছে…', 60000); });
net.on('me', () => { if (online) setTimeout(() => { if (online && !rooms.room) { note('খেলাটা আর চলছে না'); toMenu(); } else $('toast').classList.remove('on'); }, 1500); label(); });
net.on('elsewhere', () => { note('অন্য ট্যাবে বা ফোনে এই অ্যাকাউন্ট খোলা হয়েছে'); if (online) toMenu(); });

// ---- your moves
const canRoll = () => input && !busy && G?.turn === me && G.phase === 'roll';
function rollNow() { if (!canRoll()) return; const done = input; input = null; done({ t: 'roll' }); }
function moveToken(k) {
  if (!input || busy || G.phase !== 'move' || G.turn !== me) return;
  if (!G.movable(me).includes(k)) { sfx.no(); return toast(G.tokens[me][k] < 0 ? (G.quick ? '১ বা ৬ না উঠলে গুটি বের হয় না' : '৬ না উঠলে গুটি বের হয় না') : 'এই গুটি এতো ঘর যেতে পারবে না', 1500); }
  const done = input; input = null; done({ t: 'move', k });
}
rollBtn.onclick = rollNow;

function ending() {
  const w = G.winner, won = w === me, host = !online || rooms.host;
  if (!online && G.over) net.send({ t: 'solo', won });
  (won ? sfx.win : sfx.lose)(); S.chars.act(at(w), 'joy', 5); G.tokens.forEach((_, p) => { if (p !== w) S.chars.act(at(p), 'cry', 2.5); }); say(w, 'জিতে গেছি!', 'joy');
  $('d-end').querySelector('h2').textContent = won ? 'তুমি জিতেছো!' : `${name(w)} জিতেছে!`;
  const order = G.tokens.map((ts, p) => [ts.reduce((a, t) => a + Math.max(0, t + 1), 0), p]).sort((a, b) => (b[1] === w) - (a[1] === w) || b[0] - a[0]);
  $('rows').replaceChildren(...order.map(([, p]) => {
    const r = document.createElement('div'), i = document.createElement('i'); r.className = 'row' + (p === w ? ' win' : ''); i.className = 'face'; i.style.backgroundImage = `url(${faceUrl(table[p].char)})`;
    const who = Object.assign(document.createElement('span'), { textContent: name(p) }); who.append(Object.assign(document.createElement('small'), { className: 'sub', textContent: `  ${COLOR_NAME[colorOf(p)]}` }));
    r.append(i, who, Object.assign(document.createElement('span'), { textContent: `${bn(homeCount(p))}/৪ ঘরে` })); return r;
  }));
  $('goal').textContent = `চারটি গুটি সবার আগে ঘরে তুলেছে ${won ? 'তুমি' : name(w)}।`;
  $('next').disabled = !host; $('next').textContent = !host ? 'হোস্ট আবার শুরু করবে' : 'আবার খেলি'; $('d-end').showModal();
}
$('d-end').oncancel = e => e.preventDefault();
$('next').onclick = () => { if (online) return net.send({ t: 'next' }); $('d-end').close(); newGame(cfg.mode); };
$('end-menu').onclick = () => { if (online) rooms.leave(); clearSavedGame(); toMenu(); };
function newGame(mode = cfg.mode) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); cancelAsk?.(); input = null; clearSavedGame(); S.setDeckStyle(cfg.rules); G = new Game({ n: +mode, quick: cfg.rules === 'quick' }); S.board.clear(); sit(localTable(+mode), 0); round(); }
function resumeGame(saved) {
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); cancelAsk?.(); input = null;
  G = Game.fromSnapshot(saved.g); cfg.mode = G.n; cfg.rules = G.quick ? 'quick' : 'classic'; save();
  S.setDeckStyle(cfg.rules); S.board.clear(); sit(saved.table, saved.me || 0); round();
}

// ---- pointer, touch and keyboard
const gl = $('gl'), playing = () => G && !menu.open && !login.open;
const fit = () => { const st = document.documentElement.style; for (const k of ['W', 'H', 'cx', 'cy', 'k']) st.setProperty('--' + k, L[k]); };
gl.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') S?.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (!G || busy || G.phase !== 'move') return; gl.style.cursor = S.board.pick(e.clientX, e.clientY, me) >= 0 ? 'pointer' : ''; });
gl.addEventListener('pointerdown', e => {
  if (!playing() || busy || !input) return;
  if (G.phase === 'roll' && G.turn === me) return rollNow(); // a tap anywhere on the table rolls
  const k = S.board.pick(e.clientX, e.clientY, me); if (k >= 0) moveToken(k);
});
addEventListener('pointerdown', sfx.unlock); addEventListener('keydown', sfx.unlock);
addEventListener('keydown', e => {
  if (!playing() || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea') || e.target.closest?.('button,.target') && (e.key === 'Enter' || e.key === ' ')) return;
  const k = e.key.toLowerCase();
  if (k === 'enter' || k === ' ') { e.preventDefault(); rollNow(); }
  else if ('1234'.includes(k) && k.length === 1) moveToken(+k - 1);
  else if (k === 'escape') goBack();
});

// ---- in-game emoji & text chat (Apple-style emojis)
const EMOJIS = ['😂', '😀', '😍', '🥶', '🥴', '🥺', '💩', '😈', '🤡', '💀', '👺', '😡', '😱', '😭', '👻'];
const chatBar = $('chat-bar'), chatToggle = $('chat-toggle'), emoTray = $('emo-tray'), emoBtn = $('chat-emo'), chatIn = $('chat-in');
emoBtn.replaceChildren(emoImg('😀'));
let chatHideT = null;
function setChatOpen(open) {
  clearTimeout(chatHideT);
  chatBar.classList.toggle('up', !open);
  chatToggle.setAttribute('aria-expanded', String(open));
  if (!open) { emoTray.hidden = true; emoBtn.setAttribute('aria-expanded', 'false'); }
}
function autoCloseChat() {
  clearTimeout(chatHideT);
  chatHideT = setTimeout(() => { if (document.activeElement !== chatIn && emoTray.hidden) setChatOpen(false); }, 650);
}
chatToggle.onclick = e => { e.stopPropagation(); setChatOpen(true); };
function showChat(p, { emoji, text }) {
  if (!G || p < 0 || p >= N()) return;
  say(p, emoji || text, emoji ? 'emo' : '');
  sfx.tick();
  if (emoji) S.chars.act(at(p), ['😭', '💀', '😱', '🥶', '🥺', '😡'].includes(emoji) ? 'cry' : 'joy', 1.4);
  else S.chars.act(at(p), 'toss');
}
function sendChat(payload) {
  if (online) net.send({ t: 'chat', ...payload });
  else showChat(me, payload);
  autoCloseChat();
}
emoTray.replaceChildren(...EMOJIS.map(em => {
  const b = Object.assign(document.createElement('button'), {
    type: 'button', title: em, ariaLabel: em,
    onclick: () => { emoTray.hidden = true; emoBtn.setAttribute('aria-expanded', 'false'); sendChat({ emoji: em }); },
  });
  b.append(emoImg(em));
  return b;
}));
emoBtn.onclick = e => { e.stopPropagation(); clearTimeout(chatHideT); setChatOpen(true); emoTray.hidden = !emoTray.hidden; emoBtn.setAttribute('aria-expanded', String(!emoTray.hidden)); };
document.addEventListener('pointerdown', e => {
  if (!e.target.closest?.('#chat-bar')) {
    if (!emoTray.hidden) { emoTray.hidden = true; emoBtn.setAttribute('aria-expanded', 'false'); }
    if (!chatBar.classList.contains('up')) setChatOpen(false);
  }
});
$('chat-form').onsubmit = e => {
  e.preventDefault(); const text = chatIn.value.trim(); if (!text) return;
  chatIn.value = ''; chatIn.blur(); sendChat({ text });
};
net.on('chat', m => {
  const p = m.p >= 0 ? m.p : table.findIndex(x => x.uid && x.uid === m.uid);
  if (p >= 0) showChat(p, m);
});

// ---- settings, photo, webcam
let stream = null;
function paintPics() { const [img, vid] = $('seats').children[0].querySelectorAll('img, video'); if (cfg.pic) img.src = cfg.pic; img.hidden = !cfg.pic || !!stream; vid.hidden = !stream; S.chars.hide(0, !!cfg.pic || !!stream); }
function people() {
  const mine = document.createElement('div'); mine.className = 'person'; const btn = (t, f) => Object.assign(document.createElement('button'), { textContent: t, onclick: f });
  mine.append(Object.assign(document.createElement('img'), { src: cfg.pic || faceUrl(cfg.char), alt: '' }), Object.assign(document.createElement('b'), { textContent: cfg.name }), btn('ছবি দাও', () => $('file').click())); if (cfg.pic) mine.append(btn('সরাও', () => { cfg.pic = null; save(); paintPics(); people(); label(); }));
  $('people').replaceChildren(mine, ...CHARS.filter(c => c !== cfg.char).map(c => { const d = document.createElement('div'); d.className = 'person'; const inp = Object.assign(document.createElement('input'), { value: botName(c), maxLength: 14, ariaLabel: 'বটের নাম' }); inp.onchange = () => { cfg.bots[c] = inp.value.trim() || CAST[c].name; inp.value = cfg.bots[c]; save(); }; d.append(Object.assign(document.createElement('img'), { src: faceUrl(c), alt: '' }), inp); return d; }));
}
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const b = await createImageBitmap(f), s = Math.min(1, 480 / Math.min(b.width, b.height)), k = Object.assign(document.createElement('canvas'), { width: b.width * s, height: b.height * s }); k.getContext('2d').drawImage(b, 0, 0, k.width, k.height); cfg.pic = k.toDataURL('image/jpeg', .85); save(); paintPics(); people(); label(); } catch { note('ছবিটি খোলা গেল না'); }
};
function themes() { document.querySelectorAll('#themes button').forEach(b => { const on = b.dataset.theme === (S?.theme || cfg.theme); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
function settings() { themes(); $('s-vol').value = Math.round((+(localStorage.getItem('runo-vol') ?? 1)) * 100); $('s-vol-v').textContent = $('s-vol').value + '%'; $('s-speed').value = cfg.speed; $('s-sound').checked = cfg.sound; $('s-cam').checked = !!stream; $('d-set').classList.toggle('net', !!online); people(); $('d-set').showModal(); }
$('gear').onclick = settings; $('s-close').onclick = $('s-back').onclick = () => $('d-set').close();
document.querySelectorAll('#themes button').forEach(b => { b.onclick = () => { cfg.theme = b.dataset.theme; save(); S.setTheme(cfg.theme); themes(); sfx.tick?.(); }; });
$('s-vol').oninput = e => { $('s-vol-v').textContent = e.target.value + '%'; try { localStorage.setItem('runo-vol', e.target.value / 100); } catch {} sfx.volume(e.target.value / 100); voice.setVolume(e.target.value / 100); talk.paint(); };
$('s-new').onclick = () => newGame(cfg.mode);
$('s-speed').onchange = e => { cfg.speed = +e.target.value; if (!online) S.setSpeed(cfg.speed); save(); };
$('s-sound').onchange = e => { cfg.sound = e.target.checked; sfx.mute(!cfg.sound); save(); };
$('s-cam').onchange = async e => {
  const v = $('seats').querySelector('video'); if (!e.target.checked) { stream?.getTracks().forEach(t => t.stop()); stream = null; return paintPics(); }
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 640 } }); v.srcObject = stream; paintPics(); } catch { e.target.checked = false; note('ওয়েবক্যাম চালু করা গেল না'); }
};

net.connect(() => ({ name: cfg.name === 'তুমি' ? '' : cfg.name, char: cfg.char }));

// ---- start
$('cog').setAttribute('d', Array.from({ length: 32 }, (_, i) => { const a = (i + .5) / 32 * Math.PI * 2, r = i % 4 < 2 ? 45 : 34; return `${i ? 'L' : 'M'}${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; }).join('') + 'Z');
await Promise.all(['700 80px Arimo', '400 80px "Lilita One"', '700 40px Rajdhani', '300 80px "General Sans"'].map(f => document.fonts.load(f)));
{ const g = $('logo').getContext('2d'); g.translate(330, 205); g.scale(1.72, 1.72); drawLogo(g); }
sfx.mute(!cfg.sound); S = createScene(gl); S.setSpeed(cfg.speed); S.setTheme(cfg.theme); S.setDeckStyle(cfg.rules);
// Firebase loads in its own chunk once the table exists, so the first paint never waits for it
import('./firebase.js').then(m => m.fbWatch(profile => { if (profile) { cfg.name = profile.name; cfg.char = profile.char; save(); net.setFirebaseAuth(profile); } })).catch(() => {});

// ---- menu
let played = 0, arrive = null, ready; const started = new Promise(r => { ready = r; });
function stopGame() { run++; busy = true; online = null; $('score').hidden = true; $('roll').hidden = true; cancelAsk?.(); input = null; S.setSpeed(cfg.speed); $('toast').classList.remove('on'); document.querySelectorAll('dialog[open]').forEach(d => d.close()); }
// A dealt table with no player's hand, seen through the menu's portal
function preview(mode) { S.setDeckStyle(cfg.rules); G = new Game({ n: +mode, quick: cfg.rules === 'quick' }); S.clear(); S.board.clear(); S.look(0, 0); sit(localTable(+mode), 0); S.turn(-1, 1); $('score').hidden = true; $('roll').hidden = true; S.board.sync(G, 0, { instant: true }); }
const menu = createIntro({ S, mode: cfg.mode, rules: cfg.rules, news: () => net.net.cfg.news, onRules: r => { cfg.rules = r; save(); S.setDeckStyle(r); rulesText(); }, sound: sfx, preview, onMenu: stopGame, names: () => localTable(4).map(x => x.name),
  onPlay: n => { if (!arrive) { cfg.mode = n; save(); } }, onLogin: () => login.enter(),
  onArrive: n => { history.pushState({ in: 1 }, ''); S.shake(.45); if (arrive) { const f = arrive; arrive = null; S.setSpeed(1); f(); } else newGame(n); } });
const login = createLogin({ S, sound: sfx, note, local: () => cfg, onClose: () => menu.home(), onChange: m => { cfg.name = m.name; cfg.char = m.char; save(); label(); } });
const rooms = createRooms({ note, sound: sfx, size: () => menu.size, rules: () => cfg.rules, min: 2, stepper: { key: 'size', list: GAME.modes, label: n => `${n} জন` } });
const voice = createVoice({ net: net.net, on: net.on, send: net.send, note, onChange: () => { talk?.paint(); roomMic(); } });
const talk = createVoiceUI({ voice, sound: sfx, note, online: () => !!rooms.room });
function roomMic() { const b = $('room-mic'); b.classList.toggle('on', voice.mic); b.innerHTML = voice.mic ? '<svg viewBox="0 0 24 24"><path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M15 9.5v-3a3 3 0 0 0-5.6-1.5M9 9v2.5a3 3 0 0 0 4.6 2.5M6 11a6 6 0 0 0 9.5 4.9M12 17v3.5M4 4l16 16"/></svg>'; b.setAttribute('aria-label', voice.mic ? 'মাইক বন্ধ করো' : 'মাইক চালু করো'); }
$('room-mic').onclick = () => voice.toggleMic(); roomMic();
function clearProfile() { cfg.name = 'তুমি'; cfg.char = 'shark'; cfg.pic = null; save(); paintPics(); label(); if (menu.open && !menu.busy) menu.refresh(); }
const account = createAccount({ note, sound: sfx, net, onEdit: () => openLogin(), onRules: () => $('d-rules').showModal(), onTheme: () => settings(), onLogout: clearProfile, onClose: done => menu.home(done) });
async function openLogin() {
  await login.warm();
  if (menu.open) { history.pushState({ in: 1 }, ''); menu.visit(login.world); }
  else { S.world(login.world); document.body.classList.add('login-on'); login.enter(); }
}
function profile() {
  if (net.net.me?.user) { history.pushState({ in: 1 }, ''); menu.visit(null, () => account.open(), () => account.peek()); }
  else openLogin();
}
// the phone menu: one sheet with everything the top bar has on a wide screen
let sheetClosing = false;
function closeSheet(after) {
  const d = $('d-sheet'); if (!d.open || sheetClosing) return;
  sheetClosing = true; d.classList.add('closing');
  setTimeout(() => { d.classList.remove('closing'); if (d.open) d.close(); sheetClosing = false; after?.(); }, 290);
}
function sheet() {
  const d = $('d-sheet'); if (d.open || sheetClosing) return;
  const item = (icon, text, f, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sh-item ' + cls; b.innerHTML = `<svg viewBox="0 0 24 24">${icon}</svg><span></span>`; b.querySelector('span').textContent = text; b.onclick = () => closeSheet(f); return b; };
  const me = net.net.me;
  $('sheet-list').replaceChildren(
    item('<path d="M7 4.5v15l12-7.5z"/>', 'টেবিলে খেলো', () => $('portal').click(), 'hot'),
    item('<path d="M12 5v14M5 12h14"/>', rooms.room ? 'আমার রুম' : 'রুম তৈরি', () => rooms.create()),
    item('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M11 8l4 4-4 4"/>', 'জয়েন রুম', () => rooms.join()),
    item('<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/>', me?.user ? `প্রোফাইল · ${me.name}` : 'লগ ইন / প্রোফাইল', profile),
    item('<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>', 'নিয়ম', () => $('d-rules').showModal()),
    item('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>', 'সেটিংস ও থিম', settings),
    item('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>', cfg.sound ? 'শব্দ বন্ধ করো' : 'শব্দ চালু করো', () => $('m-sound').click()),
    item('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 'ফুল স্ক্রিন', () => $('m-full').click()),
    ...(installAsk && !standalone() ? [item('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 'অ্যাপ ইনস্টল করো', () => $('s-install').click())] : []),
    ...(me?.admin ? [item('<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/>', 'অ্যাডমিন প্যানেল', () => { location.href = import.meta.env.BASE_URL + 'admin/'; }, 'admin')] : []));
  d.classList.remove('closing'); d.showModal();
}
$('m-menu').onclick = sheet; $('sh-x').onclick = () => closeSheet();
$('d-sheet').oncancel = e => { e.preventDefault(); closeSheet(); };
$('d-sheet').addEventListener('click', e => { if (e.target === $('d-sheet')) closeSheet(); }); // tap outside closes
function toMenu() { if (menu.open) return; online = null; clearSavedGame(); menu.back(); }
function goBack() { if (account.open_) return account.close(); if (login.open) return login.close(); if (!playing()) return; if (online) $('d-leave').showModal(); else toMenu(); }
$('l-stay').onclick = () => $('d-leave').close(); $('l-go').onclick = () => { $('d-leave').close(); rooms.leave(); toMenu(); };
$('back').onclick = goBack;
let leaving = 0; // the phone's own back button: close what is open, step back, and only leave the site on a second press
addEventListener('popstate', () => {
  const d = [...document.querySelectorAll('dialog[open]')].pop();
  if (d && d.id !== 'd-end') { d.id === 'd-sheet' ? closeSheet() : d.close(); history.pushState({ in: 1 }, ''); return; }
  if (account.open_ || login.open || playing()) { if (online) history.pushState({ in: 1 }, ''); goBack(); return; }
  if (performance.now() - leaving > 2500) { leaving = performance.now(); history.pushState({ menu: 1 }, ''); note('বের হতে আবার Back চাপো'); } else history.back();
});
function label() {
  const signedIn = !!net.net.me?.user;
  $('m-name').textContent = signedIn ? net.net.me.name : cfg.name === 'তুমি' ? 'লগ ইন' : cfg.name;
  const av = $('m-who').querySelector('i'), src = cfg.pic || (signedIn || cfg.name !== 'তুমি' ? faceUrl(cfg.char) : '');
  av.style.backgroundImage = src ? `url("${src}")` : '';
  av.classList.toggle('has-avatar', !!src);
  av.classList.toggle('has-char', !cfg.pic && !!src);
  $('m-sound').classList.toggle('muted', !cfg.sound);
  $('m-sound').setAttribute('aria-label', cfg.sound ? 'শব্দ বন্ধ করো' : 'শব্দ চালু করো');
}
$('m-play').onclick = $('m-home').onclick = () => $('portal').click();
$('m-create').onclick = $('b-create').onclick = () => rooms.create(); $('m-join').onclick = $('b-join').onclick = () => rooms.join();
$('m-rules').onclick = $('s-rules').onclick = () => { $('d-set').close(); $('d-rules').showModal(); }; $('r-close').onclick = $('r-back').onclick = () => $('d-rules').close(); $('d-rules').querySelectorAll('.r-tabs button').forEach(b => { b.onclick = () => rulesText(b.dataset.r); }); $('d-rules').addEventListener('close', () => { rulesShown = null; rulesText(cfg.rules); }); rulesText();
$('m-set').onclick = settings; $('m-who').onclick = profile;
$('m-sound').onclick = () => { cfg.sound = !cfg.sound; sfx.mute(!cfg.sound); save(); label(); sfx.uno(); };
$('m-full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); };
$('s-menu').onclick = () => { $('d-set').close(); goBack(); };
$('d-set').addEventListener('close', () => { label(); if (menu.open && !menu.busy) menu.refresh(); });
net.on('me', m => { if (m.user) { cfg.name = m.name; cfg.char = m.char; save(); } label(); if (menu.open && !menu.busy && m.user) menu.refresh(); });
net.on('logout', clearProfile);
if (net.net.me?.user) { cfg.name = net.net.me.name; cfg.char = net.net.me.char; save(); }
net.on('room', () => $('m-create').closest('.capsule').classList.add('live')); for (const t of ['left', 'closed', 'down']) net.on(t, () => $('m-create').closest('.capsule').classList.remove('live'));
net.on('news', m => { if (m.text) note('📣 ' + m.text, 6000); });
net.on('cfg', m => { menu.chip(); document.body.classList.toggle('maint', !!m.maintenance); }); // server news takes the chip; without news it names the mode
net.on('banned', () => note('তোমার অ্যাকাউন্ট বন্ধ করা হয়েছে, গেস্ট হিসেবে খেলছো'));
let sizing; addEventListener('resize', () => { fit(); clearTimeout(sizing); sizing = setTimeout(resized, 60); });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); else if (online) net.send({ t: 'ping' }); });
addEventListener('pagehide', saveGame);
net.on('woke', () => { if (online) { stopGame?.(); menu.back(); note('৫ মিনিটের বেশি বাইরে ছিলে, তাই অনলাইন খেলা থেকে বের করে দেওয়া হয়েছে'); } });
fit(); label();
if (import.meta.env.DEV) window.__game = { get G() { return G; }, get me() { return me; }, get busy() { return busy || menu.open; }, get online() { return online; }, S, L, menu, login, rooms, net, think };
await menu.preload(p => S.prewarm(p)); // audio starts suspended; the first click resumes it
// Every page has its own address: /play, /login, /profile, /rules, /settings, /room, /join. The bar follows what is on screen.
const DIALOG_PATH = { 'd-rules': '/rules', 'd-set': '/settings', 'd-voice': '/voice', 'd-leave': '/play' };
function pagePath() {
  const d = [...document.querySelectorAll('dialog[open]')].map(x => x.id === 'd-room' ? (rooms.view === 'join' ? '/join' : '/room') : DIALOG_PATH[x.id]).filter(Boolean).pop();
  return d || (account.open_ ? '/profile' : login.open ? '/login' : !menu.open ? '/play' : '/');
}
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
const fullPath = p => (p === '/' ? (BASE || '') + '/' : BASE + p);
function syncUrl() { const p = fullPath(pagePath()); if (location.pathname !== p) history.replaceState(history.state, '', p + location.search); }
const rawPath = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname;
const opening = rawPath.replace(/\/+$/, '') || '/';
ready(); setTimeout(() => login.warm(), 400); history.replaceState(null, '', fullPath('/') + location.search); history.pushState({ menu: 1 }, '');
setInterval(syncUrl, 250); addEventListener('popstate', () => setTimeout(syncUrl, 0));
async function enterPlay() {
  const saved = loadSavedGame();
  if (saved) {
    arrive = () => resumeGame(saved);
    if (!(await menu.play(saved.g.n))) resumeGame(saved);
    return;
  }
  // If refreshing an online game, give the WebSocket reconnect a brief moment to resume the room first
  for (let i = 0; i < 12 && !online; i++) await new Promise(r => setTimeout(r, 70));
  if (!online && menu.open) menu.play();
}
({ '/play': enterPlay, '/login': openLogin, '/profile': profile, '/rules': () => $('d-rules').showModal(), '/settings': settings, '/join': () => online_(() => rooms.join()), '/room': () => online_(() => rooms.create()) })[opening]?.();
async function online_(f) { for (let i = 0; i < 40 && !net.net.up; i++) await new Promise(r => setTimeout(r, 100)); f(); }
{ const code = new URLSearchParams(location.search).get('room'); if (code) { history.replaceState(null, '', location.pathname); if (!rooms.room) { for (let i = 0; i < 30 && !net.net.up; i++) await new Promise(r => setTimeout(r, 100)); rooms.join(code); } } else if (rooms.room && !online) rooms.lobby(); }
// ---- the app: install button, and the offline worker (only in the built site; the dev server reloads by itself)
let installAsk = null; const native = !!window.Capacitor?.isNativePlatform?.(), standalone = () => native || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installRow() { $('s-install-row').hidden = standalone() || (!installAsk && !ios); if (ios && !installAsk) { $('s-install').hidden = true; $('s-install-hint').textContent = 'Safari-তে শেয়ার বোতাম চাপো, তারপর "Add to Home Screen"'; } }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installAsk = e; installRow(); });
addEventListener('appinstalled', () => { installAsk = null; installRow(); note('RUNO লুডু অ্যাপ ইনস্টল হয়েছে'); });
$('s-install').onclick = async () => { if (!installAsk) return; installAsk.prompt(); await installAsk.userChoice.catch(() => {}); installAsk = null; installRow(); };
installRow();
if (import.meta.env.PROD && !(native && location.hostname === 'localhost') && 'serviceWorker' in navigator) navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL }).then(() => navigator.serviceWorker.ready).then(r => r.active?.postMessage({ cache: performance.getEntriesByType('resource').map(e => e.name) })).catch(() => {});
// a touch shows the rising wave on buttons, the same as a mouse hover
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const b = e.target.closest?.('button'); if (!b) return; b.classList.add('tap'); setTimeout(() => b.classList.remove('tap'), 650); }, { passive: true });

// a new version pushed to GitHub reaches everyone by itself: the page checks now and then and reloads at a calm
// moment (on the menu, nothing open), never in the middle of a game
if (import.meta.env.PROD) {
  let fresh = false;
  const calm = () => menu.open && !document.querySelector('dialog[open]') && !online;
  const check = async () => {
    if (!fresh) try { const v = await (await fetch(import.meta.env.BASE_URL + 'version.json?t=' + Date.now(), { cache: 'no-store' })).json(); fresh = !!v.b && v.b !== __BUILD__; } catch {}
    if (fresh && calm()) location.reload();
  };
  setInterval(check, 3 * 60_000); setInterval(() => { if (fresh && calm()) location.reload(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
