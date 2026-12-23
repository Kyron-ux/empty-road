(() => {
'use strict';
const $ = id => document.getElementById(id);
const S = 300;                 // zone is S x S metres
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(n) { let h = (n * 374761393 + 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return (h ^ h >>> 16) >>> 0; }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }

if (!window.THREE) { document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:0;display:grid;place-items:center;font:20px sans-serif;padding:24px;text-align:center">Не удалось загрузить 3D-библиотеку. Проверьте интернет и обновите страницу.</p>'); return; }

/* ---------- renderer ---------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 20, 120);
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 400);
let W = 1, H = 1;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  if (window.__layoutReady) applyLayout();
}
window.addEventListener('resize', resize); resize();

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x2a3320, 0.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 220;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
scene.add(sun); scene.add(sun.target);
const torch = new THREE.SpotLight(0xdfe9ff, 6, 60, 0.5, 0.5, 1);
torch.castShadow = true; torch.shadow.mapSize.set(512, 512); torch.shadow.camera.near = 0.6; torch.shadow.camera.far = 52; torch.shadow.bias = -0.001; torch.shadow.normalBias = 0.04;
scene.add(torch); scene.add(torch.target);
const coneGeo = new THREE.ConeGeometry(6.2, 18, 28, 1, true); coneGeo.translate(0, -9, 0); coneGeo.rotateZ(Math.PI / 2); // apex at origin, opens toward +x
const coneMat = new THREE.MeshBasicMaterial({ color: 0xc8dcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
const coneMesh = new THREE.Mesh(coneGeo, coneMat); coneMesh.renderOrder = 5; scene.add(coneMesh);
const lampPool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb36b, 0, 22, 1.6); scene.add(l); return l; });

/* ---------- shared textures / materials ---------- */
function canvasTex(size, draw, rep) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); t.anisotropy = 2; return t;
}
const groundTex = canvasTex(256, (g, s) => {
  const R = mulberry32(11); g.fillStyle = '#4c6a38'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { g.fillStyle = R() < .5 ? 'rgba(90,70,40,.22)' : 'rgba(40,80,40,.2)'; g.beginPath(); g.arc(R() * s, R() * s, 10 + R() * 30, 0, TAU); g.fill(); }
  for (let i = 0; i < 1400; i++) { const x = R() * s, y = R() * s, a = R() * TAU, l = 3 + R() * 6; g.strokeStyle = `hsla(${70 + R() * 50},${30 + R() * 25}%,${22 + R() * 28}%,${.4 + R() * .4})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `hsla(${25 + R() * 20},40%,${25 + R() * 15}%,.6)`; g.beginPath(); g.ellipse(R() * s, R() * s, 2 + R() * 3, 1 + R() * 2, R() * TAU, 0, TAU); g.fill(); }
}, S / 8);
const roadTex = canvasTex(128, (g, s) => {
  const R = mulberry32(5); g.fillStyle = '#6d5a42'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${60 + R() * 70},${48 + R() * 50},${30 + R() * 30},${.25 + R() * .3})`; g.fillRect(R() * s, R() * s, 1 + R() * 3, 1 + R() * 3); }
  g.fillStyle = 'rgba(40,30,20,.35)'; g.fillRect(s * .26, 0, 5, s); g.fillRect(s * .66, 0, 5, s);
}, 0);
const glowTex = canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, 0);
glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
const gridTex = canvasTex(64, (g, s) => { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 4; g.strokeRect(0, 0, s, s); }, 0);
const M = {
  white: new THREE.MeshLambertMaterial({ color: 0xffffff }),
  wood: new THREE.MeshLambertMaterial({ color: 0x4a3626 }),
  woodLight: new THREE.MeshLambertMaterial({ color: 0x6a5039 }),
  floor: new THREE.MeshLambertMaterial({ color: 0x3a2c20 }),
  concrete: new THREE.MeshLambertMaterial({ color: 0x77786f }),
  rust: new THREE.MeshLambertMaterial({ color: 0x6a3f2a }),
  steel: new THREE.MeshLambertMaterial({ color: 0x3b4352 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x15181d }),
  skin: new THREE.MeshLambertMaterial({ color: 0xc9a07c }),
  cloth: new THREE.MeshLambertMaterial({ color: 0x4a5f42 }),
  pack: new THREE.MeshLambertMaterial({ color: 0x2f3629 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffc27a }),
  plot: new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: .5, depthWrite: false })
};
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  trunk: new THREE.CylinderGeometry(0.16, 0.28, 2.6, 5).translate(0, 1.3, 0),
  crown1: new THREE.ConeGeometry(1.9, 3.4, 6).translate(0, 3.2, 0),
  crown2: new THREE.ConeGeometry(1.35, 2.8, 6).translate(0, 5.0, 0),
  bush: new THREE.IcosahedronGeometry(0.8, 0),
  rock: new THREE.DodecahedronGeometry(1, 0),
  tuft: new THREE.ConeGeometry(0.09, 0.55, 3).translate(0, 0.27, 0),
  wheel: new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10).rotateX(Math.PI / 2),
  sphere: new THREE.SphereGeometry(0.5, 12, 10)
};

/* ---------- time of day ---------- */
let hour = 18.0;
const SKY = [[0, '#05080f'], [4.8, '#070b16'], [5.8, '#6a5a78'], [6.6, '#e49a66'], [8, '#93bbe8'], [12, '#9fcaf4'], [16.5, '#93bbe8'], [18, '#e8935c'], [19, '#8a5a6a'], [19.8, '#141830'], [21, '#05080f'], [24, '#05080f']];
const skyCol = new THREE.Color(), tmpA = new THREE.Color(), tmpB = new THREE.Color();
function skyAt(h) {
  for (let i = 0; i < SKY.length - 1; i++) if (h >= SKY[i][0] && h <= SKY[i + 1][0]) { tmpA.set(SKY[i][1]); tmpB.set(SKY[i + 1][1]); return skyCol.copy(tmpA).lerp(tmpB, (h - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0])); }
  return skyCol.set(SKY[0][1]);
}
let nightAmt = 0, dayAmt = 0;
function applyTime(h) {
  const a = (h - 6) / 12 * Math.PI, elev = Math.sin(a);
  dayAmt = smooth(-0.05, 0.25, elev); nightAmt = 1 - smooth(-0.25, 0.1, elev);
  const sky = skyAt(h); scene.background = sky; scene.fog.color.copy(sky);
  scene.fog.near = lerp(6, 22, dayAmt); scene.fog.far = lerp(42, 110, dayAmt);
  const warm = 1 - smooth(0.05, 0.6, elev);
  if (elev >= 0) { sun.color.setRGB(1, lerp(.96, .62, warm), lerp(.88, .36, warm)); sun.intensity = smooth(0, .35, elev) * 1.25; sunDir.set(-Math.cos(a), Math.max(.12, elev), .35).normalize(); }
  else { sun.color.set(0x7a96d6); sun.intensity = smooth(0, -.35, elev) * .32; sunDir.set(Math.cos(a), Math.max(.2, -elev), .35).normalize(); }
  hemi.intensity = lerp(.07, .72, dayAmt); hemi.color.set(0xbcd4ff).lerp(tmpA.set('#e9a070'), warm * dayAmt * .6);
  coneMat.opacity = (P && P.light ? 1 : 0) * lerp(.085, .0, dayAmt);
  torch.intensity = P && P.light ? lerp(7, 2.5, dayAmt) : 0;
  renderer.toneMappingExposure = lerp(1.35, 1.0, dayAmt);
  if (settings.shDay && !sun.castShadow && elev > .1) sun.castShadow = true; else if (sun.castShadow && (elev < .04 || !settings.shDay)) sun.castShadow = false;
}
const sunDir = new THREE.Vector3(0, 1, 0);
const phaseName = h => h < 5 || h >= 21 ? 'Ночь' : h < 7 ? 'Рассвет' : h < 17 ? 'День' : h < 20 ? 'Вечер' : 'Сумерки';
const fmtClock = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };

/* ---------- audio ---------- */
let AC = null, master = null, muted = false, noiseBuf = null, cricketG = null, windG = null, birdT = 3;
function initAudio() {
  if (AC) { try { AC.resume(); } catch (e) { } return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = muted ? 0 : .8; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate), wd = wb.getChannelData(0); let l = 0;
    for (let i = 0; i < wd.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; wd[i] = l * 3.5; }
    const ws = AC.createBufferSource(); ws.buffer = wb; ws.loop = true;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    windG = AC.createGain(); windG.gain.value = .2;
    const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = .09; lg.gain.value = .09; lfo.connect(lg); lg.connect(windG.gain); lfo.start();
    ws.connect(lp); lp.connect(windG); windG.connect(master); ws.start();
    // crickets: band-passed noise gated by a fast oscillator
    const cs = AC.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true;
    const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4300; bp.Q.value = 14;
    const gate = AC.createGain(); gate.gain.value = 0;
    const go = AC.createOscillator(), gg = AC.createGain(); go.type = 'square'; go.frequency.value = 17; gg.gain.value = .5; go.connect(gg); gg.connect(gate.gain);
    cricketG = AC.createGain(); cricketG.gain.value = 0;
    cs.connect(bp); bp.connect(gate); gate.connect(cricketG); cricketG.connect(master); cs.start(); go.start();
  } catch (e) { AC = null; }
}
function burst(vol, dur, f0, f1) {
  if (!AC) return;
  try {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = .7 + Math.random() * .6;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, AC.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), AC.currentTime + dur);
    const g = AC.createGain(); g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(); s.stop(AC.currentTime + dur + .05);
  } catch (e) { }
}
function chirp() {
  if (!AC) return;
  try {
    const t = AC.currentTime, f = 2400 + Math.random() * 1500, n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t + i * .11); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + i * .11 + .07);
      g.gain.setValueAtTime(.0001, t + i * .11); g.gain.exponentialRampToValueAtTime(.05, t + i * .11 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .11 + .09);
      o.connect(g); g.connect(master); o.start(t + i * .11); o.stop(t + i * .11 + .1);
    }
  } catch (e) { }
}

/* ---------- colliders ---------- */
const CELL = 8, GN = Math.ceil((S + 60) / CELL);
let cgrid = [], circles = [], rects = [];
const cidx = v => clamp(Math.floor((v + S / 2 + 30) / CELL), 0, GN - 1);
function resetColliders() { cgrid = []; for (let i = 0; i < GN * GN; i++) cgrid.push([]); circles = []; rects = []; }
function addCircle(x, z, r) { const c = { k: 0, x, z, r }; circles.push(c); for (let j = cidx(z - r); j <= cidx(z + r); j++) for (let i = cidx(x - r); i <= cidx(x + r); i++) cgrid[j * GN + i].push(c); return c; }
function addRect(x0, z0, x1, z1) { const c = { k: 1, x0, z0, x1, z1 }; rects.push(c); for (let j = cidx(z0); j <= cidx(z1); j++) for (let i = cidx(x0); i <= cidx(x1); i++) cgrid[j * GN + i].push(c); return c; }
function addOBB(cx, cz, hx, hz, ang) {
  const c = { k: 2, cx, cz, hx, hz, co: Math.cos(ang), si: Math.sin(ang) }; const ex = Math.abs(c.co) * hx + Math.abs(c.si) * hz, ez = Math.abs(c.si) * hx + Math.abs(c.co) * hz;
  for (let j = cidx(cz - ez); j <= cidx(cz + ez); j++) for (let i = cidx(cx - ex); i <= cidx(cx + ex); i++) cgrid[j * GN + i].push(c); return c;
}
function resolve(e, r) {
  for (let pass = 0; pass < 2; pass++)
    for (let j = cidx(e.z - r); j <= cidx(e.z + r); j++) for (let i = cidx(e.x - r); i <= cidx(e.x + r); i++) {
      const cell = cgrid[j * GN + i];
      for (let n = 0; n < cell.length; n++) {
        const b = cell[n];
        if (b.k === 0) { const dx = e.x - b.x, dz = e.z - b.z, d = Math.hypot(dx, dz), m = r + b.r; if (d < m) { if (d < 1e-4) e.x += m; else { e.x += dx / d * (m - d); e.z += dz / d * (m - d); } } }
        else if (b.k === 2) {
          const dx = e.x - b.cx, dz = e.z - b.cz, lx = dx * b.co - dz * b.si, lz = dx * b.si + dz * b.co;
          const px = clamp(lx, -b.hx, b.hx), pz = clamp(lz, -b.hz, b.hz), ox = lx - px, oz = lz - pz, d2 = ox * ox + oz * oz;
          if (d2 < r * r) {
            let nx, nz;
            if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; nx = lx + ox * k; nz = lz + oz * k; }
            else { const a = b.hx - Math.abs(lx), c2 = b.hz - Math.abs(lz); if (a < c2) { nx = Math.sign(lx || 1) * (b.hx + r); nz = lz; } else { nz = Math.sign(lz || 1) * (b.hz + r); nx = lx; } }
            e.x = b.cx + nx * b.co + nz * b.si; e.z = b.cz - nx * b.si + nz * b.co;
          }
        }
        else {
          const px = clamp(e.x, b.x0, b.x1), pz = clamp(e.z, b.z0, b.z1), dx = e.x - px, dz = e.z - pz, d2 = dx * dx + dz * dz;
          if (d2 < r * r) { if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; e.x += dx * k; e.z += dz * k; } else e.x = b.x0 - r; }
        }
      }
    }
}
function nearCircle(x, z, gap) {
  for (let j = cidx(z - gap - 2); j <= cidx(z + gap + 2); j++) for (let i = cidx(x - gap - 2); i <= cidx(x + gap + 2); i++)
    for (const b of cgrid[j * GN + i]) { if (b.k === 0 ? Math.hypot(x - b.x, z - b.z) < gap + b.r : (x > b.x0 - gap && x < b.x1 + gap && z > b.z0 - gap && z < b.z1 + gap)) return true; }
  return false;
}

