(() => {
'use strict';

const CFG = window.GAME_CONFIG;
const $ = id => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TAU = Math.PI * 2;
const INK = '#1d2645', PAPER = '#fffdf7', RED = '#e2363f';
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const pickOne = list => list[Math.floor(Math.random() * list.length)];
const blob = (g, ...circles) => { for (const [x, y, r] of circles) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } };
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Deals lines like a deck of cards, so jokes don't repeat until all were told.
const decks = {};
function line(kind, player) {
  const own = player && CFG.personal[player.key];
  if (own && own.length && kind !== 'caught' && Math.random() < 0.5) return pickOne(own);
  if (!decks[kind] || !decks[kind].length) decks[kind] = shuffle(CFG[kind]);
  return decks[kind].pop();
}

/* =====================================================================
   Photos: read whatever is in players/ and catcher/
   ===================================================================== */
const IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;

async function listImages(dir) {
  // On GitHub Pages, folders.json is generated from the folders at publish time.
  try {
    const res = await fetch('folders.json', { cache: 'no-cache' });
    const { files } = await res.json();
    return files
      .filter(p => p.startsWith(`/${dir}/`) && p.split('/').length === 3 && IMAGE.test(p))
      .map(p => p.slice(1).split('/').map(encodeURIComponent).join('/'));
  } catch { /* not on Pages */ }
  // On a plain local server (python3 -m http.server), read its directory listing.
  try {
    const html = await (await fetch(`${dir}/`)).text();
    const links = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href]');
    return [...links].map(a => a.getAttribute('href')).filter(h => IMAGE.test(h)).map(h => `${dir}/${h.split('/').pop()}`);
  } catch { return []; }
}

const FACE = 256;

// A round portrait with a white edge, for photos that still have a background.
function bakeFace(paint) {
  const c = makeCanvas(FACE, FACE), g = c.getContext('2d');
  g.save();
  g.beginPath(); g.arc(FACE / 2, FACE / 2, FACE / 2 - 10, 0, TAU); g.clip();
  paint(g);
  g.restore();
  g.lineWidth = 13; g.strokeStyle = '#fff';
  g.beginPath(); g.arc(FACE / 2, FACE / 2, FACE / 2 - 11, 0, TAU); g.stroke();
  g.lineWidth = 5; g.strokeStyle = INK;
  g.beginPath(); g.arc(FACE / 2, FACE / 2, FACE / 2 - 3, 0, TAU); g.stroke();
  return c;
}

// A photo with a transparent background is used whole, trimmed to the person.
// Returns null for ordinary photos.
function bakeCutout(img, w, h) {
  const k = Math.min(1, 480 / Math.max(w, h)), c = makeCanvas(Math.round(w * k), Math.round(h * k));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, c.width, c.height);
  const a = g.getImageData(0, 0, c.width, c.height).data;
  let clear = 0, l = c.width, r = 0, t = c.height, b = 0;
  for (let y = 0, i = 3; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    if (a[i] < 40) { clear++; continue; }
    if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
  }
  if (clear < c.width * c.height * 0.06 || r <= l) return null;
  // where the top of the head is, so the antennae grow out of it
  let sum = 0, n = 0;
  for (let y = t; y < t + (b - t) * 0.1; y++) for (let x = l; x <= r; x++) if (a[(y * c.width + x) * 4 + 3] > 40) { sum += x - l; n++; }
  const out = makeCanvas(r - l + 1, b - t + 1);
  out.getContext('2d').drawImage(c, -l, -t);
  return { canvas: out, top: sum / n / out.width - 0.5 };
}

// Draws a person centred on 0,0. Cut-outs keep their shape and get the same
// area as each other, so nobody ends up tiny.
const CUTOUT = 92;
function sizeOf(p) {
  if (!p.cutout) return { w: 68, h: 68 };
  const k = CUTOUT / Math.sqrt(p.face.width * p.face.height);
  return { w: p.face.width * k, h: p.face.height * k };
}

async function loadPhoto(url) {
  const img = new Image();
  img.src = url;
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
  } catch {
    console.warn('Could not open image, skipping it:', url);
    return null;
  }
  const w = img.naturalWidth, h = img.naturalHeight;
  const key = decodeURIComponent(url.split('/').pop()).replace(/\.[^.]+$/, ''), name = prettyName(key);
  const cut = bakeCutout(img, w, h);
  if (cut) return { key, name, face: cut.canvas, top: cut.top, cutout: true };
  const k = Math.max(FACE / w, FACE / h);
  const dx = (FACE - w * k) / 2, dy = (FACE - h * k) * 0.3; // faces sit in the upper part of tall photos
  return { key, name, face: bakeFace(g => g.drawImage(img, dx, dy, w * k, h * k)) };
}

const prettyName = key => key.replace(/[-_]+/g, ' ').trim().replace(/(^|\s)\S/g, m => m.toUpperCase());

/* ---- Drawn stand-ins, used while the folders are empty ---- */
const STAND_INS = [
  { name: 'Wizard', skin: '#f2c9a5', hair: '#dfe3ee', bg: '#6a55d8', hat: 'wizard', beard: true },
  { name: 'Barbarian', skin: '#d99a6c', hair: '#c2451e', bg: '#f0b429', hat: 'horns', beard: true },
  { name: 'Rogue', skin: '#8d5a3b', hair: '#26202b', bg: '#4fae7b', hat: 'hood' },
  { name: 'Bard', skin: '#f5d3b8', hair: '#e8a13a', bg: '#e86a9a', hat: 'feather' },
  { name: 'Cleric', skin: '#6f4530', hair: '#1c1720', bg: '#8ecbe8', hat: 'halo' },
];