/* ---------- zone data: generated once, then editable ---------- */
const NAMES = ['Лесная дорога', 'Старый просёлок', 'Сосновый бор', 'Заброшенный хутор', 'Опушка', 'Глухой овраг', 'Мёртвый перекрёсток', 'Дорога через чащу'];
const MAPKEY = 'empty-road-maps-v3';
const TYPES = ['tree', 'rock', 'bush', 'crate', 'car', 'house', 'garage', 'fence', 'lamp', 'plot', 'floor', 'wall', 'furn'];
const SPEC = {
  house: { w: 15, d: 11, t: .45, h: 2.7, door: 3, floor: 'floor', wall: 'wood', lamp: true },
  garage: { w: 9.5, d: 7, t: .4, h: 3, door: 4.4, floor: 'concrete', wall: 'concrete', lamp: false }
};
let maps = {};
try { maps = JSON.parse(localStorage.getItem(MAPKEY) || '{}') || {}; } catch (e) { maps = {}; }
let saveTm = 0;
function saveMaps() { clearTimeout(saveTm); saveTm = setTimeout(() => { try { localStorage.setItem(MAPKEY, JSON.stringify(maps)); } catch (e) { } }, 300); }
function makeRoad(d) { return z => { const e = 1 - Math.pow(Math.abs(z) / (S / 2), 4); return (Math.sin(z * d.fr + d.rp) * d.amp + Math.sin(z * d.fr * 2.3 + d.rp) * 3) * clamp(e, 0, 1); }; }
let zone = null, zoneIdx = 0, zoneD = null, roadX = () => 0;
const dummy = new THREE.Object3D(), tmpCol = new THREE.Color();
const rr = (a, b) => a + (b - a) * Math.random();
const normAng = th => +(((th % TAU) + TAU) % TAU).toFixed(2);
// angle at which the object's local +x runs along the road at this z
function roadAngle(z) { const zz = clamp(z, -S / 2 + 1, S / 2 - 1), sl = (roadX(zz + 1) - roadX(zz - 1)) / 2; return Math.atan2(-1, sl); }
// buildings: local +z (the door side) faces the road; others run parallel to it
function alignRoad(o) {
  const th0 = roadAngle(o.z), toRoad = roadX(clamp(o.z, -S / 2, S / 2)) - o.x;
  if (o.t === 'house' || o.t === 'garage') o.ry = normAng(Math.sin(th0) * toRoad > 0 ? th0 : th0 + Math.PI);
  else if (o.t === 'lamp') o.ry = toRoad >= 0 ? 0 : +Math.PI.toFixed(2);
  else o.ry = normAng(th0);
}
function plotAt(x, z, m) { for (const o of zoneD.objs) if (o.t === 'plot' && Math.abs(x - o.x) <= o.w / 2 - m && Math.abs(z - o.z) <= o.d / 2 - m) return o; return null; }

function genZone(idx) {
  const seed = hash(idx + 7), R = mulberry32(seed), rnd = (a, b) => a + (b - a) * R();
  const d = { v: 3, idx, seed, rp: rnd(0, TAU), amp: rnd(12, 24), fr: rnd(.012, .022), objs: [] };
  const rx = makeRoad(d); roadX = rx; resetColliders();
  const clear = [], f2 = v => +v.toFixed(2);
  for (const sz of [-1, 1]) { const gz = sz * (S / 2 - 3); clear.push({ x: rx(gz), z: gz, r: 7 }); }
  let house = null;
  if (R() < .75) {
    const z0 = rnd(-90, 90), side = R() < .5 ? 1 : -1, hx = rx(z0) + side * 21;
    house = { t: 'house', x: f2(hx), z: f2(z0), ry: 0, hh: [R(), R(), R()].map(f2) }; alignRoad(house); d.objs.push(house);
    clear.push({ x: hx, z: z0, r: 15 });
    const c = Math.cos(house.ry), s = Math.sin(house.ry);
    for (let i = 0; i < 4; i++) {
      const lx = rnd(-6, 6), lz = rnd(-4, 4); if (lz > 3.2 && Math.abs(lx) < 2.6) continue;
      d.objs.push({ t: 'crate', x: f2(hx + lx * c + lz * s), z: f2(z0 - lx * s + lz * c), s: f2(rnd(.7, 1.2)), ry: f2(rnd(0, 1)) });
    }
  }
  // a plot where the player is allowed to build
  for (let i = 0; i < 40; i++) {
    const z0 = Math.round(rnd(-100, 100) / 2) * 2, sd = R() < .5 ? 1 : -1, px = Math.round((rx(z0) + sd * rnd(23, 29)) / 2) * 2;
    if (house && Math.hypot(px - house.x, z0 - house.z) < 30) continue;
    d.objs.push({ t: 'plot', x: px, z: z0, w: 32, d: 24 }); break;
  }
  const plot = d.objs.find(o => o.t === 'plot'), inPlot = (x, z) => plot && Math.abs(x - plot.x) < plot.w / 2 + 1 && Math.abs(z - plot.z) < plot.d / 2 + 1;
  const ncar = 2 + (R() * 3 | 0);
  for (let i = 0; i < ncar; i++) {
    const z = rnd(-110, 110), x = rx(z) + rnd(-3.4, 3.4), ry = Math.PI / 2 + rnd(-.9, .9);
    d.objs.push({ t: 'car', x: f2(x), z: f2(z), ry: f2(ry), c: +R().toFixed(2) });
    addCircle(x + Math.cos(ry) * 1.2, z - Math.sin(ry) * 1.2, 1.15); addCircle(x - Math.cos(ry) * 1.2, z + Math.sin(ry) * 1.2, 1.15);
  }
  let tries = 0, nt = 0; const target = Math.floor(rnd(300, 460));
  while (nt < target && tries < 9000) {
    tries++;
    const x = rnd(-S / 2 - 12, S / 2 + 12), z = rnd(-S / 2 - 12, S / 2 + 12);
    const dr = Math.abs(x - rx(clamp(z, -S / 2, S / 2))), border = Math.max(Math.abs(x), Math.abs(z)) > S / 2 - 8;
    if (dr < (border && Math.abs(z) > S / 2 - 12 ? 5.5 : 4.6)) continue;
    if (clear.some(c => Math.hypot(x - c.x, z - c.z) < c.r)) continue;
    if (inPlot(x, z) && R() > .3) continue;
    if (!border && R() > .55 + .45 * Math.sin(x * .021 + d.rp) * Math.sin(z * .017 + d.rp * 1.7)) continue;
    if (nearCircle(x, z, border ? 1.7 : 3.0)) continue;
    const s = rnd(.8, 1.5); d.objs.push({ t: 'tree', x: f2(x), z: f2(z), s: f2(s), ry: f2(rnd(0, TAU)), c: +R().toFixed(3) }); addCircle(x, z, .45 * s); nt++;
  }
  for (let i = 0; i < 140; i++) { const x = rnd(-S / 2, S / 2), z = rnd(-S / 2, S / 2); if (inPlot(x, z) && R() > .4) continue; d.objs.push({ t: 'bush', x: f2(x), z: f2(z), s: f2(rnd(.5, 1.1)), ry: f2(rnd(0, TAU)), c: +R().toFixed(3) }); }
  for (let i = 0; i < 70; i++) {
    const x = rnd(-S / 2, S / 2), z = rnd(-S / 2, S / 2), r = rnd(.5, 1.5);
    if (Math.abs(x - rx(z)) < 3.6 || inPlot(x, z) || clear.some(c => Math.hypot(x - c.x, z - c.z) < c.r) || nearCircle(x, z, r)) continue;
    d.objs.push({ t: 'rock', x: f2(x), z: f2(z), r: f2(r), ry: f2(rnd(0, TAU)), c: +R().toFixed(3) }); addCircle(x, z, r * .85);
  }
  return d;
}

function mkInst(geo, mat, n, shadow) { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; return m; }
function setI(m, i, x, y, z, sx, sy, sz, ry, col) { dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(0, ry, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (col) m.setColorAt(i, col); }
function box(parent, mat, x, y, z, w, h, d, ry, shadow) { const m = new THREE.Mesh(G.box, mat); m.position.set(x, y, z); m.scale.set(w, h, d); if (ry) m.rotation.y = ry; m.castShadow = shadow !== false; m.receiveShadow = true; parent.add(m); return m; }
function glowSprite(parent, x, y, z, size, color) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.position.set(x, y, z); s.scale.set(size, size, 1); parent.add(s); return s; }
function disposeGroup(g) { g.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); if (o.isInstancedMesh && o.dispose) o.dispose(); }); }
const carMats = new Map();
function carMat(c) { const k = Math.round(c * 12); if (!carMats.has(k)) carMats.set(k, new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(.02 + (k / 12) * .1, .35, .15 + (k % 3) * .04) })); return carMats.get(k); }
const fr1 = v => v - Math.floor(v);
function addGateColliders() { for (const sz of [-1, 1]) { const gz = sz * (S / 2 - 3), gx = roadX(gz); addCircle(gx - 3.6, gz, .5); addCircle(gx + 3.6, gz, .5); } }

function buildStatic(d) {
  const group = zone.group, R = mulberry32(d.seed ^ 0x9e37), rnd = (a, b) => a + (b - a) * R();
  const gg = new THREE.PlaneGeometry(S + 60, S + 60, 60, 60); gg.rotateX(-Math.PI / 2);
  const gp = gg.attributes.position, cols = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), n = .5 + .5 * Math.sin(x * .07 + d.rp) * Math.sin(z * .06 + d.rp * 2) + .25 * Math.sin(x * .2) * Math.sin(z * .23); const k = .7 + .45 * n; cols[i * 3] = k * (1 - .1 * n); cols[i * 3 + 1] = k; cols[i * 3 + 2] = k * .85; }
  gg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ map: groundTex, vertexColors: true })); ground.receiveShadow = true; ground.userData.own = true; group.add(ground);
  const rpos = [], ruv = [], ridx = [];
  for (let z = -S / 2 - 30, i = 0; z <= S / 2 + 30; z += 4, i++) { const x = roadX(clamp(z, -S / 2, S / 2)), hw = 2.7; rpos.push(x - hw, .03, z, x + hw, .03, z); ruv.push(0, z / 5, 1, z / 5); if (i) { const a = (i - 1) * 2; ridx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2)); rg.setIndex(ridx); rg.computeVertexNormals();
  const road = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: roadTex })); road.receiveShadow = true; road.userData.own = true; group.add(road);
  for (const sz of [-1, 1]) {
    const gz = sz * (S / 2 - 3), gx = roadX(gz), gr = new THREE.Group(); gr.position.set(gx, 0, gz); group.add(gr);
    for (const sx of [-3.6, 3.6]) { box(gr, M.concrete, sx, 1.6, 0, .6, 3.2, .6); const lamp = new THREE.Mesh(G.sphere, M.lamp); lamp.scale.setScalar(.4); lamp.position.set(sx, 3.4, 0); gr.add(lamp); glowSprite(gr, sx, 3.4, 0, 5, 0xffc27a).userData.beacon = true; }
    box(gr, M.steel, 0, 3.1, 0, 7.2, .25, .25);
  }
  const nt = 2600, mT = mkInst(G.tuft, M.white, nt, false);
  for (let i = 0; i < nt; i++) { const x = rnd(-S / 2, S / 2), z = rnd(-S / 2, S / 2); if (Math.abs(x - roadX(z)) < 2.8) { setI(mT, i, 0, -5, 0, .01, .01, .01, 0, tmpCol.set('#000')); continue; } const s = rnd(.7, 1.6); tmpCol.setHSL(rnd(.17, .3), rnd(.3, .5), rnd(.2, .34)); setI(mT, i, x, 0, z, s, s * rnd(.8, 1.4), s, rnd(0, TAU), tmpCol); }
  group.add(mT);
}

function buildBuilding(o, parent) {
  const sp = SPEC[o.t], { w, d, t, h, door } = sp, th = o.ry || 0, c = Math.cos(th), s = Math.sin(th);
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z); g.rotation.y = th; parent.add(g);
  const wm = M[sp.wall], hh = o.hh || [1, 1, 1];
  const wall = (lx, lz, ww, dd, hgt) => { box(g, wm, lx, hgt / 2, lz, ww, hgt, dd); addOBB(o.x + lx * c + lz * s, o.z - lx * s + lz * c, ww / 2, dd / 2, th); };
  box(g, M[sp.floor], 0, .05, 0, w, .1, d, 0, false);
  wall(0, -d / 2, w, t, h * (.7 + hh[0] * .3));
  wall(-w / 2, 0, t, d, h * (.6 + hh[1] * .4)); wall(w / 2, 0, t, d, h);
  const seg = (w - door) / 2;
  wall(-(door / 2 + seg / 2), d / 2, seg, t, h); wall(door / 2 + seg / 2, d / 2, seg, t, h * (.4 + hh[2] * .6));
  if (sp.lamp) zone.dyn.lamps.push({ x: o.x, y: 2.1, z: o.z, ph: o.x * .7, base: 1.6, sprite: glowSprite(g, 0, 2.1, 0, 4, 0xffb36b) });
}
function buildCar(o, parent) {
  const cg = new THREE.Group(); cg.position.set(o.x, 0, o.z); cg.rotation.y = o.ry; parent.add(cg);
  const mat = carMat(o.c || 0);
  box(cg, mat, 0, .7, 0, 4.3, .8, 1.8); box(cg, M.steel, -.2, 1.35, 0, 2.2, .7, 1.6); box(cg, M.dark, -.2, 1.38, 0, 2.25, .45, 1.65, 0, false);
  for (const wx of [-1.35, 1.35]) for (const wz of [-.95, .95]) { const w = new THREE.Mesh(G.wheel, M.dark); w.position.set(wx, .38, wz); w.castShadow = true; cg.add(w); }
  addCircle(o.x + Math.cos(o.ry) * 1.2, o.z - Math.sin(o.ry) * 1.2, 1.15); addCircle(o.x - Math.cos(o.ry) * 1.2, o.z + Math.sin(o.ry) * 1.2, 1.15);
}
function buildLampPost(o, parent) {
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z); g.rotation.y = o.ry || 0; parent.add(g);
  box(g, M.steel, 0, 2.1, 0, .18, 4.2, .18); box(g, M.steel, .35, 4.15, 0, .8, .12, .12);
  const b = new THREE.Mesh(G.sphere, M.lamp); b.scale.setScalar(.34); b.position.set(.7, 4.0, 0); g.add(b);
  const sp = glowSprite(g, .7, 4.0, 0, 5, 0xffc27a); addCircle(o.x, o.z, .3);
  const th = o.ry || 0;
  zone.dyn.lamps.push({ x: o.x + Math.cos(th) * .7, y: 3.9, z: o.z - Math.sin(th) * .7, ph: o.x, base: 1.3, sprite: sp });
}
function buildFence(o, parent) {
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z); g.rotation.y = o.ry || 0; parent.add(g);
  for (const lx of [-1.4, 1.4]) box(g, M.woodLight, lx, .55, 0, .14, 1.1, .14);
  box(g, M.woodLight, 0, .35, 0, 3, .08, .06); box(g, M.woodLight, 0, .8, 0, 3, .08, .06);
  addOBB(o.x, o.z, 1.5, .15, o.ry || 0);
}
function buildPlot(o, parent) {
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z); parent.add(g);
  const strip = (x, z, sx, sz) => { const m = new THREE.Mesh(G.box, M.plot); m.scale.set(sx, .05, sz); m.position.set(x, .06, z); g.add(m); };
  strip(0, -o.d / 2, o.w, .2); strip(0, o.d / 2, o.w, .2); strip(-o.w / 2, 0, .2, o.d); strip(o.w / 2, 0, .2, o.d);
  const tex = gridTex.clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(o.w / CS, o.d / CS);
  const gm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.d).rotateX(-Math.PI / 2), gm); gp.position.y = .045; gp.renderOrder = 1; gp.userData.own = true; g.add(gp); zone.dyn.grids.push(gm);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = new THREE.Mesh(G.box, M.plot); m.scale.set(.4, 1.4, .4); m.position.set(sx * o.w / 2, .7, sz * o.d / 2); g.add(m); }
}
/* ---------- grid pieces: floor, walls on cell edges, furniture ---------- */
const CS = 2;   // cell size, metres
const PMC = {};
function lineTex(bg, ln, n, vertical) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 64, 64); g.fillStyle = ln;
  for (let i = 0; i < n; i++) { const p = Math.floor((i + .5) * 64 / n); if (vertical) g.fillRect(p - 1, 0, 2, 64); else g.fillRect(0, p - 1, 64, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function pm(key) {
  if (PMC[key]) return PMC[key];
  const L = (map, col) => new THREE.MeshLambertMaterial(map ? { map } : { color: col });
  const defs = {
    floor1: () => L(lineTex('#7a6240', '#4a3a22', 5, false)), floor2: () => L(null, 0x8d908a), floor3: () => L(lineTex('#5f6a76', '#3c444e', 2, true)),
    wall1: () => L(null, 0x66774a), wall2: () => L(lineTex('#7b5b3a', '#4f3822', 4, false)), wall3: () => L(lineTex('#7b838d', '#555d66', 6, true)),
    post: () => L(null, 0x3a2c1e), glass: () => new THREE.MeshLambertMaterial({ color: 0x7fa6c8, transparent: true, opacity: .35 }),
    furn1: () => L(null, 0x6a5039), furn2: () => L(null, 0x86693f), furn3: () => L(null, 0x66707b), fabric: () => L(null, 0x8a8f7a), band: () => L(null, 0x30363d)
  };
  return (PMC[key] = defs[key]());
}
const lvOf = o => clamp(o.lv || 1, 1, 3);
const WH = 2.4;   // wall height, metres
function buildFloor(o, parent) { box(parent, pm('floor' + lvOf(o)), (o.gx + .5) * CS, .06, (o.gz + .5) * CS, CS - .02, .12, CS - .02, 0, false).castShadow = false; }
function buildWall(o, parent) {
  const lv = lvOf(o), H = WH, T = .14, along = o.e === 'n';
  const cx = along ? (o.gx + .5) * CS : o.gx * CS, cz = along ? o.gz * CS : (o.gz + .5) * CS;
  const g = new THREE.Group(); g.position.set(cx, 0, cz); if (!along) g.rotation.y = Math.PI / 2; parent.add(g);
  const m = pm('wall' + lv), L = CS - .1;
  for (const sx of [-CS / 2, CS / 2]) box(g, pm('post'), sx, (H + .1) / 2, 0, .16, H + .1, .16);
  const obb = (ox, hx) => along ? addOBB(cx + ox, cz, hx, T / 2 + .02, 0) : addOBB(cx, cz + ox, T / 2 + .02, hx, 0);
  if (o.k === 'solid') { box(g, m, 0, H / 2, 0, L, H, T); obb(0, CS / 2); }
  else if (o.k === 'window') {
    box(g, m, 0, .45, 0, L, .9, T); box(g, m, 0, H - .25, 0, L, .5, T); box(g, pm('glass'), 0, 1.4, 0, L - .1, 1, .04, 0, false);
    box(g, pm('post'), 0, 1.4, 0, .06, 1, .08); obb(0, CS / 2);
  } else {
    const sw = .3;
    for (const s of [-1, 1]) { box(g, m, s * (CS / 2 - sw / 2 - .05), H / 2, 0, sw, H, T); obb(s * (CS / 2 - .2), .2); }
    box(g, m, 0, H - .2, 0, L, .4, T);
    const lf = box(g, m, 0, 1, 0, 1.25, 2, .06); lf.position.set(-.65, 1, .62); lf.rotation.y = Math.PI / 2;
  }
}
function buildFurn(o, parent) {
  const lv = lvOf(o), ang = (o.rot || 0) * Math.PI / 2, cx = (o.gx + .5) * CS, cz = (o.gz + .5) * CS;
  const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ang; parent.add(g);
  const m = pm('furn' + lv);
  if (o.k === 'crate') { box(g, m, 0, .55, 0, 1.3, 1.1, 1.3); if (lv > 1) for (const y of [.2, .9]) box(g, pm('band'), 0, y, 0, 1.34, .1, 1.34); addOBB(cx, cz, .66, .66, ang); }
  else if (o.k === 'bed') { box(g, m, 0, .3, 0, 1, .3, 1.9); box(g, pm('fabric'), 0, .55, 0, .9, .2, 1.7); box(g, pm('fabric'), 0, .7, .7, .6, .12, .3); addOBB(cx, cz, .5, .95, ang); }
  else if (o.k === 'bench') {
    box(g, m, 0, .9, 0, 1.8, .12, .9); for (const sx of [-.8, .8]) for (const sz of [-.35, .35]) box(g, m, sx, .42, sz, .1, .84, .1);
    box(g, pm('band'), .6, 1.05, 0, .25, .2, .25); addOBB(cx, cz, .92, .47, ang);
  } else {
    box(g, pm('band'), 0, 1.1, 0, .1, 2.2, .1); box(g, pm('band'), 0, .05, 0, .6, .1, .6);
    const b = new THREE.Mesh(G.sphere, M.lamp); b.scale.setScalar(.3); b.position.set(0, 2.25, 0); g.add(b);
    addCircle(cx, cz, .3); zone.dyn.lamps.push({ x: cx, y: 2.2, z: cz, ph: cx, base: 1.2 + .3 * (lv - 1), sprite: glowSprite(g, 0, 2.25, 0, 4.5, 0xffc27a) });
  }
}

function buildObjs() {
  const og = zone.objGroup; disposeGroup(og); while (og.children.length) og.remove(og.children[0]);
  zone.dyn.lamps.length = 0; zone.dyn.grids.length = 0; resetColliders(); addGateColliders(); carColliders();
  const tr = [], rk = [], bs = [];
  for (const o of zoneD.objs) {
    switch (o.t) {
      case 'tree': tr.push(o); addCircle(o.x, o.z, .45 * o.s); break;
      case 'rock': rk.push(o); addCircle(o.x, o.z, o.r * .85); break;
      case 'bush': bs.push(o); break;
      case 'crate': box(og, M.woodLight, o.x, o.s / 2, o.z, o.s, o.s, o.s, o.ry); addCircle(o.x, o.z, o.s * .72); break;
      case 'car': buildCar(o, og); break;
      case 'house': case 'garage': buildBuilding(o, og); break;
      case 'lamp': buildLampPost(o, og); break;
      case 'fence': buildFence(o, og); break;
      case 'plot': buildPlot(o, og); break;
      case 'floor': buildFloor(o, og); break;
      case 'wall': buildWall(o, og); break;
      case 'furn': buildFurn(o, og); break;
    }
  }
  if (tr.length) {
    const a = mkInst(G.trunk, M.white, tr.length, true), b = mkInst(G.crown1, M.white, tr.length, true), c = mkInst(G.crown2, M.white, tr.length, true);
    tr.forEach((o, i) => {
      tmpCol.set('#3b2a1c'); setI(a, i, o.x, 0, o.z, o.s, o.s, o.s, o.ry, tmpCol);
      const k = o.c || 0; tmpCol.setHSL(.28 + .1 * fr1(k * 7.3), .35 + .15 * fr1(k * 3.1), .12 + .08 * fr1(k * 5.7)); setI(b, i, o.x, 0, o.z, o.s, o.s, o.s, o.ry, tmpCol);
      tmpCol.offsetHSL(0, 0, .03); setI(c, i, o.x, 0, o.z, o.s, o.s, o.s, o.ry, tmpCol);
    });
    og.add(a, b, c);
  }
  if (bs.length) {
    const m = mkInst(G.bush, M.white, bs.length, true);
    bs.forEach((o, i) => { const k = o.c || 0; tmpCol.setHSL(.22 + .12 * fr1(k * 7.3), .3 + .2 * fr1(k * 3.1), .12 + .1 * fr1(k * 5.7)); setI(m, i, o.x, .35 * o.s, o.z, o.s, o.s * .75, o.s, o.ry, tmpCol); });
    og.add(m);
  }
  if (rk.length) {
    const m = mkInst(G.rock, M.white, rk.length, true);
    rk.forEach((o, i) => { const g = .32 + .18 * fr1((o.c || 0) * 5.1); tmpCol.setRGB(g, g * 1.02, g * 1.06); setI(m, i, o.x, o.r * .45, o.z, o.r, o.r * .75, o.r, o.ry, tmpCol); });
    og.add(m);
  }
}
function loadZone(idx) {
  zoneIdx = idx; zoneD = maps[idx] || genZone(idx); roadX = makeRoad(zoneD);
  if (zone) { disposeGroup(zone.group); disposeGroup(zone.objGroup); scene.remove(zone.group); scene.remove(zone.objGroup); }
  zone = { group: new THREE.Group(), objGroup: new THREE.Group(), dyn: { lamps: [], grids: [] }, name: NAMES[hash(idx + 3) % NAMES.length] };
  scene.add(zone.group); scene.add(zone.objGroup);
  if (typeof clearEnemies === 'function') clearEnemies();
  buildStatic(zoneD); buildObjs(); build.sel = -1;
  $('zname').textContent = zone.name;
}

/* ---------- player ---------- */
let P = null;
const playerG = new THREE.Group(); scene.add(playerG);
const legs = [], arms = [];
(function () {
  const part = (mat, w, h, d, x, y, z, parent) => { const m = new THREE.Mesh(G.box, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; (parent || playerG).add(m); return m; };
  part(M.cloth, .28, .62, .44, 0, 1.1, 0); part(M.pack, .24, .5, .36, -.24, 1.14, 0);
  const head = new THREE.Mesh(G.sphere, M.skin); head.scale.setScalar(.3); head.position.set(.02, 1.58, 0); head.castShadow = true; playerG.add(head);
  part(M.dark, .34, .09, .34, .02, 1.72, 0);
  for (const z of [-.11, .11]) { const lg = new THREE.Group(); lg.position.set(0, .8, z); const l = part(M.steel, .17, .8, .17, 0, -.4, 0, lg); legs.push(lg); playerG.add(lg); }
  for (const z of [-.29, .29]) { const ag = new THREE.Group(); ag.position.set(0, 1.34, z); part(M.cloth, .46, .13, .13, .22, 0, 0, ag); arms.push(ag); playerG.add(ag); }
  const fl = part(M.dark, .3, .09, .09, .5, 1.3, .22); fl.castShadow = false;
  part(M.lamp, .05, .11, .11, .68, 1.3, .22).castShadow = false;
})();
function newPlayer(x, z) { P = { hp: 100, dead: false, x, z, aim: -Math.PI / 2, light: true, ph: 0, speed: 0, step: 0 }; }

/* ---------- input ---------- */
const keys = {}, mouse = { x: 0, y: 0, used: false }, st = { move: { id: -1, ox: 0, oy: 0, x: 0, y: 0, el: null }, aim: { id: -1, ox: 0, oy: 0, x: 0, y: 0, el: null } };
let touchMode = window.matchMedia && matchMedia('(pointer: coarse)').matches, playing = false, transitioning = false;
const STICK_R = 64;
window.addEventListener('keydown', e => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!keys[e.code] && playing) { if (e.code === 'KeyF') toggleLight(); else if (e.code === 'KeyB') setBuild(build.on && build.mode === 'play' ? null : 'play'); else if (e.code === 'KeyE') setBuild(build.on && build.mode === 'dev' ? null : 'dev'); else if (build.on && (e.code === 'Delete' || e.code === 'Backspace')) selAct('del'); else if (build.on && e.code === 'KeyR') selAct('rr'); } keys[e.code] = true; });
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
function mkStickEl() { const d = document.createElement('div'); d.className = 'stick'; d.innerHTML = '<i></i>'; d.hidden = true; document.body.appendChild(d); return d; }
st.move.el = mkStickEl(); st.aim.el = mkStickEl();
function drawStick(s) {
  if (s.id === -1) { s.el.hidden = true; return; }
  const vx = s.x - s.ox, vy = s.y - s.oy, l = Math.hypot(vx, vy), k = l > STICK_R ? STICK_R / l : 1;
  s.el.hidden = false; s.el.style.left = s.ox + 'px'; s.el.style.top = s.oy + 'px';
  s.el.firstChild.style.transform = `translate(${vx * k}px,${vy * k}px)`;
}
canvas.addEventListener('pointerdown', e => {
  if (!playing) return;
  if (e.pointerType === 'mouse') {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true;
    if (build.on && e.button === 0 && build.ptr === -1) { editDown(e.clientX, e.clientY, e.pointerId); try { canvas.setPointerCapture(e.pointerId); } catch (er) { } }
    return;
  }
  touchMode = true;
  if (build.on && e.clientX >= W * .4) { if (build.ptr === -1) { editDown(e.clientX, e.clientY, e.pointerId); try { canvas.setPointerCapture(e.pointerId); } catch (er) { } } return; }
  const s = e.clientX < (build.on ? W * .4 : W / 2) ? st.move : st.aim;
  if (s.id !== -1) return;
  s.id = e.pointerId; s.ox = s.x = e.clientX; s.oy = s.y = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
});
canvas.addEventListener('pointermove', e => {
  if (build.ptr === e.pointerId) editMove(e.clientX, e.clientY);
  if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; return; }
  for (const s of [st.move, st.aim]) if (s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; }
});
const endPtr = e => { if (build.ptr === e.pointerId) editUp(); for (const s of [st.move, st.aim]) if (s.id === e.pointerId) s.id = -1; };
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
function toggleLight() { P.light = !P.light; $('bLight').classList.toggle('on', P.light); }
$('bLight').addEventListener('click', () => { if (playing) toggleLight(); });
$('bTime').addEventListener('click', () => { hour = (hour + 3) % 24; });