function paintStandIn(g, o) {
  const oval = (x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const poly = (fill, ...p) => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
  g.fillStyle = o.bg; g.fillRect(0, 0, FACE, FACE);
  if (o.hat === 'halo') { g.strokeStyle = '#ffe27a'; g.lineWidth = 12; g.beginPath(); g.ellipse(128, 46, 52, 14, 0, 0, TAU); g.stroke(); }
  if (o.hat === 'horns') { poly('#f7efdc', [62, 92], [18, 74], [22, 20], [40, 54], [86, 70]); poly('#f7efdc', [194, 92], [238, 74], [234, 20], [216, 54], [170, 70]); }
  if (o.hat === 'hood') oval(128, 140, 98, 112, '#23402f');
  oval(128, 126, 76, 82, o.hair);
  g.fillStyle = o.skin; g.fillRect(100, 190, 56, 70);
  oval(128, 146, 66, 74, o.skin);
  if (o.beard) { g.fillStyle = o.hair; g.beginPath(); g.moveTo(62, 146); g.quadraticCurveTo(84, 186, 128, 168); g.quadraticCurveTo(172, 186, 194, 146); g.quadraticCurveTo(196, 236, 128, 252); g.quadraticCurveTo(60, 236, 62, 146); g.fill(); }
  if (o.hat === 'hood') { g.fillStyle = '#2f5a41'; g.beginPath(); g.moveTo(40, 150); g.quadraticCurveTo(50, 34, 128, 30); g.quadraticCurveTo(206, 34, 216, 150); g.quadraticCurveTo(186, 88, 128, 88); g.quadraticCurveTo(70, 88, 40, 150); g.fill(); }
  else { g.fillStyle = o.hair; g.beginPath(); g.moveTo(58, 128); g.quadraticCurveTo(66, 58, 128, 60); g.quadraticCurveTo(190, 58, 198, 128); g.quadraticCurveTo(168, 92, 122, 100); g.quadraticCurveTo(80, 102, 58, 128); g.fill(); }
  for (const x of [102, 154]) { oval(x, 142, 14, 16, '#fff'); oval(x + 3, 144, 8, 9, INK); oval(x + 6, 140, 3, 3, '#fff'); }
  g.strokeStyle = o.hair === '#dfe3ee' ? '#aab1c8' : '#2a1d1a'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(86, 120); g.lineTo(114, 116); g.moveTo(170, 120); g.lineTo(142, 116); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.arc(128, 172, 20, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  if (o.hat === 'wizard') { poly('#2b2566', [36, 100], [220, 100], [150, 78], [128, -8], [92, 76]); oval(128, 98, 96, 14, '#3a3286'); oval(122, 56, 8, 8, '#ffe27a'); }
  if (o.hat === 'horns') { g.fillStyle = '#8b93ad'; g.beginPath(); g.arc(128, 104, 74, Math.PI, 0); g.fill(); g.fillStyle = '#6b728c'; g.fillRect(52, 96, 152, 14); }
  if (o.hat === 'feather') { oval(128, 84, 84, 18, '#7a1f4a'); g.fillStyle = '#93295b'; g.beginPath(); g.arc(128, 82, 56, Math.PI, 0); g.fill(); g.save(); g.translate(178, 60); g.rotate(0.6); oval(0, -22, 11, 38, '#ffe27a'); g.restore(); }
}

const standIn = o => ({ key: o.name.toLowerCase(), name: o.name, face: bakeFace(g => paintStandIn(g, o)) });

/* =====================================================================
   Sound: tiny synthesised effects, no files
   ===================================================================== */
let audio = null, muted = false;
try { muted = localStorage.getItem('std-muted') === '1'; } catch {}

function wakeAudio() {
  if (!audio) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audio = new AC(); }
  if (audio && audio.state === 'suspended') audio.resume();
}
function tone(from, to, len, { type = 'triangle', gain = 0.12, at = 0 } = {}) {
  if (!audio || muted) return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + len);
}
function whoosh() {
  if (!audio || muted) return;
  const len = 0.16, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 1500; g.gain.value = 0.22;
  s.connect(f).connect(g).connect(audio.destination); s.start();
}
const sfx = {
  swing: whoosh,
  catch: () => { tone(520, 780, 0.1); tone(780, 1180, 0.16, { at: 0.08 }); },
  escape: () => tone(980, 190, 0.5, { type: 'sine', gain: 0.16 }),
  week: () => tone(1500, 1100, 0.03, { type: 'square', gain: 0.012 }),
  pizza: () => [660, 880, 1100].forEach((f, i) => tone(f, f, 0.12, { at: i * 0.09, gain: 0.08 })),
  crit: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.22, { at: i * 0.06 })),
  fumble: () => { tone(300, 70, 0.35, { type: 'sawtooth', gain: 0.07 }); },
  win: () => [523, 523, 523, 698, 880, 784, 1046].forEach((f, i) => tone(f, f, 0.3, { at: [0, .13, .26, .39, .58, .77, .96][i], gain: 0.13 })),
  scratch: () => { tone(900, 120, 0.12, { type: 'sawtooth', gain: 0.12 }); tone(180, 700, 0.12, { type: 'sawtooth', gain: 0.1, at: 0.12 }); },
  lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, f * 0.97, i === 3 ? 0.9 : 0.35, { at: i * 0.34, gain: 0.13 })),
};

/* =====================================================================
   World
   ===================================================================== */
// Balance, tuned with simulated players for groups of 3 to 8: a steady one books
// a session in about two in-game months, a clumsy one in four to six, or never.
const TUNE = { speed: 140, nerve: 0.7, patience: 7, patiencePerPlayer: 1.2, aim: 40, run: 280, wary: 0.6 };
const hard = () => CFG.difficulty || 1;
let W = 0, H = 0, S = 1, horizon = 0, dpr = 1;
let players = [], catcherFace = null, catcherHappy = null, catcherReacts = {};
let flies = [], bubbles = [], bits = [], pops = [], pizza = null;
let now = 0;

const game = { state: 'menu', week: 0, weekT: 0, fooled: false, t: 0, pizzaIn: 10, chatIn: 2, most: 0 };
const man = { x: 0, y: 0, face: 1, mode: 'idle', t: 0, step: 0, moving: false, fx: 0, fy: 0, tx: 0, ty: 0, sx: 0, sy: 0, dur: 0, roll: 0, rollT: 9, hop: 0, joy: 0, mood: null, tall: 142 };
const input = { x: null, y: null, keys: new Set(), stick: { x: 0, y: 0 }, pad: { x: 0, y: 0, held: false }, queued: null };

const WINGS = ['#ff7a1a', '#2f7bff', '#e23d8b', '#ffc61a', '#7d4be3', '#10a08f', '#ef4444', '#5bb8ff', '#b5489f', '#ff9e7a'];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const ow = W, oh = H;
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  S = clamp(Math.sqrt(W * H) / 850, 0.76, 1.3);
  horizon = Math.max(H * 0.3, 130);
  if (ow) for (const o of [...flies, man]) { o.x *= W / ow; o.y *= H / oh; }
  scatter();
}

/* ---------- landscape ---------- */
const SEASONS = [ // as fractions of the year
  { at: 0,    sky: [191, 230, 242], far: [122, 182, 170], near: [99, 168, 112], grass: [146, 208, 92], tuft: [92, 164, 68], tree: [70, 146, 84] },
  { at: 0.3,  sky: [138, 211, 246], far: [96, 170, 160],  near: [72, 150, 92],  grass: [116, 192, 78], tuft: [64, 140, 58],  tree: [44, 122, 72] },
  { at: 0.62, sky: [248, 210, 160], far: [190, 140, 120], near: [196, 130, 72], grass: [222, 176, 78], tuft: [184, 128, 48], tree: [206, 88, 40] },
  { at: 0.85, sky: [205, 216, 234], far: [160, 176, 204], near: [190, 204, 224], grass: [232, 239, 247], tuft: [182, 198, 220], tree: [150, 170, 198] },
  { at: 1,    sky: [184, 197, 222], far: [146, 162, 194], near: [178, 193, 217], grass: [240, 245, 251], tuft: [176, 192, 216], tree: [140, 160, 190] },
];
const yearPart = () => clamp(game.week / CFG.weeksUntilTheEnd, 0, 1);
function season(p) {
  let i = 1;
  while (i < SEASONS.length - 1 && p > SEASONS[i].at) i++;
  const a = SEASONS[i - 1], b = SEASONS[i], t = clamp((p - a.at) / (b.at - a.at), 0, 1), out = {};
  for (const k of ['sky', 'far', 'near', 'grass', 'tuft', 'tree']) out[k] = `rgb(${a[k].map((v, n) => Math.round(lerp(v, b[k][n], t)))})`;
  return out;
}

let land = [], backdrop = null, backdropKey = '';
function scatter() {
  land = [];
  const n = Math.round(W * (H - horizon) / 5200);
  for (let i = 0; i < n; i++) {
    const d = Math.random(); // 0 = far, 1 = near
    land.push({ x: rand(0, W), y: lerp(horizon + 14, H + 6, d), k: lerp(0.45, 1.15, d) * S, flower: Math.random() < 0.34 ? pickOne(['#fff', '#ffd84a', '#ff8fb3', '#fff', '#b79cff']) : null, lean: rand(-0.3, 0.3) });
  }
  land.sort((a, b) => a.y - b.y);
  backdropKey = '';
}