/* ---------- build mode ----------
   play: grid building on plots, like a sandbox base (floor, walls on cell edges, furniture, upgrades, materials)
   dev : free placement of world objects anywhere */
const build = { on: false, mode: 'play', pal: 'tree', tab: 'floor', item: null, ghost: null, rot: 0, sel: -1, ptr: -1, dx: 0, dz: 0, plot: null, dirty: false, last: 0, why: '' };
const DEVPAL = [['select', 'ВЫБОР'], ['tree', 'ДЕРЕВО'], ['rock', 'КАМЕНЬ'], ['bush', 'КУСТ'], ['crate', 'ЯЩИК'], ['car', 'МАШИНА'], ['house', 'ДОМ'], ['garage', 'ГАРАЖ'], ['fence', 'ЗАБОР'], ['lamp', 'ФОНАРЬ'], ['plot', 'УЧАСТОК']];
const TNAME = { tree: 'Дерево', rock: 'Камень', bush: 'Куст', crate: 'Ящик', car: 'Машина', house: 'Дом', garage: 'Гараж', fence: 'Забор', lamp: 'Фонарь', plot: 'Участок' };
const RECT_T = { house: 1, garage: 1, plot: 1 }, ALIGN_T = { house: 1, garage: 1, fence: 1, car: 1, lamp: 1 }, SCALE_T = { tree: 1, rock: 1, bush: 1, crate: 1 };
const isPiece = o => !!o && (o.t === 'floor' || o.t === 'wall' || o.t === 'furn');

/* materials and catalogue */
const RES = { w: 'Доски', t: 'Брезент', m: 'Металл' };
let inv = { w: 40, t: 20, m: 20 };
try { const s = JSON.parse(localStorage.getItem('empty-road-inv-v1')); if (s && [s.w, s.t, s.m].every(Number.isFinite)) inv = s; } catch (e) { }
let invTm = 0;
let ammo = 24; try { const a = JSON.parse(localStorage.getItem('empty-road-ammo-v1')); if (Number.isFinite(a)) ammo = clamp(a, 0, 99); } catch (e) { }
const car = { x: 0, z: 0, ang: -Math.PI / 2, v: 0, steer: 0, fuel: 70, hp: 100, zone: 0, in: false, cans: 1, broken: false, placed: false, col: null, braking: false };
try { const c = JSON.parse(localStorage.getItem('empty-road-car-v1')); if (c && [c.x, c.z, c.ang, c.fuel, c.hp, c.zone, c.cans].every(Number.isFinite)) Object.assign(car, { x: c.x, z: c.z, ang: c.ang, fuel: clamp(c.fuel, 0, 100), hp: clamp(c.hp, 0, 100), zone: c.zone, cans: clamp(c.cans, 0, 99), broken: c.hp <= 0, placed: true }); } catch (e) { }
function saveCar() { try { localStorage.setItem('empty-road-car-v1', JSON.stringify({ x: car.x, z: car.z, ang: car.ang, fuel: car.fuel, hp: car.hp, zone: car.zone, cans: car.cans })); } catch (e) { } }
const SETK = 'empty-road-settings-v1';
const settings = { drive: 'split', sens: 1, dev: false, hudClock: true, hudRes: true, sound: true, shDay: true, shTorch: true };
try { const o = JSON.parse(localStorage.getItem(SETK)); if (o && typeof o === 'object') for (const k in settings) if (k in o && typeof o[k] === typeof settings[k]) settings[k] = o[k]; } catch (e) { }
function saveAmmo() { try { localStorage.setItem('empty-road-ammo-v1', JSON.stringify(ammo)); } catch (e) { } }
function saveInv() { clearTimeout(invTm); invTm = setTimeout(() => { try { localStorage.setItem('empty-road-inv-v1', JSON.stringify(inv)); } catch (e) { } }, 300); }
const affordable = c => Object.keys(c).every(k => inv[k] >= c[k]);
const costStr = c => Object.keys(c).map(k => RES[k] + ' ' + c[k]).join(', ');
const ITEMS = [
  { id: 'floor', tab: 'floor', t: 'floor', col: '#7a6240', names: ['Пол из паллет', 'Бетонная плита', 'Металлический настил'], cost: [{ w: 2 }, { w: 2, m: 1 }, { m: 3 }] },
  { id: 'wall', tab: 'wall', t: 'wall', k: 'solid', col: '#66774a', names: ['Стена из брезента', 'Стена из досок', 'Стена из металла'], cost: [{ t: 2, w: 1 }, { w: 3 }, { m: 3 }] },
  { id: 'window', tab: 'wall', t: 'wall', k: 'window', col: '#7fa6c8', names: ['Стена с окном из брезента', 'Стена с окном из досок', 'Стена с окном из металла'], cost: [{ t: 2, w: 2 }, { w: 3, m: 1 }, { m: 4 }] },
  { id: 'door', tab: 'wall', t: 'wall', k: 'door', col: '#8a6a45', names: ['Стена с дверью из брезента', 'Стена с дверью из досок', 'Стена с дверью из металла'], cost: [{ t: 1, w: 3 }, { w: 4, m: 1 }, { m: 5 }] },
  { id: 'crate', tab: 'furn', t: 'furn', k: 'crate', col: '#6a5039', names: ['Ящик для лута', 'Усиленный ящик', 'Металлический сейф'], cost: [{ w: 4 }, { w: 3, m: 2 }, { m: 6 }] },
  { id: 'bed', tab: 'furn', t: 'furn', k: 'bed', col: '#8a8f7a', names: ['Спальник', 'Кровать', 'Койка с матрасом'], cost: [{ t: 3, w: 1 }, { w: 4, t: 2 }, { w: 4, m: 2, t: 3 }] },
  { id: 'bench', tab: 'furn', t: 'furn', k: 'bench', col: '#5e4a36', names: ['Стол', 'Верстак', 'Мастерская'], cost: [{ w: 5 }, { w: 4, m: 2 }, { m: 6 }] },
  { id: 'lamp', tab: 'furn', t: 'furn', k: 'lamp', col: '#ffc27a', names: ['Лампа на стойке', 'Уличный фонарь', 'Прожектор'], cost: [{ w: 2, m: 1 }, { m: 2 }, { m: 4 }] }
];
const itemOf = o => ITEMS.find(i => i.t === o.t && (o.t === 'floor' || i.k === o.k));
const TABS = [['floor', 'ПОЛ'], ['wall', 'СТЕНЫ'], ['furn', 'МЕБЕЛЬ'], ['clear', 'РАСЧИСТКА'], ['select', 'ВЫБОР']];

/* grid helpers */
const pieceKey = o => o.t === 'floor' ? 'f' + o.gx + ',' + o.gz : o.t === 'wall' ? 'w' + o.gx + ',' + o.gz + o.e : 'm' + o.gx + ',' + o.gz;
function findPiece(key) { return zoneD.objs.findIndex(o => isPiece(o) && pieceKey(o) === key); }
function pieceRect(o) { return o.t === 'wall' ? (o.e === 'n' ? [o.gx * CS, o.gz * CS, (o.gx + 1) * CS, o.gz * CS] : [o.gx * CS, o.gz * CS, o.gx * CS, (o.gz + 1) * CS]) : [o.gx * CS, o.gz * CS, (o.gx + 1) * CS, (o.gz + 1) * CS]; }
function plotFor(o) { const [x0, z0, x1, z1] = pieceRect(o), e = 1e-6; return zoneD.objs.find(p => p.t === 'plot' && x0 >= p.x - p.w / 2 - e && x1 <= p.x + p.w / 2 + e && z0 >= p.z - p.d / 2 - e && z1 <= p.z + p.d / 2 + e) || null; }
function pieceDist(o, x, z) {
  const [x0, z0, x1, z1] = pieceRect(o);
  if (o.t === 'wall') { const d = Math.hypot(x - clamp(x, x0, x1), z - clamp(z, z0, z1)); return d < .55 ? d : null; }
  return x >= x0 && x <= x1 && z >= z0 && z <= z1 ? (o.t === 'furn' ? .3 : .8) : null;
}
function pickPiece(x, z) { let best = -1, bd = 1e9; zoneD.objs.forEach((o, i) => { if (!isPiece(o)) return; const d = pieceDist(o, x, z); if (d !== null && d < bd) { bd = d; best = i; } }); return best; }
function ghostObj() {
  const it = build.item, g = build.ghost; if (!it || !g) return null;
  if (it.t === 'floor') return { t: 'floor', gx: g.gx, gz: g.gz, lv: 1 };
  if (it.t === 'furn') return { t: 'furn', k: it.k, gx: g.gx, gz: g.gz, rot: g.rot || 0, lv: 1 };
  const o = { t: 'wall', k: it.k, lv: 1 }, s = g.side;
  if (s === 0) { o.gx = g.gx; o.gz = g.gz; o.e = 'n'; } else if (s === 1) { o.gx = g.gx + 1; o.gz = g.gz; o.e = 'w'; } else if (s === 2) { o.gx = g.gx; o.gz = g.gz + 1; o.e = 'n'; } else { o.gx = g.gx; o.gz = g.gz; o.e = 'w'; }
  return o;
}
function ghostWhy(o, it) { if (!plotFor(o)) return 'Только внутри участка'; if (findPiece(pieceKey(o)) >= 0) return 'Здесь уже занято'; if (!affordable(it.cost[0])) return 'Не хватает материалов'; return ''; }