function hills(g, y, amp, seed, fill) {
  g.fillStyle = fill; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, y - amp * (0.5 + 0.32 * Math.sin(x / (170 * S) + seed) + 0.18 * Math.sin(x / (71 * S) + seed * 2.3)));
  g.lineTo(W + 12, H); g.fill();
}

function paintBackdrop() {
  const p = yearPart(), key = `${W}x${H}x${dpr}:${p.toFixed(2)}`;
  if (key === backdropKey) return;
  backdropKey = key;
  if (!backdrop) backdrop = makeCanvas(1, 1);
  backdrop.width = canvas.width; backdrop.height = canvas.height;
  const g = backdrop.getContext('2d'), c = season(p);
  g.scale(dpr, dpr);
  g.fillStyle = c.sky; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgb(255 250 220 / .8)'; g.beginPath(); g.arc(W * 0.8, horizon * 0.5, 34 * S, 0, TAU); g.fill();
  hills(g, horizon - 6, 74 * S, 1.2, c.far);
  // the castle nobody has explored since last spring
  const cx = W * 0.24, cy = horizon - 50 * S;
  g.save(); g.translate(cx, cy); g.scale(S, S); g.fillStyle = '#5d6b8c';
  g.fillRect(-30, -20, 60, 90); g.fillRect(-42, -36, 18, 106); g.fillRect(24, -44, 18, 114); g.fillRect(-8, -52, 16, 60);
  for (const [x, y, w] of [[-33, -36, 14], [33, -44, 14], [0, -52, 13]]) { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - 24); g.lineTo(x + w, y); g.fill(); }
  g.fillStyle = '#ffe08a'; g.fillRect(-3, -40, 6, 9); g.fillRect(-36, -24, 5, 8); g.fillRect(30, -30, 5, 8);
  g.restore();
  hills(g, horizon + 6, 40 * S, 4.1, c.near);
  for (let i = 0; i < 9; i++) {
    const x = ((i * 0.137 + 0.06) % 1) * W, r = (13 + (i * 7) % 9) * S, y = horizon + 2;
    g.fillStyle = 'rgb(60 44 40 / .7)'; g.fillRect(x - 2 * S, y - r, 4 * S, r + 5);
    g.fillStyle = c.tree; blob(g, [x, y - r * 1.5, r], [x - r * 0.7, y - r, r * 0.7], [x + r * 0.7, y - r, r * 0.7]);
  }
  g.fillStyle = c.grass; g.beginPath(); g.moveTo(0, horizon + 6); g.quadraticCurveTo(W / 2, horizon - 6, W, horizon + 6); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  const bloom = clamp(1 - (p - 0.5) / 0.2, 0, 1);
  g.lineCap = 'round';
  for (const o of land) {
    g.save(); g.translate(o.x, o.y); g.scale(o.k, o.k); g.rotate(o.lean * 0.4);
    g.strokeStyle = c.tuft; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-8, -8, -12, -12); g.moveTo(0, 0); g.quadraticCurveTo(0, -10, 2, -18); g.moveTo(6, 0); g.quadraticCurveTo(8, -7, 13, -10); g.stroke();
    if (o.flower && bloom > 0) {
      g.globalAlpha = bloom; g.fillStyle = o.flower;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(2 + Math.cos(i * TAU / 5) * 5, -21 + Math.sin(i * TAU / 5) * 5, 4, 0, TAU); g.fill(); }
      g.fillStyle = '#f2a01e'; g.beginPath(); g.arc(2, -21, 3, 0, TAU); g.fill();
    }
    g.restore();
  }
}

function drawWeather() { // drifting clouds, then autumn leaves, then snow
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.31 + now * 0.006 * (1 + i * 0.3)) % 1.3 - 0.15) * W, y = horizon * (0.2 + (i * 0.37) % 0.45), r = (16 + i * 4) * S;
    blob(ctx, [x, y, r], [x + r, y + r * 0.2, r * 0.8], [x - r, y + r * 0.25, r * 0.7]);
  }
}
function drawFall() {
  const p = yearPart();
  if (calm || p < 0.52) return;
  const snow = p > 0.78, n = Math.round(W / (snow ? 11 : 26));
  ctx.fillStyle = snow ? '#fff' : '#d9622b';
  for (let i = 0; i < n; i++) {
    const a = i * 12.9898, y = (a * 37 + now * (snow ? 46 : 60) * (0.7 + (i % 5) * 0.14)) % (H + 20) - 10, x = (a * 91 + Math.sin(now * 0.8 + a) * 26 + W) % W;
    ctx.beginPath(); ctx.ellipse(x, y, snow ? 2 + i % 3 : 5, snow ? 2 + i % 3 : 2.6, now + a, 0, TAU); ctx.fill();
  }
}

/* =====================================================================
   Butterflies
   ===================================================================== */
function makeFly(player, i) {
  return {
    player, hue: WINGS[i % WINGS.length], state: 'free',
    x: rand(W * 0.12, W * 0.88), y: rand(horizon + 30, H - 80),
    vx: 0, vy: 0, dir: rand(0, TAU), seed: rand(0, 100), flap: rand(0, TAU),
    pace: rand(0.9, 1.15), nerve: TUNE.nerve, safe: 0, dart: 0,
    t: 0, left: 0, full: 0, guilt: 1, slot: null,
  };
}
const flyY = f => f.y + Math.sin(now * 3.1 + f.seed) * 7 * S;
const touch = () => document.body.classList.contains('touch');
const floor = () => H - (H > 560 ? (touch() ? 140 : 70) : 0); // keeps the action above the controls
const bounds = () => ({ l: 46 * S, r: W - 46 * S, t: horizon + 8 * S, b: floor() - 62 * S });

function moveFly(f, dt) {
  f.flap += dt * (f.dart > 0 ? 34 : 17) * f.pace;
  f.safe = Math.max(0, f.safe - dt);
  f.nerve = Math.min(TUNE.nerve * hard(), f.nerve + dt * 0.06);

  if (f.state === 'caught') { // flies up to its seat in the top bar
    f.t += dt / 0.5;
    if (f.t >= 1) seat(f);
    return;
  }
  if (f.state !== 'free') return;

  if (f.dart > 0) f.dart -= dt;
  else {
    f.dir += (Math.sin(now * 1.3 * f.pace + f.seed) + Math.sin(now * 0.57 + f.seed * 3)) * 1.9 * dt;
    let speed = (game.state === 'menu' ? 80 : TUNE.speed * hard()) * S * f.pace, ax = Math.cos(f.dir), ay = Math.sin(f.dir) * 0.75;
    if (pizza && pizza.t > 0.5) {
      const a = now * 1.6 + f.seed, px = pizza.x + Math.cos(a) * 62 * S - f.x, py = pizza.y - 26 * S + Math.sin(a) * 40 * S - f.y, d = Math.hypot(px, py) || 1;
      ax = px / d; ay = py / d; speed = Math.min(150 * S, d * 2.2);
    } else if (game.state !== 'menu') {
      const d = dist(f.x, f.y, man.x, man.y - 40 * S);
      if (d < 165 * S) { ax += (f.x - man.x) / d * 1.6; ay += (f.y - man.y + 40 * S) / d * 1.3; speed *= 1.55; }
    }
    const b = bounds(), m = 60 * S; // turn back before reaching the edges
    if (f.x < b.l + m) ax += (b.l + m - f.x) / m * 2.2;
    if (f.x > b.r - m) ax -= (f.x - b.r + m) / m * 2.2;
    if (f.y < b.t + m) ay += (b.t + m - f.y) / m * 2.2;
    if (f.y > b.b - m) ay -= (f.y - b.b + m) / m * 2.2;
    const l = Math.hypot(ax, ay) || 1, k = 1 - Math.exp(-dt * 4.5);
    f.vx += (ax / l * speed - f.vx) * k;
    f.vy += (ay / l * speed - f.vy) * k;
    if (l > 1.4) f.dir = Math.atan2(ay, ax);
  }
  f.x += f.vx * dt; f.y += f.vy * dt;
  const b = bounds();
  if (f.safe <= 0 || f.y > b.t) f.y = clamp(f.y, b.t, b.b);
  f.x = clamp(f.x, b.l, b.r);
}

function wing(g, side, flap, hue) {
  g.save(); g.scale(side * flap, 1);
  const upper = new Path2D('M8 -4 C22 -58 66 -72 84 -56 C96 -44 84 -10 52 4 C36 10 16 8 8 -4Z');
  const lower = new Path2D('M8 4 C26 2 58 10 62 28 C64 46 46 58 32 50 C18 42 8 22 8 4Z');
  g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = hue;
  for (const w of [lower, upper]) { g.stroke(w); g.fill(w); }
  g.save(); g.clip(upper); // dark tips with pale dots
  g.fillStyle = INK; g.beginPath(); g.ellipse(86, -58, 26, 40, 0.7, 0, TAU); g.fill();
  g.restore();
  g.fillStyle = '#fff';
  for (const [x, y, r] of [[76, -48, 4.5], [82, -34, 3.5], [66, -56, 3.2]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.fillStyle = 'rgb(255 255 255 / .5)';
  g.beginPath(); g.ellipse(46, -22, 13, 9, -0.7, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(42, 30, 10, 8, 0.6, 0, TAU); g.fill();
  g.restore();
}

function drawFly(f) {
  if (f.state === 'seated') return;
  let x = f.x, y = flyY(f), k = S;
  if (f.state === 'caught') {
    const t = f.t * f.t * (3 - 2 * f.t), to = seatPoint(f);
    x = lerp(f.cx, to.x, t); y = lerp(f.cy, to.y, t) - Math.sin(t * Math.PI) * 40; k = S * lerp(1, 0.6, t);
  } else {
    ctx.fillStyle = 'rgb(29 38 69 / .16)';
    ctx.beginPath(); ctx.ellipse(x, f.y + 66 * S, 30 * S, 8 * S, 0, 0, TAU); ctx.fill();
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.rotate(clamp(f.vx / (520 * S), -0.32, 0.32));
  if (f.safe > 0 && f.state === 'free' && Math.sin(now * 40) > 0.2) ctx.globalAlpha = 0.55;
  const flap = 0.38 + 0.62 * Math.abs(Math.cos(f.flap));
  wing(ctx, 1, flap, f.hue); wing(ctx, -1, flap, f.hue);
  const p = f.player, { w, h } = sizeOf(p), mid = p.cutout ? 8 : 0;
  const ax = p.cutout ? p.top * w : 0, ay = mid - h / 2 + 7; // antennae start at the top of the head
  if (!p.cutout) { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, 34, 8, 24, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax - 6, ay); ctx.quadraticCurveTo(ax - 9, ay - 20, ax - 21, ay - 22); ctx.moveTo(ax + 6, ay); ctx.quadraticCurveTo(ax + 9, ay - 20, ax + 21, ay - 22); ctx.stroke();
  ctx.fillStyle = INK; blob(ctx, [ax - 21, ay - 22, 4], [ax + 21, ay - 22, 4]);
  ctx.drawImage(p.face, -w / 2, mid - h / 2, w, h);
  ctx.restore();
}

/* =====================================================================
   The catcher
   ===================================================================== */
const NET_UP = 46, JOY = 1.5; // JOY: seconds a reaction face stays after a catch
const reach = () => catcherFace.cutout ? 100 : 74; // from the feet to the middle of the net
const netRadius = () => (man.roll === 20 ? 165 : 56) * S;

function swingAt(x, y, wary = 0.08) { // wary: how ready a butterfly is to dodge twice in a row
  if (man.mode !== 'idle') { input.queued = { x, y }; return; }
  const b = bounds();
  x = clamp(x, 10, W - 10); y = clamp(y, b.t - 20, floor() - 20);
  let side = Math.abs(x - man.x) < reach() * S ? man.face : Math.sign(x - man.x);
  if (x - side * reach() * S < 16 || x - side * reach() * S > W - 16) side = -side;
  man.face = side;
  man.fx = x; man.fy = y;
  man.sx = man.x; man.sy = man.y;
  man.tx = x - side * reach() * S; man.ty = Math.max(y + NET_UP * S, horizon + 30 * S);
  man.dur = clamp(dist(man.x, man.y, man.tx, man.ty) / (1250 * S), 0.05, 0.75);
  man.mode = 'dash'; man.t = 0;
  // Some of them see it coming
  for (const f of flies) {
    if (f.state !== 'free' || dist(f.x, f.y, x, y) > 120 * S || pizza) continue;
    if (Math.random() < f.nerve) {
      const a = Math.atan2(f.y - y, f.x - x) + rand(-0.8, 0.8);
      f.vx = Math.cos(a) * 430 * S; f.vy = Math.sin(a) * 330 * S;
      f.dart = 0.3; f.nerve = wary;
      say(f, line('dodge', f.player));
    }
  }
}

// Where the player is pushing him: keys, on-screen stick and gamepad together.
function steer() {
  const k = input.keys;
  return {
    x: k.has('right') - k.has('left') + input.stick.x + input.pad.x,
    y: k.has('down') - k.has('up') + input.stick.y + input.pad.y,
  };
}

// The attack button: goes for the closest butterfly within reach of the net,
// or lunges the way he is heading if there is none.
function attack() {
  if (game.state !== 'play') return;
  if (man.mode !== 'idle') { input.queued = 'attack'; return; }
  const d = steer(), l = Math.max(1, Math.hypot(d.x, d.y));
  const nx = man.x + man.face * reach() * S, ny = man.y - NET_UP * S;
  let target = null, best = TUNE.aim * S;
  for (const f of flies) {
    if (f.state !== 'free' || f.safe > 0) continue;
    const away = dist(f.x, flyY(f), nx, ny);
    if (away < best) { best = away; target = f; }
  }
  if (target) swingAt(target.x, flyY(target), TUNE.wary); // no button mashing
  else swingAt(nx + d.x / l * 70 * S, ny + d.y / l * 70 * S, TUNE.wary);
}

function moveMan(dt) {
  man.t += dt; man.rollT += dt; man.joy = Math.max(0, man.joy - dt); man.moving = false; man.hop = 0;
  if (man.mode === 'idle') {
    let { x: dx, y: dy } = steer(), speed = TUNE.run * S * Math.min(1, Math.hypot(dx, dy));
    if (!dx && !dy && input.x !== null) {
      const ex = input.x - man.x, ey = input.y + NET_UP * S - man.y;
      if (Math.hypot(ex, ey) > 105 * S) { dx = ex; dy = ey; speed = 215 * S; }
    }
    const l = Math.hypot(dx, dy);
    if (l) {
      man.x += dx / l * speed * dt; man.y += dy / l * speed * dt;
      if (Math.abs(dx) > 0.2 * l) man.face = Math.sign(dx);
      man.moving = true;
    }
  } else if (man.mode === 'dash') {
    const p = clamp(man.t / man.dur, 0, 1);
    man.x = lerp(man.sx, man.tx, p); man.y = lerp(man.sy, man.ty, p);
    man.hop = Math.sin(p * Math.PI) * Math.min(46 * S, man.dur * 110 * S);
    man.moving = true;
    if (p >= 1) { man.mode = 'swing'; man.t = 0; man.hit = false; man.roll = Math.floor(rand(++game.swings > 3 ? 1 : 2, 21)); man.rollT = 0; sfx.swing(); }
  } else if (man.mode === 'swing') {
    if (!man.hit && man.t > 0.07) { man.hit = true; landNet(); }
    if (man.t > 0.26 && man.mode === 'swing') ready();
  } else if (man.mode === 'trip' && man.t > 1) ready();
  if (man.moving) man.step += dt * 15;
  man.x = clamp(man.x, 16, W - 16);
  man.y = clamp(man.y, horizon + 30 * S, floor() - 14);
}
function ready() {
  man.mode = 'idle'; man.t = 0;
  const q = input.queued; input.queued = null;
  if (q === 'attack') attack();
  else if (q && game.state === 'play') swingAt(q.x, q.y);
}

function landNet() {
  if (game.state !== 'play') return;
  if (man.roll === 1) {
    man.mode = 'trip'; man.t = 0; input.queued = null;
    pop('Natural 1', man.fx, man.fy, RED); sfx.fumble();
    return;
  }
  if (man.roll === 20) { pop('Natural 20!', man.fx, man.fy, '#ffd84a'); sfx.crit(); sparkle(man.fx, man.fy, 34, 420); }
  for (const f of flies) {
    if (f.state === 'free' && f.safe <= 0 && dist(f.x, flyY(f), man.fx, man.fy) < netRadius()) catchFly(f);
  }
}

function drawMan() {
  const trip = man.mode === 'trip', f = man.face;
  ctx.fillStyle = 'rgb(29 38 69 / .2)';
  ctx.beginPath(); ctx.ellipse(man.x, man.y, 28 * S, 8 * S, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(man.x, man.y - man.hop); ctx.scale(S, S);
  if (trip) { const a = Math.min(1, man.t / 0.18) * (man.t > 0.8 ? (1 - man.t) / 0.2 : 1); ctx.rotate(f * 1.35 * a); }
  const s = Math.sin(man.step), stride = man.moving ? s * 12 : 0;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // legs and boots
  for (const d of [1, -1]) {
    ctx.strokeStyle = '#f0c9a4'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(d * 7, -26); ctx.lineTo(d * 7 + stride * d, -8); ctx.stroke();
    ctx.strokeStyle = '#6b3f26'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(d * 7 + stride * d, -7); ctx.lineTo(d * 7 + stride * d + f * 5, -5); ctx.stroke();
  }
  // shorts, shirt, backpack
  ctx.fillStyle = '#7c4f2c'; ctx.beginPath(); ctx.roundRect(-f * 16 - 9, -60, 18, 26, 6); ctx.fill();
  ctx.fillStyle = '#a77b43'; ctx.beginPath(); ctx.roundRect(-15, -38, 30, 17, 5); ctx.fill();
  ctx.fillStyle = '#d8b26a'; ctx.beginPath(); ctx.roundRect(-15, -66, 30, 32, 8); ctx.fill();
  ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(-9, -66); ctx.lineTo(9, -66); ctx.lineTo(0, -53); ctx.fill();

  // net: held back at rest, brought down onto the target when swinging
  // (a cut-out covers the drawn body, so there the hand sticks out at its side)
  const wide = catcherFace.cutout, grip = wide ? sizeOf(catcherFace).w * 0.625 + 8 : 14, back = wide ? -Math.PI / 2 + 0.3 : -Math.PI / 2 - 0.45;
  const hx = f * grip, hy = -48;
  let ang = back, len = 70;
  const gx = f * (man.fx - man.x) / S, gy = (man.fy - man.y) / S;
  const aim = Math.atan2(gy - hy, gx - grip);
  if (man.mode === 'dash') ang = back - 0.45;
  if (man.mode === 'swing') { const p = clamp(man.t / 0.08, 0, 1); ang = lerp(back - 0.45, aim, p); len = lerp(70, Math.hypot(gx - grip, gy - hy), p); }
  if (man.mode === 'idle' && man.moving) ang += s * 0.08;
  const nx = hx + f * Math.cos(ang) * len, ny = hy + Math.sin(ang) * len;
  const r = 30, ux = f * Math.cos(ang), uy = Math.sin(ang);
  ctx.strokeStyle = '#6b3f26'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(hx - ux * 14, hy - uy * 14); ctx.lineTo(nx - ux * r, ny - uy * r); ctx.stroke();
  ctx.fillStyle = 'rgb(255 255 255 / .45)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  const bagx = nx - f * 10, bagy = ny + 34;
  ctx.beginPath(); ctx.moveTo(nx - r, ny); ctx.quadraticCurveTo(bagx - 22, bagy, bagx, bagy + 8); ctx.quadraticCurveTo(bagx + 26, bagy, nx + r, ny); ctx.fill(); ctx.stroke();
  ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(nx + i * 11, ny); ctx.lineTo(bagx + i * 5, bagy + 3); } ctx.moveTo(nx - 26, ny + 15); ctx.quadraticCurveTo(nx - 4, ny + 24, nx + 22, ny + 15); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(nx, ny, r, r * 0.86, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#d8b26a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(wide ? hx - f * 26 : -f * 2, -58); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = '#f0c9a4'; ctx.beginPath(); ctx.arc(hx, hy, 6, 0, TAU); ctx.fill();

  // head and explorer hat
  const bob = man.moving ? Math.abs(s) * 3 : Math.sin(now * 2.4) * 1.2;
  const mood = man.joy > 0 ? man.mood : null, who = mood || catcherFace;
  const swell = mood ? Math.min(1, man.joy * 5, (JOY - man.joy) * 9) : 0;
  if (who.cutout) { // the whole photo, standing on the drawn legs
    const z = sizeOf(who), k = 1.25 * (1 + 0.35 * swell), w = z.w * k, h = z.h * k;
    ctx.drawImage(who.face, -w / 2, -24 - bob - h, w, h);
    man.tall = 24 + h;
    ctx.restore();
  } else {
  const grow = 1 + 0.8 * swell;
  man.tall = 142 + 60 * swell;
  ctx.save(); ctx.translate(0, -90 - bob); ctx.translate(0, 30); ctx.scale(grow, grow); ctx.translate(0, -30);
  ctx.drawImage(who.face, -33, -33, 66, 66);
  ctx.fillStyle = '#e9d3a0'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-25, -22); ctx.quadraticCurveTo(-24, -52, 0, -53); ctx.quadraticCurveTo(24, -52, 25, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7c4f2c'; ctx.fillRect(-24, -30, 48, 7);
  ctx.fillStyle = '#e9d3a0'; ctx.beginPath(); ctx.ellipse(0, -21, 40, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  }

  if (man.rollT < 0.9 && man.roll) { // the d20 for this swing
    const p = man.rollT / 0.9, y = man.y - (man.tall + 30) * S - p * 14, big = man.roll === 20 || man.roll === 1;
    ctx.save(); ctx.globalAlpha = clamp((1 - p) * 3, 0, 1); ctx.translate(man.x, y); ctx.rotate((1 - Math.min(1, p * 5)) * 2); ctx.scale(S * (big ? 1.3 : 1), S * (big ? 1.3 : 1));
    ctx.fillStyle = man.roll === 20 ? '#ffd84a' : man.roll === 1 ? RED : PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(Math.sin(i * TAU / 6) * 19, -Math.cos(i * TAU / 6) * 19); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = man.roll === 1 ? '#fff' : INK; ctx.font = '800 17px Figtree, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(man.roll, 0, 1);
    ctx.restore();
  }
}

/* =====================================================================
   Bubbles, floating words, confetti, pizza
   ===================================================================== */
const BUBBLE_FONT = () => `700 ${Math.round(15 * clamp(S, 1, 1.2))}px Figtree, sans-serif`;
function say(owner, text, life = 1.9) {
  bubbles = bubbles.filter(b => b.owner !== owner);
  if (bubbles.length >= 3) bubbles.shift();
  ctx.font = BUBBLE_FONT();
  bubbles.push({ owner, text, life, t: 0, w: ctx.measureText(text).width + 24 });
}
function drawBubbles() {
  const h = 34 * clamp(S, 1, 1.2), placed = [];
  for (const b of bubbles) {
    const o = b.owner, isMan = o === man;
    const ox = o.x, oy = isMan ? man.y - (man.tall + 12) * S : flyY(o) - (sizeOf(o.player).h / 2 + 20) * S;
    const x = clamp(ox, b.w / 2 + 8, W - b.w / 2 - 8);
    let y = Math.max(oy - h / 2 - 8, hudBottom + h / 2 + 4);
    for (const q of placed) if (Math.abs(q.x - x) < (q.w + b.w) / 2 && Math.abs(q.y - y) < h + 3) y = q.y - h - 5;
    placed.push({ x, y, w: b.w });
    const k = Math.min(1, b.t / 0.12);
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.globalAlpha = clamp((b.life - b.t) * 5, 0, 1);
    ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    const tip = clamp(ox - x, -b.w / 2 + 16, b.w / 2 - 16);
    ctx.beginPath(); ctx.roundRect(-b.w / 2, -h / 2, b.w, h, 12); ctx.stroke(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tip - 7, h / 2 - 1); ctx.lineTo(tip, h / 2 + 9); ctx.lineTo(tip + 7, h / 2 - 1); ctx.stroke(); ctx.fill();
    ctx.fillStyle = INK; ctx.font = BUBBLE_FONT(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, 0, 1);
    ctx.restore();
  }
}
const POP_FONT = () => `${Math.round(28 * S)}px Caprasimo, serif`;
function pop(text, x, y, color) {
  ctx.font = POP_FONT();
  const half = ctx.measureText(text).width / 2 + 12;
  pops.push({ text, x: clamp(x, half, W - half), y, color, t: 0 });
}
function drawPops() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const p of pops) {
    ctx.save(); ctx.globalAlpha = clamp((1.2 - p.t) * 4, 0, 1);
    ctx.translate(p.x, p.y - 50 * S - p.t * 34); const k = Math.min(1, p.t * 9); ctx.scale(k, k);
    ctx.font = POP_FONT(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.strokeText(p.text, 0, 0); ctx.fillStyle = p.color; ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
}
function sparkle(x, y, n, force) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.3, 1) * force; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - force * 0.3, t: 0, life: rand(0.5, 0.9), c: pickOne(['#ffd84a', '#fff', '#ff8fb3']), s: rand(4, 8), g: 500 }); }
}
function confetti() {
  if (calm) return;
  for (let i = 0; i < 150; i++) bits.push({ x: rand(0, W), y: rand(-H * 0.5, 0), vx: rand(-40, 40), vy: rand(160, 380), t: 0, life: rand(2, 4), c: pickOne(WINGS), s: rand(7, 13), g: 40 });
}
function drawBits() {
  for (const b of bits) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.t * 7 + b.s); ctx.globalAlpha = clamp((b.life - b.t) * 3, 0, 1); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore(); }
}
function dropPizza() {
  const b = bounds();
  pizza = { x: rand(b.l + 60 * S, b.r - 60 * S), y: rand(b.t + 90 * S, b.b - 10), t: 0 };
  sfx.pizza(); pop('Free pizza!', pizza.x, pizza.y - 10, '#ffd84a');
  const free = flies.filter(f => f.state === 'free');
  if (free.length) say(pickOne(free), line('pizza'));
}
function drawPizza() {
  if (!pizza) return;
  const drop = clamp(pizza.t / 0.35, 0, 1), fade = clamp((5.5 - pizza.t) * 3, 0, 1);
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(pizza.x, pizza.y - (1 - drop * drop) * 260); ctx.scale(S, S * 0.62);
  ctx.fillStyle = 'rgb(29 38 69 / .2)'; ctx.fillRect(-46, -38, 96, 92);
  ctx.fillStyle = '#e8d3ac'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-46, -46, 92, 92, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9772f'; ctx.beginPath(); ctx.arc(0, 0, 39, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffcf4d'; ctx.beginPath(); ctx.arc(0, 0, 33, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d13a2a'; for (const [x, y] of [[-13, -14], [12, -16], [17, 9], [-5, 5], [-18, 14], [4, 22]]) { ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgb(160 90 30 / .6)'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ctx.moveTo(-Math.cos(a) * 38, -Math.sin(a) * 38); ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); } ctx.stroke();
  ctx.restore();
}