/* scene helpers: selection rings, ghost */
const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.14, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb347, depthTest: false, transparent: true, opacity: .9 }));
ring.renderOrder = 10; ring.visible = false; ring.position.y = .12; scene.add(ring);
const ringBox = new THREE.Group(); ringBox.visible = false; scene.add(ringBox);
const rbMat = new THREE.MeshBasicMaterial({ color: 0xffb347, depthTest: false, transparent: true, opacity: .9 }); let rbKey = '';
function setRingBox(w, d) {
  const k = w + 'x' + d; if (k === rbKey) return; rbKey = k;
  while (ringBox.children.length) { const c = ringBox.children[0]; ringBox.remove(c); c.geometry.dispose(); }
  const add = (x, z, sx, sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, .05, sz), rbMat); m.position.set(x, .16, z); m.renderOrder = 10; ringBox.add(m); };
  add(0, -d / 2, w, .2); add(0, d / 2, w, .2); add(-w / 2, 0, .2, d); add(w / 2, 0, .2, d);
}
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x59d98a, transparent: true, opacity: .5, depthWrite: false });
const ghostMesh = new THREE.Mesh(G.box, ghostMat); ghostMesh.visible = false; ghostMesh.renderOrder = 9; scene.add(ghostMesh);
function dims(o) { return o.t === 'plot' ? [o.w, o.d] : [SPEC[o.t].w, SPEC[o.t].d]; }
function updateRings() {
  const o = build.on && build.sel >= 0 ? zoneD.objs[build.sel] : null;
  ring.visible = ringBox.visible = false;
  if (!o) return;
  if (isPiece(o)) {
    const [x0, z0, x1, z1] = pieceRect(o), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    setRingBox(o.t === 'wall' ? (o.e === 'n' ? CS + .2 : .5) : CS + .2, o.t === 'wall' ? (o.e === 'n' ? .5 : CS + .2) : CS + .2);
    ringBox.position.set(cx, 0, cz); ringBox.rotation.y = 0; ringBox.visible = true;
  } else if (RECT_T[o.t]) { const [w, d] = dims(o); setRingBox(w + .6, d + .6); ringBox.position.set(o.x, 0, o.z); ringBox.rotation.y = o.t === 'plot' ? 0 : (o.ry || 0); ringBox.visible = true; }
  else { const r = Math.max(.9, objRadius(o) * .9); ring.position.set(o.x, .12, o.z); ring.scale.set(r, 1, r); ring.visible = true; }
}
function updateGhost() {
  const o = build.on && build.mode === 'play' && (build.tab === 'floor' || build.tab === 'wall' || build.tab === 'furn') ? ghostObj() : null;
  ghostMesh.visible = !!o; $('gbar').hidden = !o;
  if (!o) { build.why = ''; return; }
  const it = build.item, why = ghostWhy(o, it); build.why = why; $('gwhy').textContent = why;
  ghostMat.color.setHex(why ? 0xff5a36 : 0x59d98a);
  const [x0, z0, x1, z1] = pieceRect(o), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (o.t === 'floor') { ghostMesh.scale.set(CS - .04, .16, CS - .04); ghostMesh.position.set(cx, .1, cz); ghostMesh.rotation.y = 0; }
  else if (o.t === 'wall') { ghostMesh.scale.set(CS, WH, .22); ghostMesh.position.set(cx, WH / 2, cz); ghostMesh.rotation.y = o.e === 'n' ? 0 : Math.PI / 2; }
  else { const sz = o.k === 'bed' ? [1, .7, 1.9] : o.k === 'bench' ? [1.8, 1, .9] : o.k === 'lamp' ? [.5, 2.2, .5] : [1.3, 1.1, 1.3]; ghostMesh.scale.set(sz[0], sz[1], sz[2]); ghostMesh.position.set(cx, sz[1] / 2, cz); ghostMesh.rotation.y = (o.rot || 0) * Math.PI / 2; }
}
function groundAt(cx, cy) { ndc.set(cx / W * 2 - 1, -(cy / H) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? hit : null; }
function objRadius(o) { switch (o.t) { case 'tree': return .5 * o.s + .5; case 'rock': return o.r + .4; case 'bush': return o.s * .8 + .3; case 'crate': return o.s * .8 + .2; case 'car': return 2.6; case 'fence': return 1.7; case 'lamp': return 1; } return 1; }

/* dev mode: free objects */
function hitScore(o, x, z, pass) {
  if (isPiece(o)) { if (pass !== 0) return null; const d = pieceDist(o, x, z); return d === null ? null : d - 1; }
  if (o.t === 'plot') return pass === 2 && Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2 ? 0 : null;
  if (o.t === 'house' || o.t === 'garage') {
    if (pass !== 1) return null;
    const sp = SPEC[o.t], th = o.ry || 0, dx = x - o.x, dz = z - o.z, lx = dx * Math.cos(th) - dz * Math.sin(th), lz = dx * Math.sin(th) + dz * Math.cos(th);
    return Math.abs(lx) < sp.w / 2 + .3 && Math.abs(lz) < sp.d / 2 + .3 ? 0 : null;
  }
  if (pass !== 0) return null;
  const d = Math.hypot(o.x - x, o.z - z) - objRadius(o); return d < 0 ? d : null;
}
function pickObj(x, z) {
  const only = build.pal === 'select' ? null : build.pal;
  for (let pass = 0; pass < 3; pass++) {
    let best = -1, bd = 1e9;
    zoneD.objs.forEach((o, i) => { if (only && o.t !== only) return; const sc = hitScore(o, x, z, pass); if (sc !== null && sc < bd) { bd = sc; best = i; } });
    if (best >= 0) return best;
  }
  return -1;
}
function makeObj(t, x, z) {
  const f = v => +v.toFixed(2), c = () => +Math.random().toFixed(3), o = { t, x: f(x), z: f(z) };
  if (t === 'tree') { o.s = f(rr(.9, 1.4)); o.ry = f(rr(0, TAU)); o.c = c(); }
  else if (t === 'rock') { o.r = f(rr(.7, 1.4)); o.ry = f(rr(0, TAU)); o.c = c(); }
  else if (t === 'bush') { o.s = f(rr(.6, 1)); o.ry = f(rr(0, TAU)); o.c = c(); }
  else if (t === 'crate') { o.s = 1; o.ry = 0; }
  else if (t === 'car') { o.ry = 0; o.c = c(); }
  else if (t === 'house' || t === 'garage') { o.ry = 0; o.hh = [1, 1, 1]; }
  else if (t === 'fence' || t === 'lamp') o.ry = 0;
  else if (t === 'plot') { o.x = Math.round(x / 2) * 2; o.z = Math.round(z / 2) * 2; o.w = 32; o.d = 24; }
  if (ALIGN_T[t]) alignRoad(o);
  return o;
}
function touchEdit() { maps[zoneIdx] = zoneD; saveMaps(); build.dirty = true; }
function rebuildNow() { build.dirty = false; build.last = performance.now(); buildObjs(); }
function updateSelUI() {
  const o = build.on && build.sel >= 0 ? zoneD.objs[build.sel] : null;
  $('sel').hidden = !o; if (!o) return;
  const piece = isPiece(o), it = piece ? itemOf(o) : null, lv = piece ? lvOf(o) : 0;
  $('selT').textContent = piece ? it.names[lv - 1] + ' · ур. ' + lv : (TNAME[o.t] || '');
  document.querySelectorAll('#sel .pb').forEach(b => {
    const a = b.dataset.a;
    b.hidden = a === 'rl' ? (piece || o.t === 'plot') : a === 'rr' ? (piece ? o.t !== 'furn' : o.t === 'plot') : a === 'road' ? (piece || !ALIGN_T[o.t]) : (a === 'big' || a === 'small') ? (piece ? true : !(SCALE_T[o.t] || o.t === 'plot')) : a === 'up' ? !(piece && lv < 3) : false;
    if (a === 'up' && piece && lv < 3) b.textContent = 'УЛУЧШИТЬ · ' + costStr(it.cost[lv]);
    if (a === 'del') b.textContent = piece ? 'УБРАТЬ' : 'УДАЛИТЬ';
  });
}
function updateRes() {
  $('res').textContent = Object.keys(RES).map(k => RES[k] + ' ' + inv[k]).join(' · ') + ' · Патроны ' + ammo + ' · Канистры ' + car.cans; $('bFire').firstChild.nextSibling.textContent = ammo;
  if (build.on && build.mode === 'play') buildSide();
}
function toastSmall(t) { banner(t, 1800, true); }

/* play mode: grid building */
function setGhostFrom(p) {
  const gx = Math.floor(p.x / CS), gz = Math.floor(p.z / CS), fx = p.x / CS - gx - .5, fz = p.z / CS - gz - .5;
  const side = Math.abs(fx) > Math.abs(fz) ? (fx < 0 ? 3 : 1) : (fz < 0 ? 0 : 2);
  build.ghost = { gx, gz, side: build.item && build.item.t === 'wall' ? side : 0, rot: build.rot };
}
function pickNatural(x, z) {
  let best = -1, bd = 0;
  zoneD.objs.forEach((o, i) => { if (o.t !== 'tree' && o.t !== 'rock' && o.t !== 'bush') return; if (!plotAt(o.x, o.z, 0)) return; const d = Math.hypot(o.x - x, o.z - z) - objRadius(o); if (d < bd) { bd = d; best = i; } });
  return best;
}
function playDown(cx, cy, id) {
  const p = groundAt(cx, cy); if (!p) return;
  if (build.tab === 'clear') {
    const i = pickNatural(p.x, p.z);
    if (i < 0) { toastSmall('Коснитесь дерева, камня или куста на участке'); return; }
    const o = zoneD.objs[i]; let msg = 'Убрано';
    if (o.t === 'tree') { inv.w += 6; msg = '+6 Доски'; saveInv(); }
    zoneD.objs.splice(i, 1); touchEdit(); rebuildNow(); updateRes(); toastSmall(msg); return;
  }
  if (build.tab === 'select') {
    const i = pickPiece(p.x, p.z); build.sel = i; updateSelUI(); if (i < 0) toastSmall('Коснитесь постройки'); return;
  }
  if (!build.item) return;
  setGhostFrom(p); build.ptr = id;
}
function playMove(cx, cy) {
  if (build.tab === 'select' || build.tab === 'clear' || !build.item || !build.ghost) return;
  const p = groundAt(cx, cy); if (p) setGhostFrom(p);
}
function confirmGhost() {
  const o = ghostObj(); if (!o) return;
  const why = ghostWhy(o, build.item);
  if (why) { toastSmall(why); return; }
  const c = build.item.cost[0]; for (const k in c) inv[k] -= c[k]; saveInv();
  zoneD.objs.push(o); touchEdit(); rebuildNow(); updateRes();
}
$('gOk').addEventListener('click', confirmGhost);
$('gNo').addEventListener('click', () => { build.ghost = null; });
$('gRot').addEventListener('click', () => {
  if (!build.item) return;
  if (build.item.t === 'wall') { if (build.ghost) build.ghost.side = (build.ghost.side + 1) % 4; }
  else { build.rot = (build.rot + 1) % 4; if (build.ghost) build.ghost.rot = build.rot; }
});
function buildSide() {
  const tabs = $('tabs'), list = $('blist'); tabs.textContent = ''; list.textContent = '';
  TABS.forEach(([k, n]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tb2' + (k === build.tab ? ' on' : ''); b.textContent = n;
    b.addEventListener('click', () => { build.tab = k; build.ghost = null; build.sel = -1; build.item = ITEMS.find(i => i.tab === k) || null; buildSide(); updateSelUI(); });
    tabs.appendChild(b);
  });
  if (build.tab === 'clear' || build.tab === 'select') {
    const p = document.createElement('p'); p.textContent = build.tab === 'clear' ? 'Коснитесь дерева, камня или куста внутри участка, чтобы убрать. С дерева получите доски.' : 'Коснитесь постройки: её можно улучшить, повернуть или убрать.'; list.appendChild(p); return;
  }
  ITEMS.filter(i => i.tab === build.tab).forEach(it => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bi' + (build.item === it ? ' on' : '') + (affordable(it.cost[0]) ? '' : ' off');
    b.innerHTML = '<i class="sw" style="background:' + it.col + '"></i><span class="bn">' + it.names[0] + '</span><span class="bc">' + costStr(it.cost[0]) + '</span>';
    b.addEventListener('click', () => { build.item = it; build.ghost = build.ghost ? Object.assign(build.ghost, { side: build.ghost.side || 0 }) : null; buildSide(); });
    list.appendChild(b);
  });
}

/* shared pointer entry points */
function editDown(cx, cy, id) {
  if (build.mode === 'play') { playDown(cx, cy, id); return; }
  const p = groundAt(cx, cy); if (!p) return;
  const x = p.x, z = p.z, i = pickObj(x, z);
  if (i >= 0) {
    build.sel = i; const o = zoneD.objs[i]; build.dx = o.x - x; build.dz = o.z - z; build.plot = null;
    if (isPiece(o)) { build.ptr = -1; updateSelUI(); return; }
  } else if (build.pal !== 'select') {
    zoneD.objs.push(makeObj(build.pal, x, z)); build.sel = zoneD.objs.length - 1; build.dx = 0; build.dz = 0; touchEdit(); rebuildNow();
  } else build.sel = -1;
  build.ptr = id; updateSelUI();
}
function editMove(cx, cy) {
  if (build.mode === 'play') { playMove(cx, cy); return; }
  if (build.sel < 0) return; const p = groundAt(cx, cy); if (!p) return;
  const o = zoneD.objs[build.sel]; if (!o || isPiece(o)) return;
  let nx = p.x + build.dx, nz = p.z + build.dz;
  if (o.t === 'plot') { nx = Math.round(nx / 2) * 2; nz = Math.round(nz / 2) * 2; }
  o.x = +clamp(nx, -S / 2 - 10, S / 2 + 10).toFixed(2); o.z = +clamp(nz, -S / 2 - 10, S / 2 + 10).toFixed(2); touchEdit();
}
function editUp() { build.ptr = -1; if (build.dirty) rebuildNow(); }
function selAct(a) {
  if (build.sel < 0) return; const o = zoneD.objs[build.sel]; if (!o) return;
  const step = Math.PI / 12;
  if (isPiece(o)) {
    const it = itemOf(o), lv = lvOf(o);
    if (a === 'del') { if (build.mode === 'play') { const c = it.cost[0]; for (const k in c) inv[k] += Math.floor(c[k] / 2); saveInv(); } zoneD.objs.splice(build.sel, 1); build.sel = -1; }
    else if (a === 'rr') { if (o.t === 'furn') o.rot = ((o.rot || 0) + 1) % 4; }
    else if (a === 'up') { if (lv >= 3) return; const c = it.cost[lv]; if (!affordable(c)) { toastSmall('Не хватает материалов'); return; } for (const k in c) inv[k] -= c[k]; saveInv(); o.lv = lv + 1; }
    touchEdit(); rebuildNow(); updateRes(); updateSelUI(); return;
  }
  if (a === 'del') { zoneD.objs.splice(build.sel, 1); build.sel = -1; }
  else if (a === 'rl' || a === 'rr') { if (o.t !== 'plot') o.ry = normAng((o.ry || 0) + (a === 'rr' ? step : -step)); }
  else if (a === 'road') { if (ALIGN_T[o.t]) alignRoad(o); }
  else { const k = a === 'big' ? 1.15 : 1 / 1.15; if (o.t === 'plot') { o.w = clamp(o.w + (a === 'big' ? 4 : -4), 12, 80); o.d = clamp(o.d + (a === 'big' ? 4 : -4), 8, 80); } else if (o.s != null) o.s = +clamp(o.s * k, .4, 3.2).toFixed(2); else if (o.r != null) o.r = +clamp(o.r * k, .4, 3.2).toFixed(2); }
  touchEdit(); rebuildNow(); updateSelUI();
}
function buildPalette() {
  const el = $('pal'); el.textContent = '';
  DEVPAL.forEach(([k, name]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pb' + (k === build.pal ? ' on' : ''); b.textContent = name; b.addEventListener('click', () => { build.pal = k; el.querySelectorAll('.pb').forEach(x => x.classList.toggle('on', x === b)); }); el.appendChild(b); });
}
function setBuild(mode) {
  const on = !!mode; build.on = on; build.ptr = -1; build.ghost = null; build.sel = -1;
  if (on) {
    build.mode = mode; st.aim.id = -1;
    if (mode === 'dev') { build.pal = 'tree'; buildPalette(); } else { build.tab = 'floor'; build.item = ITEMS[0]; buildSide(); }
  } else ring.visible = ringBox.visible = false;
  $('bBuild').classList.toggle('on', on && mode === 'play'); $('bEdit').classList.toggle('on', on && mode === 'dev');
  $('bp').hidden = !on; $('bp').classList.toggle('play', on && mode === 'play'); $('bside').hidden = !(on && mode === 'play'); $('pal').hidden = mode !== 'dev'; $('bData').hidden = !(on && mode === 'dev');
  if (on) banner(mode === 'play' ? 'Стройте внутри рамки: выберите предмет справа, коснитесь клетки и подтвердите галочкой' : 'Редактор мира: ставьте что угодно где угодно', 4200, true);
  updateSelUI();
}
document.querySelectorAll('#sel .pb').forEach(b => b.addEventListener('click', () => selAct(b.dataset.a)));
$('bBuild').addEventListener('click', () => { if (playing && !car.in) setBuild(build.on && build.mode === 'play' ? null : 'play'); });
$('bEdit').addEventListener('click', () => { if (playing && !car.in) setBuild(build.on && build.mode === 'dev' ? null : 'dev'); });
updateRes();

/* data dialog: copy / paste the zone as text */
const dlg = $('dlg'), dta = $('dta'), dmsg = $('dmsg');
$('bData').addEventListener('click', () => { dta.value = JSON.stringify(zoneD); dmsg.textContent = 'Это карта текущей локации. Скопируйте и отправьте мне, чтобы я встроил её в игру.'; dlg.hidden = false; });
$('dClose').addEventListener('click', () => { dlg.hidden = true; });
$('dCopy').addEventListener('click', () => {
  const done = () => { dmsg.textContent = 'Скопировано'; };
  const fallback = () => { dta.focus(); dta.select(); try { document.execCommand('copy'); done(); } catch (e) { dmsg.textContent = 'Выделите текст и скопируйте вручную'; } };
  try { navigator.clipboard.writeText(dta.value).then(done, fallback); } catch (e) { fallback(); }
});
$('dApply').addEventListener('click', () => {
  try {
    const d = JSON.parse(dta.value);
    if (!d || d.v !== 3 || !Array.isArray(d.objs) || d.objs.length > 5000) throw new Error('формат');
    const f = Number.isFinite;
    if (![d.rp, d.amp, d.fr, d.seed].every(f)) throw new Error('дорога');
    const okPiece = o => o.t === 'floor' ? f(o.gx) && f(o.gz) : o.t === 'wall' ? f(o.gx) && f(o.gz) && (o.e === 'n' || o.e === 'w') && ['solid', 'window', 'door'].includes(o.k) : o.t === 'furn' ? f(o.gx) && f(o.gz) && ['crate', 'bed', 'bench', 'lamp'].includes(o.k) : true;
    d.objs = d.objs.filter(o => o && TYPES.includes(o.t) && okPiece(o) && (isPiece(o) || (f(o.x) && f(o.z))) && (o.t !== 'plot' || (f(o.w) && f(o.d)))).map(o => { if (!isPiece(o)) { o.x = clamp(o.x, -S / 2 - 10, S / 2 + 10); o.z = clamp(o.z, -S / 2 - 10, S / 2 + 10); } return o; });
    d.idx = zoneIdx; maps[zoneIdx] = d; saveMaps(); loadZone(zoneIdx); dmsg.textContent = 'Применено: объектов ' + d.objs.length;
  } catch (e) { dmsg.textContent = 'Не получилось прочитать: ' + e.message; }
});
$('dReset').addEventListener('click', () => { delete maps[zoneIdx]; saveMaps(); loadZone(zoneIdx); dta.value = JSON.stringify(zoneD); dmsg.textContent = 'Локация сброшена к исходной'; });

/* fullscreen (works where the browser allows it; the installed app version will do it natively) */
function goFullscreen() {
  try {
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq && !document.fullscreenElement) { const r = rq.call(el); if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }, () => { }); }
    else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  } catch (e) { }
}


/* ---------- transitions ---------- */
let bannerTm = 0;
function banner(text, ms, small) { const b = $('banner'); b.textContent = text; b.classList.toggle('sm', !!small); b.classList.add('on'); clearTimeout(bannerTm); bannerTm = setTimeout(() => b.classList.remove('on'), ms || 2400); }
function changeZone(dir) {
  if (transitioning) return; transitioning = true;
  const fade = $('fade'); fade.classList.add('on');
  setTimeout(() => {
    loadZone(zoneIdx + dir);
    P.z = dir > 0 ? S / 2 - 6 : -S / 2 + 6; P.x = roadX(P.z);
    if (car.in) { car.zone = zoneIdx; car.x = P.x; car.z = P.z; saveCar(); }
    cam.x = P.x; cam.z = P.z;
    fade.classList.remove('on');
    setTimeout(() => { transitioning = false; banner(zone.name, 2600); }, 500);
  }, 550);
}

/* ---------- combat: monsters, pistol with auto-aim, health ---------- */
const EN = { hp: 60, walk: 1.8, run: 4.6, dmg: 10, reach: 1.5, cd: 1.0 };
const FIRE_R = 18, FIRE_CD = .3, DMG = 34;
const eM = { body: new THREE.MeshLambertMaterial({ color: 0x2c211e }), dark: new THREE.MeshLambertMaterial({ color: 0x140f0e }), eye: new THREE.MeshBasicMaterial({ color: 0xff3a1a }), flash: new THREE.MeshBasicMaterial({ color: 0xffffff }) };
const enemies = [], eGroup = new THREE.Group(); scene.add(eGroup);
let spawnT = 5, fireCd = 0, firing = false, hurtT = 0, lastHurt = 99, noTgT = 0;
const tracer = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
tracer.visible = false; scene.add(tracer); let tracerT = 0;
const mflash = glowSprite(scene, 0, 1.3, 0, 1.6, 0xffc070); mflash.material.opacity = 0; let flashT = 0;
(function () { const gun = new THREE.Mesh(G.box, M.dark); gun.scale.set(.34, .12, .09); gun.position.set(.5, 1.26, -.2); playerG.add(gun); })();