/* =====================================================================
   Rules
   ===================================================================== */
let hudBottom = 0, firstSaturday = null;
const dateOf = week => new Date(firstSaturday.getFullYear(), firstSaturday.getMonth(), firstSaturday.getDate() + 7 * week);
const nextSaturday = () => { const d = new Date(); d.setDate(d.getDate() + (6 - d.getDay() + 7) % 7); return d; };
const month = d => d.toLocaleDateString('en-GB', { month: 'short' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const seated = () => flies.filter(f => f.state === 'seated');
// More players take longer to round up, so they also wait longer.
const patience = f => (TUNE.patience + players.length * TUNE.patiencePerPlayer) / hard() * rand(0.85, 1.2) * f.guilt;

function catchFly(f) {
  const special = catcherReacts[f.player.key.toLowerCase()];
  if (special || man.joy < JOY - 0.05) { man.mood = special || catcherHappy; man.joy = JOY; } // one net can hold several
  f.state = 'caught'; f.t = 0; f.cx = f.x; f.cy = flyY(f);
  bubbles = bubbles.filter(b => b.owner !== f);
  pop(line('caught', f.player), f.cx, Math.min(f.cy + 118 * S, H - 6), PAPER); // below the net, clear of his face
  sparkle(f.cx, f.cy, 14, 260); sfx.catch();
}
function seatPoint(f) { const r = f.slot.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function seat(f) {
  f.state = 'seated'; f.full = f.left = patience(f);
  f.slot.classList.add('in'); updateLabel();
  if (seated().length === flies.length && game.state === 'play') everyoneIsIn();
}
function backOut(f, text, life = 2.4) {
  const p = seatPoint(f);
  f.slot.classList.remove('in', 'leaving');
  f.state = 'free'; f.x = p.x; f.y = p.y; f.safe = 1; f.dart = 0.55; f.nerve = 0.1;
  f.guilt = Math.min(1.8, f.guilt * 1.12); // everyone feels a bit worse each time
  const a = Math.PI / 2 + rand(-0.7, 0.7);
  f.vx = Math.cos(a) * 420 * S; f.vy = Math.max(300 * S, (horizon + 80 * S - p.y) / 0.5);
  say(f, text, life); sfx.escape(); updateLabel();
}
function updateLabel() {
  const n = seated().length;
  game.most = Math.max(game.most, n);
  $('schedule').disabled = !n || game.state !== 'play';
  $('roster-label').textContent = n ? `${n} of ${flies.length} confirmed` : 'Nobody confirmed';
}
function updateDay() {
  const d = dateOf(game.week);
  $('day-num').textContent = d.getDate();
  $('day-month').textContent = `${month(d)} ${d.getFullYear()}`;
  const el = $('day'); el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip');
}
function banner(text, low = false) { const b = $('banner'); b.classList.remove('show'); b.classList.toggle('low', low); if (text) { b.textContent = text; void b.offsetWidth; b.classList.add('show'); } else b.textContent = ''; }

// Gives up on the rest and books the day with whoever is confirmed right now.
function scheduleDay() {
  if (game.state !== 'play' || !seated().length) return;
  game.state = 'won'; game.t = 0; input.queued = null; pizza = null; bubbles = [];
  confetti(); sfx.win(); showWin();
}

function everyoneIsIn() {
  input.queued = null; pizza = null; bubbles = [];
  confetti(); sfx.win(); banner('Session scheduled!');
  game.t = 0;
  $('schedule').disabled = true;
  game.state = game.fooled ? 'won' : 'fooled'; // the first time is never real
  if (game.fooled) { game.fooled = 'done'; }
}

// Everyone said yes: finish the current reaction, then keep smiling.
function celebrate() { if (man.joy < 0.5) { man.mood = catcherHappy; man.joy = 0.5; } }

function rules(dt) {
  game.t += dt;
  if (game.state === 'play') {
    game.weekT += dt;
    if (game.weekT >= CFG.weekSeconds) {
      game.weekT = 0; game.week++; updateDay(); sfx.week();
      if (game.week >= CFG.weeksUntilTheEnd) return lose();
    }
    for (const f of seated()) {
      f.left -= dt;
      f.slot.style.setProperty('--left', clamp(f.left / f.full, 0, 1));
      f.slot.classList.toggle('leaving', f.left < 4);
      if (f.left <= 0) backOut(f, line('escape', f.player));
    }
    game.pizzaIn -= dt;
    if (game.pizzaIn <= 0) { dropPizza(); game.pizzaIn = rand(17, 24); }
    game.chatIn -= dt;
    if (game.chatIn <= 0) {
      game.chatIn = rand(3.5, 6);
      const free = flies.filter(f => f.state === 'free');
      if (Math.random() < 0.3 || !free.length) say(man, line('catcher')); else { const f = pickOne(free); say(f, line('dodge', f.player)); }
    }
  } else if (game.state === 'fooled') {
    if (!game.fooled) celebrate();
    if (game.t > 2.1 && !game.fooled) {
      game.fooled = true; man.joy = 0; sfx.scratch(); bits = [];
      banner('');
      backOut(pickOne(flies), 'Wait, THIS Saturday?', 3);
    }
    if (game.t > 3.4 && !$('banner').textContent) banner('Never mind', true);
    if (game.t > 4.7) {
      for (const f of seated()) { f.left = f.full; }
      banner(''); game.state = 'play'; updateLabel();
    }
  } else if (game.state === 'won') {
    celebrate();
    if (game.t > 1.9 && $('page').hidden) showWin();
  }
  if (pizza) { pizza.t += dt; if (pizza.t > 5.5) pizza = null; }
}

/* =====================================================================
   Screens
   ===================================================================== */
const showControls = on => { for (const id of ['hud', 'schedule', 'pad']) $(id).hidden = !on; };
function showPage(id) {
  for (const s of ['menu', 'won', 'lost']) $(s).hidden = s !== id;
  $('page').hidden = !id;
}

function start() {
  wakeAudio();
  firstSaturday = nextSaturday();
  Object.assign(game, { state: 'play', week: 0, weekT: 0, fooled: false, t: 0, pizzaIn: rand(9, 13), chatIn: 3, most: 0, swings: 0 });
  Object.assign(man, { x: W / 2, y: lerp(horizon, H, 0.62), mode: 'idle', face: 1, rollT: 9, joy: 0 });
  input.queued = null; input.x = null; releaseStick();
  bubbles = []; pops = []; bits = []; pizza = null;
  flies = players.map(makeFly);
  for (const f of flies) if (Math.abs(f.x - man.x) < 130 * S) f.x += (f.x < man.x ? -1 : 1) * 110 * S; // nobody starts in the net
  const slots = $('slots');
  slots.replaceChildren(...flies.map(f => {
    const li = document.createElement('li');
    li.className = 'slot'; li.title = f.player.name;
    li.append(copyFace(f.player));
    f.slot = li;
    return li;
  }));
  slots.classList.toggle('many', players.length > 6);
  showPage(null); banner('');
  showControls(true);
  updateDay(); updateLabel();
  hudBottom = slots.getBoundingClientRect().bottom;
  say(man, line('catcher'), 2.2);
}

function copyFace(p) {
  const N = 144, c = makeCanvas(N, N), g = c.getContext('2d'), k = N / Math.max(p.face.width, p.face.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(p.face, (N - p.face.width * k) / 2, (N - p.face.height * k) / 2, p.face.width * k, p.face.height * k);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', p.name);
  return c;
}

let shareText = '';
function showWin() {
  const d = dateOf(game.week), weeks = game.week, asking = `${plural(weeks, 'week')} of asking`, when = weeks ? `after ${asking}` : 'on the very first Saturday';
  const day = `Saturday ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  const came = flies.filter(f => f.state !== 'free').map(f => f.player);
  const out = flies.filter(f => f.state === 'free').map(f => ({ ...f.player, excuse: line(Math.random() < 0.5 ? 'dodge' : 'escape', f.player) }));

  let note;
  if (!out.length) {
    let best = null;
    try { best = JSON.parse(localStorage.getItem('std-best')); if (best === null || weeks < best) localStorage.setItem('std-best', weeks); } catch {}
    note = (weeks === 0 ? 'The whole party, on the very first Saturday. Suspicious.' : `The whole party! It only took ${asking}.`)
      + (best !== null && weeks < best ? ' A new record!' : best !== null && best < weeks ? ` Your record is ${best}.` : '');
  } else if (came.length === 1) note = `One player ${when}. A very intimate campaign.`;
  else note = `${came.length} of ${flies.length} players ${when}. ${out.length === 1 ? 'So close.' : 'Good enough.'}`;

  $('won-day').textContent = d.getDate();
  $('won-date').textContent = `Saturday, ${d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;
  $('won-note').textContent = note;

  const host = catcherHappy ? [{ ...catcherHappy, name: catcherFace.name }] : [];
  $('won-faces').replaceChildren(...[...host, ...came].map(p => { const li = document.createElement('li'); li.append(copyFace(p), p.name); return li; }));
  $('left-out').hidden = !out.length;
  $('out-faces').replaceChildren(...out.map(p => {
    const li = document.createElement('li'), text = document.createElement('p'), name = document.createElement('b');
    name.textContent = p.name; text.append(name, `“${p.excuse}”`);
    li.append(copyFace(p), text);
    return li;
  }));

  const names = list => list.map(p => p.name).join(', ');
  shareText = out.length
    ? `RPG session: ${day}. Playing: ${names([...host, ...came])}. Left out: ${out.map(p => `${p.name} (“${p.excuse}”)`).join(', ')}.`
    : `I caught all ${came.length} of you. RPG session: ${day}. ${weeks ? `It took ${asking}, so no` : 'No'} take-backs.`;
  $('share').textContent = 'Send to the group';
  banner(''); showPage('won'); showControls(false);
  $('won').scrollTop = 0;
}
function lose() {
  game.state = 'lost'; bubbles = []; pizza = null; sfx.lose();
  $('lost-note').textContent = game.most ? `The closest you got was ${game.most} of ${flies.length} players.` : 'Not one player ever confirmed.';
  banner(''); showPage('lost'); showControls(false);
}

$('share').addEventListener('click', async e => {
  const url = location.href.split(/[?#]/)[0], btn = e.currentTarget;
  if (navigator.share) {
    try { await navigator.share({ text: shareText, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${shareText} ${url}`); btn.textContent = 'Copied, now paste it in the group'; }
  catch { btn.textContent = 'Could not copy it'; }
});
$('start').addEventListener('click', start);
$('schedule').addEventListener('click', scheduleDay);
for (const b of document.querySelectorAll('.again')) b.addEventListener('click', start);

const muteBtn = $('mute');
muteBtn.setAttribute('aria-pressed', muted);
muteBtn.addEventListener('click', () => {
  muted = !muted; muteBtn.setAttribute('aria-pressed', muted); muteBtn.blur();
  try { localStorage.setItem('std-muted', muted ? '1' : '0'); } catch {}
});

/* ---------- input ---------- */
// On-screen stick and attack button, shown on touch screens
const stick = $('stick'), knob = $('knob');
let thumb = null; // the finger holding the stick
function moveStick(e) {
  const r = stick.getBoundingClientRect(), max = r.width * 0.36;
  const x = (e.clientX - r.left - r.width / 2) / max, y = (e.clientY - r.top - r.height / 2) / max, l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1;
  knob.style.transform = `translate(${x * k * max}px, ${y * k * max}px)`;
  input.stick = l < 0.18 ? { x: 0, y: 0 } : { x: x * k, y: y * k };
}
function releaseStick() { thumb = null; input.stick = { x: 0, y: 0 }; knob.style.transform = ''; stick.classList.remove('held'); }
stick.addEventListener('pointerdown', e => {
  if (thumb !== null) return;
  e.preventDefault(); wakeAudio();
  thumb = e.pointerId; stick.setPointerCapture(thumb); stick.classList.add('held'); input.x = null; moveStick(e);
});
stick.addEventListener('pointermove', e => { if (e.pointerId === thumb) moveStick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, e => { if (e.pointerId === thumb) releaseStick(); });

$('attack').addEventListener('pointerdown', e => { e.preventDefault(); wakeAudio(); attack(); });
$('attack').addEventListener('click', e => { if (e.detail === 0) attack(); }); // keyboard and screen readers
$('pad').addEventListener('contextmenu', e => e.preventDefault());

if (matchMedia('(any-pointer: coarse)').matches) document.body.classList.add('touch');
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);

// A real gamepad: left stick or d-pad to run, any face button or trigger to attack
function readGamepad() {
  const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
  if (!pad) { input.pad.x = input.pad.y = 0; return; }
  const on = i => !!pad.buttons[i]?.pressed, axis = v => Math.abs(v || 0) < 0.2 ? 0 : v;
  input.pad.x = axis(pad.axes[0]) + on(15) - on(14);
  input.pad.y = axis(pad.axes[1]) + on(13) - on(12);
  if (input.pad.x || input.pad.y) input.x = null;
  const press = [0, 1, 2, 3, 5, 7].some(on);
  if (press && !input.pad.held) attack();
  input.pad.held = press;
}

canvas.addEventListener('pointerdown', e => {
  wakeAudio();
  if (game.state !== 'play') return;
  input.x = e.pointerType === 'mouse' ? e.clientX : null; input.y = e.clientY;
  swingAt(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' && dist(e.clientX, e.clientY, man.fx, man.fy) < 24) return;
  input.x = e.clientX; input.y = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(ev, e => { if (e.pointerType !== 'mouse' || ev === 'pointerleave') input.x = null; });

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
addEventListener('keydown', e => {
  if (game.state !== 'play') return;
  if (KEYS[e.code]) { input.keys.add(KEYS[e.code]); input.x = null; e.preventDefault(); }
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    if (!e.repeat) { wakeAudio(); attack(); }
  }
});
addEventListener('keyup', e => input.keys.delete(KEYS[e.code]));
addEventListener('blur', () => input.keys.clear());
addEventListener('resize', () => { resize(); if (!$('hud').hidden) hudBottom = $('slots').getBoundingClientRect().bottom; });

/* ---------- loop ---------- */
function step(dt) {
  now += dt;
  readGamepad();
  rules(dt);
  for (const f of flies) moveFly(f, dt);
  if (game.state !== 'menu') moveMan(dt);
  for (const b of bubbles) b.t += dt;
  bubbles = bubbles.filter(b => b.t < b.life && b.owner.state !== 'seated');
  for (const p of pops) p.t += dt;
  pops = pops.filter(p => p.t < 1.2);
  for (const b of bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
  bits = bits.filter(b => b.t < b.life && b.y < H + 20);
}
function draw() {
  paintBackdrop();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(backdrop, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWeather(); drawPizza();
  const cast = flies.filter(f => f.state === 'free').map(f => [f.y + 60 * S, () => drawFly(f)]);
  if (game.state !== 'menu') cast.push([man.joy > 0 ? Infinity : man.y, drawMan]); // reactions go in front of everyone
  cast.sort((a, b) => a[0] - b[0]).forEach(c => c[1]());
  drawFall(); drawBits();
  flies.filter(f => f.state === 'caught').forEach(drawFly);
  drawPops(); drawBubbles();
}
let last = 0;
function frame(t) {
  const dt = Math.min((t - last) / 1000, 1 / 20); last = t;
  step(dt); draw();
  requestAnimationFrame(frame);
}

async function boot() {
  resize();
  const load = async dir => (await Promise.all((await listImages(dir)).map(loadPhoto))).filter(Boolean);
  const [found, catcher] = await Promise.all([load('players'), load('catcher')]);
  players = found.length ? found : STAND_INS.map(standIn);
  for (const p of catcher) { // ari.jpg, ari-happy.jpg, ari-catches-tharak.jpg
    const who = p.key.match(/[-_ ]catches[-_ ](.+)$/i);
    if (who) catcherReacts[who[1].toLowerCase()] = p;
    else if (/[-_ ]happy$/i.test(p.key)) catcherHappy = p;
    else catcherFace = p;
  }
  catcherFace = catcherFace || catcherHappy || standIn({ name: 'Catcher', skin: '#f0c9a4', hair: '#6b3f26', bg: '#9fd8c8', beard: false });
  flies = players.map(makeFly);
  $('start').disabled = false; $('start').textContent = 'Find a date';
  requestAnimationFrame(t => { last = t; frame(t); });
}
window.saveTheDate = { game, man, input, step, swingAt, attack, flies: () => flies, flyY, TUNE }; // handy in the console, used for testing
boot();
})();