function mkEnemy(x, z) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const part = (mat, w, h, d, px, py, pz, par) => { const m = new THREE.Mesh(G.box, mat); m.scale.set(w, h, d); m.position.set(px, py, pz); m.castShadow = true; (par || g).add(m); return m; };
  const body = part(eM.body, 1.15, .5, .55, 0, .72, 0);
  part(eM.body, .45, .38, .4, .78, .86, 0); part(eM.dark, .3, .16, .3, 1.0, .8, 0);
  for (const s of [-1, 1]) part(eM.dark, .12, .22, .1, .7, 1.1, s * .14);
  for (let i = 0; i < 3; i++) part(eM.dark, .14, .22, .12, -.3 + i * .3, 1.05, 0);
  for (const s of [-1, 1]) part(eM.eye, .07, .07, .07, 1.0, .92, s * .12).castShadow = false;
  const lg = []; for (const [lx, lz] of [[.4, .2], [.4, -.2], [-.4, .2], [-.4, -.2]]) { const p = new THREE.Group(); p.position.set(lx, .5, lz); part(eM.dark, .13, .5, .13, 0, -.25, 0, p); g.add(p); lg.push(p); }
  const glow = glowSprite(g, 1.05, .92, 0, 1.5, 0xff2a10); glow.material.opacity = .75;
  g.position.set(x, 0, z); eGroup.add(g);
  const e = { g, body, lg, x, z, ang: Math.random() * TAU, hp: EN.hp, aggro: false, ph: Math.random() * 6, cd: .6, flash: 0, wt: 0, wa: 0, wi: false, slide: 0, sd: 1, dying: 0, fl: false };
  enemies.push(e); return e;
}
function removeEnemy(i) { const e = enemies[i]; eGroup.remove(e.g); disposeGroup(e.g); enemies.splice(i, 1); }
function clearEnemies() { while (enemies.length) removeEnemy(enemies.length - 1); }
function pointSolid(x, z) {
  const cell = cgrid[cidx(z) * GN + cidx(x)];
  for (const b of cell) {
    if (b.k === 0) { if (Math.hypot(x - b.x, z - b.z) < b.r * .8) return true; }
    else if (b.k === 1) { if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; }
    else { const dx = x - b.cx, dz = z - b.cz, lx = dx * b.co - dz * b.si, lz = dx * b.si + dz * b.co; if (Math.abs(lx) < b.hx && Math.abs(lz) < b.hz) return true; }
  }
  return false;
}
function blocked(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / .25);
  for (let i = 2; i < n - 3; i++) { const t = i / n; if (pointSolid(lerp(x0, x1, t), lerp(z0, z1, t))) return true; }
  return false;
}
function trySpawn() {
  for (let k = 0; k < 8; k++) {
    const a = Math.random() * TAU, d = 30 + Math.random() * 14, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
    if (Math.abs(x) > S / 2 - 4 || Math.abs(z) > S / 2 - 4) continue;
    if (nearCircle(x, z, 1.2) || plotAt(x, z, -3)) continue;
    mkEnemy(x, z); return;
  }
}
function updHP() { $('hpb').style.width = P.hp + '%'; $('hpb').style.background = P.hp < 30 ? '#ff5a4a' : '#7fd58a'; }
function hurtPlayer(d) {
  if (P.dead) return; P.hp = Math.max(0, P.hp - d); lastHurt = 0; hurtT = .6; burst(.4, .18, 320, 90); updHP();
  if (P.hp <= 0) { P.dead = true; firing = false; st.move.id = -1; st.aim.id = -1; $('dead').hidden = false; }
}
function respawn() {
  if (car.in) { car.v = 0; leaveCar(); }
  P.hp = 100; P.dead = false; clearEnemies(); P.z = S / 2 - 8; P.x = roadX(P.z); cam.x = P.x; cam.z = P.z; spawnT = 10; $('dead').hidden = true; updHP();
}
function killE(e) {
  e.dying = .001; const got = [];
  if (Math.random() < .65) { const n = 2 + (Math.random() * 3 | 0); ammo = Math.min(99, ammo + n); got.push('+' + n + ' патр.'); }
  if (Math.random() < .45) { const n = 1 + (Math.random() * 3 | 0); inv.t += n; got.push('+' + n + ' Брезент'); }
  if (Math.random() < .3) { const n = 1 + (Math.random() * 2 | 0); inv.m += n; got.push('+' + n + ' Металл'); }
  if (Math.random() < .3) { const n = 2 + (Math.random() * 3 | 0); inv.w += n; got.push('+' + n + ' Доски'); }
  if (Math.random() < .12) { car.cans++; got.push('+1 канистра'); saveCar(); }
  if (got.length) toastSmall(got.join(' · ')); saveInv(); saveAmmo(); updateRes();
}
function growl() {
  if (!AC || muted) return;
  try { const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(45, t + .4); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .06); g.gain.exponentialRampToValueAtTime(.001, t + .45); o.connect(g); g.connect(master); o.start(t); o.stop(t + .5); } catch (e) { }
}
function updEnemies(dt) {
  const cap = nightAmt > .35 ? Math.ceil(nightAmt * 3) + Math.min(3, Math.floor(Math.abs(zoneIdx) / 2)) : 0;
  spawnT -= dt;
  if (spawnT <= 0) { spawnT = 2.5 + Math.random() * 2; let live = 0; for (const e of enemies) if (!e.dying) live++; if (live < cap && !transitioning && !P.dead) trySpawn(); }
  const sense = 15 + (P.light ? 7 : 0) + (P.speed > 5 ? 6 : 0) + (car.in ? 8 + Math.abs(car.v) * 1.5 : 0);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i], dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz);
    if (e.dying) { e.dying += dt; e.g.rotation.x = Math.min(1.5, e.dying * 6); e.g.position.y = -Math.min(.5, e.dying * .5); if (e.dying > 1.2) removeEnemy(i); continue; }
    if (dist > 85 || (dayAmt > .5 && dist > 22)) { removeEnemy(i); continue; }
    if (!P.dead && (e.aggro || dist < sense)) { if (!e.chase) growl(); e.chase = true; } else if (e.chase && (P.dead || dist > 45)) { e.chase = false; e.aggro = false; }
    let ang = e.ang, sp = 0;
    if (e.chase) { ang = Math.atan2(dz, dx); sp = dist > EN.reach * .8 ? EN.run : 0; }
    else { e.wt -= dt; if (e.wt <= 0) { e.wt = 2 + Math.random() * 3; e.wa = Math.random() * TAU; e.wi = Math.random() < .4; } ang = e.wa; sp = e.wi ? 0 : EN.walk; }
    let mv = ang; if (e.slide > 0) { e.slide -= dt; mv += e.sd * 1.3; }
    const ox = e.x, oz = e.z;
    if (sp) { e.x += Math.cos(mv) * sp * dt; e.z += Math.sin(mv) * sp * dt; }
    resolve(e, .5);
    for (let j = i + 1; j < enemies.length; j++) { const o = enemies[j], ddx = e.x - o.x, ddz = e.z - o.z, dd = Math.hypot(ddx, ddz); if (dd < 1 && dd > 1e-3 && !o.dying) { const k = (1 - dd) / 2 / dd; e.x += ddx * k; e.z += ddz * k; o.x -= ddx * k; o.z -= ddz * k; } }
    e.x = clamp(e.x, -S / 2 + 1.5, S / 2 - 1.5); e.z = clamp(e.z, -S / 2 + 1.5, S / 2 - 1.5);
    if (sp && e.slide <= 0 && Math.hypot(e.x - ox, e.z - oz) < sp * dt * .4) { e.slide = .7; e.sd = Math.random() < .5 ? -1 : 1; }
    e.ang += clamp(angDiff(mv, e.ang), -dt * 9, dt * 9);
    e.cd = Math.max(0, e.cd - dt);
    if (e.chase && !P.dead && e.cd <= 0) { if (car.in) { if (Math.hypot(e.x - car.x, e.z - car.z) < 2.8) { e.cd = EN.cd; carHit(4); burst(.25, .1, 600, 150); } } else if (dist < EN.reach) { e.cd = EN.cd; hurtPlayer(EN.dmg - 2 + Math.random() * 4); } }
    e.ph += sp * dt * 2.2; const lk = Math.min(1, sp / 2) * .8;
    for (let k = 0; k < 4; k++) e.lg[k].rotation.z = Math.sin(e.ph + (k === 1 || k === 2 ? Math.PI : 0)) * lk;
    e.flash = Math.max(0, e.flash - dt); const fl = e.flash > 0; if (fl !== e.fl) { e.fl = fl; e.body.material = fl ? eM.flash : eM.body; }
    e.g.position.set(e.x, 0, e.z); e.g.rotation.y = -e.ang;
  }
}
function findTarget() {
  let best = null, bd = 1e9;
  for (const e of enemies) { if (e.dying) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d > FIRE_R || d >= bd) continue; if (blocked(P.x, P.z, e.x, e.z)) continue; best = e; bd = d; }
  return best;
}
function fireShot(tx, tz, target) {
  ammo--; saveAmmo(); updateRes(); fireCd = FIRE_CD;
  const dx = Math.cos(P.aim), dz = Math.sin(P.aim), mx = P.x + dx * .9, mz = P.z + dz * .9, len = Math.max(.5, Math.hypot(tx - mx, tz - mz));
  tracer.visible = true; tracer.position.set((mx + tx) / 2, 1.1, (mz + tz) / 2); tracer.scale.set(len, .05, .05); tracer.rotation.y = -Math.atan2(tz - mz, tx - mx); tracerT = .09;
  mflash.position.set(mx, 1.3, mz); flashT = .06;
  burst(.55, .2, 2600, 260); setTimeout(() => burst(.18, .1, 900, 200), 60);
  for (const e of enemies) if (!e.dying && Math.hypot(e.x - P.x, e.z - P.z) < 30) e.aggro = true;
  if (target) { target.hp -= DMG; target.flash = .1; if (target.hp <= 0) killE(target); }
}
function shoot(t) { P.aim = Math.atan2(t.z - P.z, t.x - P.x); fireShot(t.x, t.z, t); }
function shootFree() {
  // no auto-target: fire along the aim direction; hits the first monster on the line, stops at obstacles
  const dx = Math.cos(P.aim), dz = Math.sin(P.aim); let ex = P.x + dx * FIRE_R, ez = P.z + dz * FIRE_R, hit = null;
  for (let d = 1; d <= FIRE_R; d += .3) {
    const x = P.x + dx * d, z = P.z + dz * d;
    if (d > 1.2 && pointSolid(x, z)) { ex = x; ez = z; break; }
    for (const e of enemies) if (!e.dying && Math.hypot(e.x - x, e.z - z) < .6) { hit = e; break; }
    if (hit) { ex = x; ez = z; break; }
  }
  fireShot(ex, ez, hit);
}
function combatTick(dt) {
  hurtT = Math.max(0, hurtT - dt); $('hurt').style.opacity = Math.min(1, hurtT * 1.3);
  if (tracerT > 0) { tracerT -= dt; tracer.material.opacity = Math.max(0, tracerT / .09); if (tracerT <= 0) tracer.visible = false; }
  if (flashT > 0) { flashT -= dt; mflash.material.opacity = Math.max(0, flashT / .06); } else mflash.material.opacity = 0;
  $('bFire').hidden = build.on || P.dead || car.in; if (build.on) return;
  lastHurt += dt; if (lastHurt > 10 && P.hp < 100 && !P.dead) { P.hp = Math.min(100, P.hp + dt * 1.5); updHP(); }
  updEnemies(dt);
  fireCd = Math.max(0, fireCd - dt); noTgT = Math.max(0, noTgT - dt);
  if ((firing || keys.Space) && !P.dead && !transitioning && !car.in) {
    if (ammo <= 0) { if (noTgT <= 0) { noTgT = 1.2; toastSmall('Патроны кончились'); } }
    else { const t = findTarget(); if (t) { P.aim = Math.atan2(t.z - P.z, t.x - P.x); if (fireCd <= 0) shoot(t); } else if (fireCd <= 0) shootFree(); }
  }
}
const bf = $('bFire');
bf.addEventListener('pointerdown', e => { if (layEdit) return; e.preventDefault(); firing = true; try { bf.setPointerCapture(e.pointerId); } catch (er) { } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) bf.addEventListener(ev, () => { firing = false; });
bf.addEventListener('contextmenu', e => e.preventDefault());
$('bRespawn').addEventListener('click', respawn);

/* ---------- car: driving, fuel, damage, shelter ---------- */
const carG = new THREE.Group(); scene.add(carG); carG.visible = false;
const cm = { body: new THREE.MeshLambertMaterial({ color: 0x4d5a3f }), glass: new THREE.MeshLambertMaterial({ color: 0x0d1218 }), tail: new THREE.MeshBasicMaterial({ color: 0xaa1510 }), head: new THREE.MeshBasicMaterial({ color: 0xfff2cc }) };
const cwheels = [], cfront = [];
(function () {
  box(carG, cm.body, 0, .72, 0, 4.2, .7, 1.9); box(carG, cm.body, -.35, 1.3, 0, 2.1, .62, 1.7); box(carG, cm.glass, -.3, 1.34, 0, 2.14, .4, 1.74, 0, false);
  box(carG, M.dark, 2.1, .5, 0, .16, .3, 1.96); box(carG, M.dark, -2.1, .5, 0, .16, .3, 1.96);
  for (const z of [-.6, .6]) box(carG, cm.head, 2.12, .82, z, .06, .16, .36, 0, false);
  for (const z of [-.65, .65]) box(carG, cm.tail, -2.12, .82, z, .06, .16, .4, 0, false);
  for (const wx of [1.3, -1.3]) for (const wz of [-.95, .95]) { const grp = new THREE.Group(); grp.position.set(wx, .38, wz); const w = new THREE.Mesh(G.wheel, M.dark); w.castShadow = true; grp.add(w); carG.add(grp); cwheels.push(w); if (wx > 0) cfront.push(grp); }
})();
const carHL = [-.6, .6].map(z => glowSprite(carG, 2.4, .85, z, 2.8, 0xfff0c0)), carTL = [-.65, .65].map(z => glowSprite(carG, -2.3, .85, z, 1.7, 0xff2010));
let eng = null, crashT = 0, carSaveT = 0, fuelWarn = 0, carUiKey = '';
function engineOn() {
  if (!AC || eng) return;
  try { const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .0001; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start(); eng = { o, o2, g }; } catch (e) { }
}
function engineOff() { if (eng) { try { const t = AC.currentTime; eng.g.gain.setTargetAtTime(.0001, t, .05); eng.o.stop(t + .4); eng.o2.stop(t + .4); } catch (e) { } eng = null; } }
function carColliders() {
  car.col = null; if (car.in || car.zone !== zoneIdx) return;
  const c = Math.cos(car.ang), s = Math.sin(car.ang); car.col = [addCircle(car.x + c * 1.2, car.z + s * 1.2, 1.1), addCircle(car.x - c * 1.2, car.z - s * 1.2, 1.1)];
}
function carDefault() { car.zone = zoneIdx; car.z = S / 2 - 9.5; car.x = roadX(car.z) + 3.5; car.ang = -Math.PI / 2; car.placed = true; }
function enterCar() {
  if (car.in || car.broken || build.on) return;
  car.in = true; car.v = 0; if (car.col) for (const c of car.col) { c.x = c.z = 1e6; c.r = 0; }
  playerG.visible = false; firing = false; st.aim.id = -1; P.x = car.x; P.z = car.z; P.aim = car.ang; engineOn(); saveCar();
}
function leaveCar() {
  if (!car.in) return;
  if (Math.abs(car.v) > 3) { toastSmall('Остановитесь, чтобы выйти'); return; }
  car.in = false; car.v = 0; engineOff(); playerG.visible = true;
  const c = Math.cos(car.ang), s = Math.sin(car.ang); let best = null;
  for (const side of [-1, 1, 0]) { const x = side ? car.x - s * side * 2.3 : car.x - c * 3.2, z = side ? car.z + c * side * 2.3 : car.z - s * 3.2; if (!nearCircle(x, z, .6)) { best = [x, z]; break; } }
  if (!best) best = [car.x - s * 2.3, car.z + c * 2.3];
  P.x = best[0]; P.z = best[1]; rebuildNow(); saveCar();
}
function breakCar() { car.broken = true; car.hp = 0; if (car.in) { car.v = 0; leaveCar(); } toastSmall('Машина сломана. Нужен металл на ремонт'); }
function carHit(d) { car.hp = Math.max(0, car.hp - d); if (car.hp <= 0 && !car.broken) breakCar(); }
function carFix() {
  const near = car.in || (car.zone === zoneIdx && Math.hypot(P.x - car.x, P.z - car.z) < 5);
  if (!near || Math.abs(car.v) > .5) return;
  if (car.fuel <= 70 && car.cans > 0) { car.cans--; car.fuel = Math.min(100, car.fuel + 35); toastSmall('Заправлено'); }
  else if (car.hp < 100 && inv.m >= 3) { inv.m -= 3; car.hp = Math.min(100, car.hp + 35); car.broken = false; saveInv(); toastSmall('Машина отремонтирована'); }
  saveCar(); updateRes();
}
function carTick(dt, ix, iz, mag) {
  const here = car.zone === zoneIdx || car.in;
  carG.visible = here;
  if (car.in && !transitioning && !P.dead) {
    let thr = 0, str = 0;
    const md = settings.drive, anyTouch = st.move.id !== -1 || st.aim.id !== -1;
    if (md === 'btn') { thr = pedal.gas - pedal.brk; str = pedal.r - pedal.l; }
    else if (md === 'split' && anyTouch) {
      if (st.move.id !== -1) { const vy = st.move.y - st.move.oy; if (Math.abs(vy) > 8) thr = clamp(-vy / (STICK_R * .8), -1, 1); }
      if (st.aim.id !== -1) { const vx = st.aim.x - st.aim.ox; if (Math.abs(vx) > 6) str = clamp(vx / (STICK_R * .8), -1, 1); }
    }
    else if (md === 'one' && st.move.id !== -1) { thr = clamp(-iz * mag * 1.25, -1, 1); str = clamp(ix * mag * 1.25, -1, 1); }
    else if (!anyTouch) { thr = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0); str = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0); }
    if (car.fuel <= 0 || car.broken) { if (thr > 0) thr = 0; if (car.fuel <= 0) { fuelWarn -= dt; if (fuelWarn <= 0) { fuelWarn = 4; toastSmall('Топливо кончилось'); } } }
    const onRoad = Math.abs(car.x - roadX(clamp(car.z, -S / 2, S / 2))) < 4.6, vmax = onRoad ? 20 : 10;
    const tgt = thr > 0 ? thr * vmax : thr < 0 ? thr * 5 : 0;
    const rate = thr === 0 ? (onRoad ? 4 : 7) : (Math.sign(tgt) !== Math.sign(car.v) && Math.abs(car.v) > .3 ? 18 : 7);
    car.v += clamp(tgt - car.v, -rate * dt, rate * dt);
    car.braking = thr !== 0 && Math.sign(thr) !== Math.sign(car.v) && Math.abs(car.v) > 1;
    const sa = str * .5 * settings.sens / (1 + Math.abs(car.v) * .1); car.steer = lerp(car.steer, sa, Math.min(1, dt * 6));
    car.ang += car.v / 2.6 * Math.tan(car.steer) * dt;
    car.x += Math.cos(car.ang) * car.v * dt; car.z += Math.sin(car.ang) * car.v * dt;
    // collisions with the world (three circles along the body)
    crashT = Math.max(0, crashT - dt); let hit = 0;
    for (const d of [1.5, 0, -1.5]) { const o = { x: car.x + Math.cos(car.ang) * d, z: car.z + Math.sin(car.ang) * d }, px = o.x, pz = o.z; resolve(o, 1.0); const dx = o.x - px, dz = o.z - pz; car.x += dx; car.z += dz; hit = Math.max(hit, Math.hypot(dx, dz)); }
    if (hit > .02) { if (Math.abs(car.v) > 2.5 && crashT <= 0) { const dmg = (Math.abs(car.v) - 2) * 2.4; crashT = .35; car.v *= -.25; burst(.5, .25, 500, 80); carHit(dmg); } else car.v *= 1 - Math.min(1, 3 * dt); }
    // run over monsters
    if (Math.abs(car.v) > 5) for (const e of enemies) {
      if (e.dying) continue; if (Math.hypot(e.x - car.x, e.z - car.z) < 2) { e.hp -= Math.abs(car.v) * 10; e.flash = .1; e.aggro = true; car.v *= .94; carHit(1.5); burst(.3, .12, 700, 150); if (e.hp <= 0) killE(e); }
    }
    car.fuel = Math.max(0, car.fuel - dt * (.02 + Math.abs(car.v) * .03 + (thr > 0 ? .05 : 0)));
    P.x = car.x; P.z = car.z; P.aim = car.ang;
    if (eng) { const t = AC.currentTime, k = Math.abs(car.v) / 20, on = car.fuel > 0 && !car.broken; eng.o.frequency.setTargetAtTime(36 + k * 80 + Math.max(0, thr) * 12, t, .1); eng.o2.frequency.setTargetAtTime((36 + k * 80) * .5, t, .1); eng.g.gain.setTargetAtTime(on ? .045 + .06 * k : .0001, t, .1); }
    carSaveT -= dt; if (carSaveT <= 0) { carSaveT = 3; saveCar(); }
  } else if (car.in) { car.v *= Math.max(0, 1 - 4 * dt); }
  if (here) {
    carG.position.set(car.x, 0, car.z); carG.rotation.y = -car.ang;
    for (const w of cwheels) w.rotation.z -= car.v * dt / .38;
    for (const g of cfront) g.rotation.y = -car.steer;
    const hl = (P.light && car.in ? 1 : 0) * nightAmt * .9; for (const s of carHL) s.material.opacity = hl; for (const s of carTL) s.material.opacity = car.in ? .25 + (car.braking ? .6 : 0) : .1 * nightAmt;
  }
  // buttons and hud
  const near = !car.in && car.zone === zoneIdx && Math.hypot(P.x - car.x, P.z - car.z) < 4.6 && !build.on && !P.dead;
  const canFix = (near || (car.in && Math.abs(car.v) < .5)) && ((car.fuel <= 70 && car.cans > 0) || (car.hp < 100 && inv.m >= 3));
  const fixLabel = car.fuel <= 70 && car.cans > 0 ? 'ЗАПРАВИТЬ' : 'ЧИНИТЬ −3 МЕТАЛЛ';
  const key = [near, car.in, canFix, fixLabel, car.broken, build.on, settings.drive].join();
  if (key !== carUiKey) {
    carUiKey = key; const u = $('bUse'); u.hidden = !(near && !car.broken) && !car.in; u.textContent = car.in ? 'ВЫЙТИ' : 'СЕСТЬ'; u.classList.toggle('drv', car.in);
    const f = $('bFix'); f.hidden = !canFix; f.textContent = fixLabel; f.classList.toggle('drv', car.in); $('carhud').hidden = !car.in; $('ped').hidden = !(car.in && settings.drive === 'btn');
  }
  if (car.in) { $('chS').textContent = Math.round(Math.abs(car.v) * 3.6); $('chF').style.width = car.fuel + '%'; $('chF').style.background = car.fuel < 20 ? '#ff5a4a' : '#ffb347'; $('chH').style.width = car.hp + '%'; $('chH').style.background = car.hp < 30 ? '#ff5a4a' : '#7fd58a'; }
}
$('bUse').addEventListener('click', () => { if (!playing || layEdit) return; car.in ? leaveCar() : enterCar(); });
$('bFix').addEventListener('click', () => { if (playing && !layEdit) carFix(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveCar(); });
window.addEventListener('pagehide', saveCar);

/* ---------- settings ---------- */
const pedal = { gas: 0, brk: 0, l: 0, r: 0 };
const DRIVE_HINT = { split: 'Слева стик: вверх газ, вниз тормоз и задний ход. Справа стик: влево и вправо руль.', btn: 'Слева кнопки ГАЗ и ТОРМОЗ, справа кнопки руля ◀ ▶.', one: 'Один левый стик: вверх газ, вниз тормоз, вбок руль.' };
function applySettings() {
  $('bEdit').hidden = !settings.dev; $('bTime').hidden = !settings.dev; $('perf').hidden = !settings.dev;
  if (!settings.dev && build.on && build.mode === 'dev') setBuild(null);
  for (const id of ['clock', 'phase', 'zname']) $(id).hidden = !settings.hudClock;
  $('res').hidden = !settings.hudRes;
  muted = !settings.sound; if (master) master.gain.value = muted ? 0 : .8;
  torch.castShadow = !!settings.shTorch;
  if (!settings.shDay) sun.castShadow = false;
  $('hud').classList.toggle('pedmode', settings.drive === 'btn');
  carUiKey = '';
  document.querySelectorAll('#set .seg').forEach(sg => { const k = sg.dataset.k; sg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[k]) === b.dataset.v)); });
  $('driveHint').textContent = DRIVE_HINT[settings.drive]; $('sens').value = settings.sens; $('sensV').textContent = Number(settings.sens).toFixed(1);
  try { localStorage.setItem(SETK, JSON.stringify(settings)); } catch (e) { }
}
document.querySelectorAll('#set .seg button').forEach(b => b.addEventListener('click', () => {
  const k = b.parentNode.dataset.k, v = b.dataset.v; settings[k] = v === '1' ? true : v === '0' ? false : v; applySettings();
}));
$('sens').addEventListener('input', () => { settings.sens = parseFloat($('sens').value); applySettings(); });
$('bSet').addEventListener('click', () => { $('set').hidden = false; });
$('sClose').addEventListener('click', () => { $('set').hidden = true; });
for (const [id, k] of [['pGas', 'gas'], ['pBrk', 'brk'], ['pL', 'l'], ['pR', 'r']]) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { if (layEdit) return; e.preventDefault(); pedal[k] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (er) { } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => { pedal[k] = 0; el.classList.remove('on'); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- button layout editor ---------- */
const LAYK = 'empty-road-layout-v1';
const CTL = {
  fire: { el: 'bFire', name: 'Огонь', size: 92, fs: 20, cx: 770 / 844, cy: 310 / 390, shape: 'round' },
  use: { el: 'bUse', name: 'Сесть / выйти', size: 84, fs: 17, cx: 770 / 844, cy: 200 / 390, shape: 'round' },
  fix: { el: 'bFix', name: 'Заправить / чинить', size: 90, fs: 12, cx: 770 / 844, cy: 112 / 390, shape: 'round' },
  gas: { el: 'pGas', name: 'Газ', size: 96, fs: 32, cx: 76 / 844, cy: 212 / 390, shape: 'soft' },
  brk: { el: 'pBrk', name: 'Тормоз', size: 96, fs: 32, cx: 76 / 844, cy: 318 / 390, shape: 'soft' },
  left: { el: 'pL', name: 'Руль влево', size: 96, fs: 32, cx: 656 / 844, cy: 318 / 390, shape: 'soft' },
  right: { el: 'pR', name: 'Руль вправо', size: 96, fs: 32, cx: 768 / 844, cy: 318 / 390, shape: 'soft' }
};
let layout = {}, layEdit = false, laySel = null, layDrag = null;
try { const o = JSON.parse(localStorage.getItem(LAYK)); if (o && typeof o === 'object') for (const id in CTL) { const v = o[id]; if (v && [v.cx, v.cy, v.s, v.op].every(Number.isFinite) && ['round', 'soft', 'square'].includes(v.shape)) layout[id] = { cx: clamp(v.cx, .03, .97), cy: clamp(v.cy, .05, .95), s: clamp(v.s, .5, 1.7), op: clamp(v.op, .3, 1), shape: v.shape }; } } catch (e) { }
const layOf = id => Object.assign({ cx: CTL[id].cx, cy: CTL[id].cy, s: 1, shape: CTL[id].shape, op: 1 }, layout[id] || {});
function saveLayout() { try { localStorage.setItem(LAYK, JSON.stringify(layout)); } catch (e) { } }
function applyLayout() {
  for (const id in CTL) {
    const d = CTL[id], o = layOf(id), el = $(d.el), sz = d.size * o.s, s = el.style;
    s.left = (o.cx * W - sz / 2) + 'px'; s.top = (o.cy * H - sz / 2) + 'px'; s.right = 'auto'; s.bottom = 'auto'; s.width = s.height = sz + 'px';
    s.fontSize = (d.fs * o.s) + 'px'; s.borderRadius = o.shape === 'round' ? '50%' : o.shape === 'soft' ? (sz * .24) + 'px' : '6px'; s.opacity = o.op;
  }
}
function selCtl(id) {
  laySel = id; for (const k in CTL) $(CTL[k].el).classList.toggle('sel', k === id);
  const o = id ? layOf(id) : null; $('layName').textContent = id ? CTL[id].name : 'Нажмите на кнопку';
  $('laySize').value = o ? o.s : 1; $('layOp').value = o ? o.op : 1; $('laySize').disabled = $('layOp').disabled = !id;
  document.querySelectorAll('#layShape button').forEach(b => { b.disabled = !id; b.classList.toggle('on', !!o && o.shape === b.dataset.v); });
}
function setLay(id, patch) { layout[id] = Object.assign(layOf(id), patch); applyLayout(); saveLayout(); }
function enterLay() {
  layEdit = true; st.move.id = st.aim.id = -1; firing = false; $('set').hidden = true; $('lay').hidden = false; $('hud').classList.add('layedit');
  for (const id in CTL) $(CTL[id].el).hidden = false; $('ped').hidden = false; selCtl(null); applyLayout();
}
function exitLay() {
  layEdit = false; $('lay').hidden = true; $('hud').classList.remove('layedit'); $('set').hidden = false; carUiKey = '';
  for (const id in CTL) { $(CTL[id].el).classList.remove('sel'); } $('bUse').hidden = $('bFix').hidden = true; $('ped').hidden = true;
}
for (const id in CTL) {
  const el = $(CTL[id].el);
  el.addEventListener('pointerdown', e => {
    if (!layEdit) return; e.preventDefault(); e.stopImmediatePropagation(); selCtl(id); const o = layOf(id);
    layDrag = { id, pid: e.pointerId, dx: o.cx * W - e.clientX, dy: o.cy * H - e.clientY }; try { el.setPointerCapture(e.pointerId); } catch (er) { }
  }, true);
  el.addEventListener('pointermove', e => {
    if (!layEdit || !layDrag || layDrag.pid !== e.pointerId) return;
    setLay(layDrag.id, { cx: clamp((e.clientX + layDrag.dx) / W, .03, .97), cy: clamp((e.clientY + layDrag.dy) / H, .05, .95) });
  });
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { layDrag = null; });
}
$('laySize').addEventListener('input', () => { if (laySel) setLay(laySel, { s: parseFloat($('laySize').value) }); });
$('layOp').addEventListener('input', () => { if (laySel) setLay(laySel, { op: parseFloat($('layOp').value) }); });
document.querySelectorAll('#layShape button').forEach(b => b.addEventListener('click', () => { if (laySel) { setLay(laySel, { shape: b.dataset.v }); selCtl(laySel); } }));
$('layReset').addEventListener('click', () => { layout = {}; saveLayout(); applyLayout(); selCtl(laySel); });
$('layDone').addEventListener('click', exitLay);
$('bLay').addEventListener('click', enterLay);
window.__layoutReady = true; applyLayout();

/* ---------- loop ---------- */
const cam = { x: 0, z: 0 };
let camBlend = 0;
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, lowCount = 0;
const HOURS_PER_SEC = 1 / 20;

function update(dt) {
  if (!build.on) hour = (hour + dt * HOURS_PER_SEC) % 24;
  if (build.dirty && performance.now() - build.last > 90) rebuildNow();
  updateRings(); updateGhost(); M.plot.opacity = build.on ? .95 : .4; if (zone) for (const gm of zone.dyn.grids) gm.opacity = build.on ? 1 : 0;
  let ix = 0, iz = 0, mag = 0, run = false;
  if (keys.KeyW || keys.ArrowUp) iz -= 1; if (keys.KeyS || keys.ArrowDown) iz += 1; if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
  if (ix || iz) { const l = Math.hypot(ix, iz); ix /= l; iz /= l; mag = 1; run = !!(keys.ShiftLeft || keys.ShiftRight); }
  const sm = st.move;
  if (sm.id !== -1) { const vx = sm.x - sm.ox, vy = sm.y - sm.oy, l = Math.hypot(vx, vy), m = Math.min(1, l / STICK_R); if (m > .12) { ix = vx / l; iz = vy / l; mag = m; run = m > .95; } }
  if (transitioning || P.dead) mag = 0;
  const driving = car.in && !transitioning;
  const speed = driving ? 0 : mag ? (run ? 6.6 : 3.6 * (mag >= .95 ? 1 : .35 + .65 * mag / .95)) : 0;
  P.speed = lerp(P.speed, speed, Math.min(1, dt * 10));
  if (mag && !driving) { P.x += ix * speed * dt; P.z += iz * speed * dt; }
  carTick(dt, ix, iz, mag);
  if (!car.in) resolve(P, .36);
  const rx = roadX(clamp(P.z, -S / 2, S / 2)), inGate = Math.abs(P.x - rx) < 5.5;
  P.x = clamp(P.x, -S / 2 + 2, S / 2 - 2);
  if (!inGate) P.z = clamp(P.z, -S / 2 + 2, S / 2 - 2);
  if (!transitioning) { if (P.z < -S / 2 + 1.2 && inGate) changeZone(1); else if (P.z > S / 2 - 1.2 && inGate) changeZone(-1); }

  // aim
  let aimT = P.aim, have = false;
  const sa = st.aim;
  if (sa.id !== -1) { const vx = sa.x - sa.ox, vy = sa.y - sa.oy; if (Math.hypot(vx, vy) > 10) { aimT = Math.atan2(vy, vx); have = true; } }
  else if (mouse.used && !touchMode) {
    ndc.set(mouse.x / W * 2 - 1, -(mouse.y / H) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) { aimT = Math.atan2(hit.z - P.z, hit.x - P.x); have = true; }
  }
  if (!have && mag) aimT = Math.atan2(iz, ix);
  P.aim += clamp(angDiff(aimT, P.aim), -dt * 12, dt * 12);
  combatTick(dt); if (car.in) P.aim = car.ang; playerG.visible = !car.in;

  // model + animation
  P.ph += P.speed * dt * 2.2;
  const sw = Math.sin(P.ph) * Math.min(1, P.speed / 3) * .7;
  playerG.position.set(P.x, 0, P.z); playerG.rotation.y = -P.aim;
  legs[0].rotation.z = sw; legs[1].rotation.z = -sw;
  arms[0].rotation.z = 0; arms[1].rotation.z = 0;
  playerG.position.y = Math.abs(Math.sin(P.ph)) * .05 * Math.min(1, P.speed / 3);
  if (P.speed > 1 && Math.sin(P.ph) * Math.sin(P.ph - P.speed * dt * 2.2) <= 0) burst(.06, .07, 500, 180);

  // flashlight
  const dx = Math.cos(P.aim), dz = Math.sin(P.aim);
  torch.visible = P.light; torch.position.set(P.x + dx * (car.in ? 2.7 : .8), car.in ? .9 : 1.38, P.z + dz * (car.in ? 2.7 : .8)); torch.target.position.set(P.x + dx * 12, 0, P.z + dz * 12); torch.target.updateMatrixWorld();
  coneMesh.visible = P.light; coneMesh.position.copy(torch.position); coneMesh.rotation.set(0, -P.aim, -.12);

  // sun/moon follow the player so the shadow map stays sharp
  sun.position.set(P.x + sunDir.x * 80, sunDir.y * 80, P.z + sunDir.z * 80); sun.target.position.set(P.x, 0, P.z); sun.target.updateMatrixWorld();
  applyTime(hour);

  // lamps use a fixed pool of point lights (no shader recompiles when the map changes)
  if (zone) {
    const L = zone.dyn.lamps;
    for (const l of L) { l._d = Math.hypot(l.x - P.x, l.z - P.z); l._f = .85 + .15 * Math.sin(hour * 900 + l.ph) * Math.sin(hour * 330); l.sprite.material.opacity = nightAmt * .9 * l._f; }
    L.sort((a, b) => a._d - b._d);
    for (let i = 0; i < lampPool.length; i++) { const pl = lampPool[i], l = L[i]; if (l && l._d < 45) { pl.position.set(l.x, l.y, l.z); pl.intensity = l.base * nightAmt * l._f * 1.4; } else pl.intensity = 0; }
    zone.group.traverse(o => { if (o.userData.beacon) o.material.opacity = .15 + .75 * nightAmt; });
  }

  // camera: pitched view that widens on narrow screens
  const asp = W / H, vf = camera.fov * Math.PI / 180, wantW = 14;
  camBlend = lerp(camBlend, build.on && build.mode === 'play' ? 1 : 0, Math.min(1, dt * 3));
  const cspd = car.in ? Math.abs(car.v) : 0, dist = clamp(wantW / (2 * Math.tan(vf / 2) * asp), 13, 34) * lerp(1, 1.3, camBlend) * (1 + .5 * Math.min(1, cspd / 20)), pitch = lerp(55, 68, camBlend) * Math.PI / 180;
  const la = 2.5 + cspd * .35, lookX = P.x + dx * la, lookZ = P.z + dz * la;
  cam.x = lerp(cam.x, lookX, Math.min(1, dt * 5)); cam.z = lerp(cam.z, lookZ, Math.min(1, dt * 5));
  camera.position.set(cam.x, Math.sin(pitch) * dist, cam.z + Math.cos(pitch) * dist);
  camera.lookAt(cam.x, 0, cam.z);

  // audio ambience
  if (AC) {
    cricketG.gain.value = nightAmt * .035;
    windG.gain.value = lerp(.2, .26, nightAmt);
    birdT -= dt; if (birdT <= 0) { birdT = 2 + Math.random() * 5; if (dayAmt > .5) chirp(); }
  }
  // hud
  $('clock').textContent = fmtClock(hour); $('phase').textContent = phaseName(hour);
}

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && !layEdit && $('set').hidden) update(dt);
  else { hour = (hour + dt * HOURS_PER_SEC * .5) % 24; applyTime(hour); }
  drawStick(st.move); drawStick(st.aim);
  renderer.render(scene, camera);

  // adaptive quality: lower the pixel ratio if the phone struggles
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT >= 2) {
    const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0;
    $('perf').textContent = Math.round(fps) + ' FPS · ' + pixelRatio.toFixed(2) + 'x';
    if (playing) {
      if (fps < 38) lowCount++; else lowCount = 0;
      if (lowCount >= 2 && pixelRatio > .6) { pixelRatio = Math.max(.6, pixelRatio - .2); renderer.setPixelRatio(pixelRatio); renderer.setSize(W, H, false); lowCount = 0; if (pixelRatio < .9) { sun.shadow.mapSize.set(512, 512); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
    }
  }
  requestAnimationFrame(frame);
}

/* ---------- start ---------- */
newPlayer(0, S / 2 - 8);
loadZone(car.placed ? car.zone : 0);
if (!car.placed) { carDefault(); saveCar(); rebuildNow(); P.z = S / 2 - 8; P.x = roadX(P.z); } else { P.x = car.x - Math.sin(car.ang) * 3.2; P.z = car.z + Math.cos(car.ang) * 3.2; } cam.x = P.x; cam.z = P.z;
applyTime(hour); applySettings();
$('go').addEventListener('click', () => {
  initAudio(); goFullscreen(); $('scr').hidden = true; $('hud').hidden = false; playing = true;
  banner(zone.name, 2600);
});
window.__g = { layout() { return layout; }, enterLay, exitLay, settings, applySettings, sun, car, enterCar, leaveCar, carFix, enemies, mkEnemy, hurt: hurtPlayer, setFiring(v) { firing = v; }, get ammo() { return ammo; }, get inv() { return inv; }, get build() { return build; }, get P() { return P; }, setTime(h) { hour = h; }, get zoneIdx() { return zoneIdx; }, get S() { return S; }, keys, build, start() { $('go').click(); }, setBuild, selAct, addObj(t, x, z) { zoneD.objs.push(makeObj(t, x, z)); build.sel = zoneD.objs.length - 1; touchEdit(); rebuildNow(); }, get objs() { return zoneD.objs; }, get lamps() { return zone.dyn.lamps; }, project(x, z) { const v = new THREE.Vector3(x, 0, z).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }, plots() { return zoneD.objs.filter(o => o.t === 'plot'); }, plotAt, roadX: z => roadX(z) };
requestAnimationFrame(frame);
})();
