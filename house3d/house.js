import * as THREE from './three.module.min.js';

// ============================================================
//  3D house walkthrough
//  All sizes are in FEET. x goes left -> right, z goes top -> bottom
//  of your floor plan (north = top of the drawing).
// ============================================================

const H = 10;          // ceiling height (no roof is drawn, so you can look from above)
const EYE = 5.5;       // eye height when walking
const WALL = 0xf3eee4;

// ---------- basic setup ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcdcf5);

const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 500);
camera.rotation.order = 'YXZ';

scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc3b4, 2.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.2);
sun.position.set(55, 85, 45);
sun.target.position.set(21, 0, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 250 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

// ---------- small helpers ----------
const matCache = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.8,
      metalness: o.metal ?? 0,
      emissive: o.emissive ?? 0x000000,
      transparent: o.opacity != null,
      opacity: o.opacity ?? 1,
      side: o.opacity != null ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: o.opacity == null,
    }));
  }
  return matCache.get(key);
}

// A box. (x, y, z) = centre of the box on the floor, y = bottom of the box.
function box(parent, w, h, d, x, y, z, color, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, o));
  m.position.set(x, y + h / 2, z);
  m.castShadow = o.opacity == null;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
// A round shape (cylinder). Few "seg" makes a pyramid / cone.
function cyl(parent, r, h, x, y, z, color, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(o.rTop ?? r, r, h, o.seg ?? 24), mat(color, o));
  m.position.set(x, y + h / 2, z);
  if (o.seg === 4) m.rotation.y = Math.PI / 4;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function ball(parent, r, x, y, z, color, o = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(color, o));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// ---------- walking collision ----------
const colliders = [];
function addCollider(x1, z1, x2, z2) {
  colliders.push({ x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2) });
}

// ---------- floors (pictures drawn with code, no image files) ----------
function shade(hex, f) {
  const r = Math.min(255, ((hex >> 16) & 255) * f);
  const g = Math.min(255, ((hex >> 8) & 255) * f);
  const b = Math.min(255, (hex & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function makeCanvas(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  draw(c.getContext('2d'), 512);
  return c;
}
const woodCanvas = base => makeCanvas((g, s) => {
  g.fillStyle = shade(base, 1);
  g.fillRect(0, 0, s, s);
  const rows = 4;
  for (let i = 0; i < rows; i++) {
    const y = (i * s) / rows;
    const joint = s * (0.2 + Math.random() * 0.6);
    [[0, joint], [joint, s]].forEach(([x0, x1]) => {
      g.fillStyle = shade(base, 0.88 + Math.random() * 0.24);
      g.fillRect(x0, y, x1 - x0, s / rows);
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let k = 0; k < 4; k++) {
        const gy = y + Math.random() * (s / rows);
        g.beginPath(); g.moveTo(x0, gy); g.lineTo(x1, gy); g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,0.4)';
      g.lineWidth = 2;
      g.strokeRect(x0, y, x1 - x0, s / rows);
    });
  }
});
const tileCanvas = (base, grout, n = 2) => makeCanvas((g, s) => {
  g.fillStyle = grout;
  g.fillRect(0, 0, s, s);
  const t = s / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      g.fillStyle = shade(base, 0.96 + Math.random() * 0.08);
      g.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
    }
  }
});
const floorKinds = {
  wood: woodCanvas(0xa6733f),
  marble: tileCanvas(0xece6da, '#c9c1b2', 2),
  blue: tileCanvas(0xb9d2d9, '#8fa9b0', 4),
  kitchen: tileCanvas(0xd2b48c, '#7c6a52', 2),
  gray: tileCanvas(0xb4b8ba, '#8a8e90', 2),
  stone: tileCanvas(0x9d9a92, '#6f6c66', 2),
  cream: tileCanvas(0xf0e3c4, '#c9b98f', 4),
  concrete: tileCanvas(0xb0aca4, '#98948c', 1),
};
function floor(kind, x1, z1, x2, z2) {
  const tex = new THREE.CanvasTexture(floorKinds[kind]);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.repeat.set((x2 - x1) / 4, (z2 - z1) / 4);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(x2 - x1, z2 - z1),
    new THREE.MeshStandardMaterial({ map: tex, roughness: kind === 'wood' ? 0.55 : 0.4 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  m.receiveShadow = true;
  scene.add(m);
}

// outside ground
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x7fb069, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(21, -0.05, 18);
ground.receiveShadow = true;
scene.add(ground);

// ---------- walls with doorways and windows ----------
// ops = openings along the wall: { a, b } from..to along the wall,
//   y0..y1 = bottom..top (a doorway starts at 0), glass = true for windows.
function wall(x1, z1, x2, z2, { t = 0.35, h = H, ops = [], color = WALL } = {}) {
  const horiz = z1 === z2;
  const fixed = horiz ? z1 : x1;
  let a0 = horiz ? Math.min(x1, x2) : Math.min(z1, z2);
  let a1 = horiz ? Math.max(x1, x2) : Math.max(z1, z2);
  const ext = t / 2 - 0.01;
  a0 -= ext; a1 += ext;

  const seg = (s0, s1, y0, y1, solid) => {
    if (s1 - s0 < 0.001 || y1 - y0 < 0.001) return;
    if (horiz) {
      box(scene, s1 - s0, y1 - y0, t, (s0 + s1) / 2, y0, fixed, color);
      if (solid) addCollider(s0, fixed - t / 2, s1, fixed + t / 2);
    } else {
      box(scene, t, y1 - y0, s1 - s0, fixed, y0, (s0 + s1) / 2, color);
      if (solid) addCollider(fixed - t / 2, s0, fixed + t / 2, s1);
    }
  };
  const bar = (s0, s1, y0, y1, c) => {
    const dep = t + 0.12;
    if (horiz) box(scene, s1 - s0, y1 - y0, dep, (s0 + s1) / 2, y0, fixed, c);
    else box(scene, dep, y1 - y0, s1 - s0, fixed, y0, (s0 + s1) / 2, c);
  };

  let cur = a0;
  [...ops].sort((p, q) => p.a - q.a).forEach(op => {
    const y0 = op.y0 ?? 0, y1 = op.y1 ?? 7;
    seg(cur, op.a, 0, h, true);          // wall before the opening
    seg(op.a, op.b, 0, y0, true);        // wall under a window
    seg(op.a, op.b, y1, h, false);       // wall above the opening
    // frame
    const fc = op.glass ? 0xffffff : 0xcdb894, fw = 0.18;
    if (y0 > 0) bar(op.a, op.b, y0, y0 + fw, fc);
    bar(op.a, op.b, y1 - fw, y1, fc);
    bar(op.a, op.a + fw, y0, y1, fc);
    bar(op.b - fw, op.b, y0, y1, fc);
    if (op.glass) {
      const mid = (op.a + op.b) / 2;
      bar(mid - 0.05, mid + 0.05, y0, y1, fc);
      const gl = mat(0xaad4ff, { opacity: 0.28, rough: 0.05 });
      const m = horiz
        ? new THREE.Mesh(new THREE.BoxGeometry(op.b - op.a, y1 - y0, 0.05), gl)
        : new THREE.Mesh(new THREE.BoxGeometry(0.05, y1 - y0, op.b - op.a), gl);
      m.position.set(horiz ? (op.a + op.b) / 2 : fixed, (y0 + y1) / 2, horiz ? fixed : (op.a + op.b) / 2);
      scene.add(m);
    }
    cur = op.b;
  });
  seg(cur, a1, 0, h, true);
}
// low balcony railing
function railing(x1, z1, x2, z2) {
  wall(x1, z1, x2, z2, { t: 0.4, h: 3.5, color: 0xe6e6e6 });
  const horiz = z1 === z2;
  const len = horiz ? Math.abs(x2 - x1) + 0.4 : Math.abs(z2 - z1) + 0.4;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  if (horiz) box(scene, len, 0.15, 0.65, cx, 3.5, cz, 0x8b6b4a);
  else box(scene, 0.65, 0.15, len, cx, 3.5, cz, 0x8b6b4a);
}
// solid block (used to fill space the drawing leaves closed)
function solid(x1, z1, x2, z2) {
  box(scene, x2 - x1, H, z2 - z1, (x1 + x2) / 2, 0, (z1 + z2) / 2, WALL);
  addCollider(x1, z1, x2, z2);
}

// Outer walls (thick)
const OUT = { t: 0.5 };
wall(4.7, 0, 42.5, 0, { ...OUT, ops: [
  { a: 9, b: 15, y0: 3, y1: 8, glass: true },        // master bedroom window
  { a: 22.2, b: 24.8, y0: 5, y1: 8, glass: true },   // master toilet window
  { a: 28.5, b: 33.5, y0: 3, y1: 8, glass: true },   // bedroom 2 window
] });
wall(0, 36.85, 42.5, 36.85, { ...OUT, ops: [
  { a: 1, b: 3.2, y0: 4, y1: 8, glass: true },       // utility window
  { a: 6.5, b: 11.5, y0: 3.5, y1: 8, glass: true },  // kitchen window
  { a: 32, b: 38, y0: 3, y1: 8, glass: true },       // bedroom 3 window
] });
wall(42.5, 0, 42.5, 36.85, { ...OUT, ops: [
  { a: 7, b: 11, y0: 3, y1: 8, glass: true },        // bedroom 2 window
  { a: 14.3, b: 18.3, y0: 2.5, y1: 8, glass: true }, // living window
  { a: 21, b: 24.5, y0: 0, y1: 7.5 },                // MAIN DOOR
  { a: 29.5, b: 34, y0: 3, y1: 8, glass: true },     // bedroom 3 window
] });
wall(0, 25.75, 0, 36.85, { ...OUT, ops: [{ a: 29, b: 32.5, y0: 3, y1: 7.5, glass: true }] });
railing(0, 0, 4.7, 0);
railing(0, 0, 0, 25.75);

// Inside walls (thin) with doorways
wall(4.7, 0, 4.7, 25.75, { ops: [{ a: 5, b: 7.5 }, { a: 17, b: 20.5 }] }); // balcony doors
wall(0, 13, 4.7, 13);
wall(4.7, 13, 20.3, 13, { ops: [{ a: 15, b: 17.5 }] });   // master bedroom -> family
wall(26.7, 13, 42.5, 13, { ops: [{ a: 31, b: 33.5 }] });  // bedroom 2 -> living
wall(20.3, 0, 20.3, 13, { ops: [{ a: 4.3, b: 6.8 }] });   // master bedroom -> master toilet
wall(26.7, 0, 26.7, 13);
wall(20.3, 8.2, 26.7, 8.2);
wall(0, 25.75, 42.5, 25.75, { ops: [
  { a: 7, b: 9.5 },      // kitchen
  { a: 19, b: 21.4 },    // toilet A
  { a: 24.6, b: 27.1 },  // toilet B
  { a: 32, b: 34.5 },    // bedroom 3
] });
wall(4.2, 25.75, 4.2, 36.85, { ops: [{ a: 29.5, b: 32 }] });                   // kitchen -> utility
wall(13.7, 25.75, 13.7, 36.85, { ops: [{ a: 26, b: 27.6 }, { a: 28.6, b: 30.4 }] }); // kitchen -> puja, store
wall(13.7, 27.85, 17.6, 27.85);
wall(17.6, 25.75, 17.6, 36.85);
wall(22.8, 25.75, 22.8, 32.75);
wall(28.9, 25.75, 28.9, 36.85);
solid(13.7, 33.15, 17.6, 36.85);  // closed space behind the store
solid(17.6, 32.75, 28.9, 36.85);  // closed space behind the toilets

// ---------- floors ----------
floor('wood', 4.7, 0, 20.3, 13);       // master bedroom
floor('blue', 20.3, 0, 26.7, 8.2);     // master toilet
floor('marble', 20.3, 8.2, 26.7, 13);  // passage
floor('wood', 26.7, 0, 42.5, 13);      // bedroom 2
floor('stone', 0, 0, 4.7, 13);         // balcony 1
floor('stone', 0, 13, 4.7, 25.75);     // balcony 2
floor('marble', 4.7, 13, 42.5, 25.75); // family + dining + living
floor('gray', 0, 25.75, 4.2, 36.85);   // utility
floor('kitchen', 4.2, 25.75, 13.7, 36.85);
floor('cream', 13.7, 25.75, 17.6, 27.85);      // puja
floor('concrete', 13.7, 27.85, 17.6, 33.15);   // store
floor('blue', 17.6, 25.75, 22.8, 32.75);       // toilet A
floor('blue', 22.8, 25.75, 28.9, 32.75);       // toilet B
floor('wood', 28.9, 25.75, 42.5, 36.85);       // bedroom 3

// ---------- room names (shown on screen) ----------
const rooms = [
  ['Master bedroom', 4.7, 0, 20.3, 13],
  ['Master toilet', 20.3, 0, 26.7, 8.2],
  ['Passage', 20.3, 8.2, 26.7, 13],
  ['Bedroom 2', 26.7, 0, 42.5, 13],
  ['Balcony', 0, 0, 4.7, 25.75],
  ['Family room', 4.7, 13, 17.8, 25.75],
  ['Dining room', 17.8, 13, 27.9, 25.75],
  ['Living room', 27.9, 13, 42.5, 25.75],
  ['Utility', 0, 25.75, 4.2, 36.85],
  ['Kitchen', 4.2, 25.75, 13.7, 36.85],
  ['Puja room', 13.7, 25.75, 17.6, 27.85],
  ['Store room', 13.7, 27.85, 17.6, 33.15],
  ['Toilet', 17.6, 25.75, 28.9, 36.85],
  ['Bedroom 3', 28.9, 25.75, 42.5, 36.85],
];
function roomAt(x, z) {
  for (const [name, x1, z1, x2, z2] of rooms) if (x >= x1 && x <= x2 && z >= z1 && z <= z2) return name;
  return 'Outside';
}

// ============================================================
//  FURNITURE
//  Every piece is built around its own centre. "face" says which
//  way the FRONT of the piece points: N, E, S or W.
// ============================================================
const FACE = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
function place(g, x, z, face, w, d, solidPiece = true) {
  g.position.set(x, 0, z);
  g.rotation.y = FACE[face];
  scene.add(g);
  if (solidPiece) {
    const swap = face === 'E' || face === 'W';
    const sx = (swap ? d : w) / 2, sz = (swap ? w : d) / 2;
    addCollider(x - sx, z - sz, x + sx, z + sz);
  }
  return g;
}
const G = () => new THREE.Group();
const WOOD = 0xa5693a, DARK = 0x3b2a1e, WHITE = 0xf7f7f7;

function bed(blanket, w = 5.5, d = 6.8) {
  const g = G();
  box(g, w + 0.2, 1.0, d, 0, 0, 0, WOOD);
  box(g, w, 0.7, d - 0.3, 0, 1.0, 0.15, WHITE);
  box(g, w + 0.1, 0.22, d * 0.58, 0, 1.55, d * 0.17, blanket);
  box(g, w / 2 - 0.35, 0.4, 1.3, -w / 4, 1.7, -d / 2 + 1.0, 0xffffff);
  box(g, w / 2 - 0.35, 0.4, 1.3, w / 4, 1.7, -d / 2 + 1.0, 0xffffff);
  box(g, w + 0.5, 3.4, 0.3, 0, 0, -d / 2 - 0.1, shade2(WOOD));
  return g;
}
function shade2(hex) { return ((hex >> 16 & 255) * 0.75) << 16 | ((hex >> 8 & 255) * 0.75) << 8 | ((hex & 255) * 0.75); }
function wardrobe(w = 6, d = 2, h = 7.2, c = 0xb98b5a) {
  const g = G();
  box(g, w, h, d, 0, 0, 0, c);
  const n = Math.max(2, Math.round(w / 2.2));
  for (let i = 1; i < n; i++) {
    const x = -w / 2 + (i * w) / n;
    box(g, 0.05, h - 0.4, 0.05, x, 0.2, d / 2 + 0.01, 0x5b3d22);
    box(g, 0.08, 0.9, 0.08, x - 0.2, 3.2, d / 2 + 0.05, 0xd8c070);
    box(g, 0.08, 0.9, 0.08, x + 0.2, 3.2, d / 2 + 0.05, 0xd8c070);
  }
  return g;
}
function nightstand(lamp = true) {
  const g = G();
  box(g, 1.6, 1.8, 1.4, 0, 0, 0, WOOD);
  box(g, 1.3, 0.05, 0.05, 0, 1.1, 0.72, DARK);
  if (lamp) {
    cyl(g, 0.12, 0.7, 0, 1.8, 0, 0xcccccc);
    cyl(g, 0.4, 0.5, 0, 2.5, 0, 0xfff1c9, { rTop: 0.25, emissive: 0x7a6a30 });
  }
  return g;
}
function dresser(w = 4, mirror = true) {
  const g = G();
  box(g, w, 2.8, 1.6, 0, 0, 0, WOOD);
  for (let i = 0; i < 3; i++) box(g, w - 0.3, 0.04, 0.04, 0, 0.6 + i * 0.8, 0.82, DARK);
  if (mirror) box(g, w * 0.6, 3.0, 0.1, 0, 3.4, -0.6, 0xdff0ff, { metal: 0.8, rough: 0.1 });
  return g;
}
function chair(c = 0x8a5a33) {
  const g = G();
  box(g, 1.5, 0.2, 1.5, 0, 1.4, 0, c);
  [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach(([x, z]) => box(g, 0.15, 1.4, 0.15, x, 0, z, c));
  box(g, 1.5, 1.8, 0.15, 0, 1.6, -0.7, c);
  return g;
}
function sofa(w = 7.5, c = 0x6b7c93) {
  const d = 3, g = G();
  box(g, w, 1.2, d, 0, 0, 0, c);
  box(g, 0.7, 2.0, d, -w / 2 + 0.35, 0, 0, c);
  box(g, 0.7, 2.0, d, w / 2 - 0.35, 0, 0, c);
  box(g, w, 2.7, 0.9, 0, 0, -d / 2 + 0.45, c);
  const n = Math.max(1, Math.round((w - 1.4) / 2.4)), cw = (w - 1.4) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.7 + cw * (i + 0.5);
    box(g, cw - 0.08, 0.6, d - 1.1, x, 1.2, 0.4, shade2(c) + 0x151515);
    box(g, cw - 0.4, 1.3, 0.5, x, 1.8, -d / 2 + 1.1, 0xe8dcc4);
  }
  return g;
}
function table(w, d, h = 2.4, c = WOOD) {
  const g = G();
  box(g, w, 0.2, d, 0, h - 0.2, 0, c);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 0.3, h - 0.2, 0.3, sx * (w / 2 - 0.3), 0, sz * (d / 2 - 0.3), shade2(c)));
  return g;
}
function tvUnit(w = 6.5) {
  const g = G();
  box(g, w, 1.6, 1.5, 0, 0, 0, WOOD);
  box(g, w * 0.75, 2.5, 0.15, 0, 2.7, 0, 0x101015, { rough: 0.2 });
  box(g, 0.2, 1.0, 0.2, 0, 1.6, 0, 0x222222);
  return g;
}
function plant(h = 3.2) {
  const g = G();
  cyl(g, 0.55, 1.0, 0, 0, 0, 0xb5532f, { rTop: 0.7 });
  cyl(g, 0.06, h * 0.5, 0, 1.0, 0, 0x4a7c3a);
  ball(g, 0.9, 0, 1.0 + h * 0.5, 0, 0x3f8f45);
  ball(g, 0.6, 0.5, 1.0 + h * 0.35, 0.2, 0x4aa050);
  ball(g, 0.6, -0.45, 1.0 + h * 0.4, -0.2, 0x377d3c);
  return g;
}
function bookshelf(w = 3, d = 1, h = 6.5) {
  const g = G();
  box(g, w, h, d, 0, 0, -0.02, WOOD);
  box(g, w - 0.2, h - 0.2, 0.05, 0, 0.1, d / 2 - 0.02, 0x2c1e14);
  const cols = [0xc0392b, 0x2e86c1, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xe67e22, 0xecf0f1];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 5; r++) {
    const y = 0.25 + r * ((h - 0.4) / 5);
    box(g, w - 0.1, 0.08, d, 0, y, 0.0, WOOD);
    let x = -w / 2 + 0.2;
    while (x < w / 2 - 0.4) {
      const bw = 0.12 + rnd() * 0.12, bh = 0.7 + rnd() * 0.35;
      box(g, bw, bh, d * 0.7, x + bw / 2, y + 0.08, 0.05, cols[(rnd() * cols.length) | 0]);
      x += bw + 0.02;
    }
  }
  return g;
}
function rug(w, d, c) {
  const g = G();
  box(g, w, 0.05, d, 0, 0, 0, c, { rough: 1 });
  box(g, w - 0.7, 0.06, d - 0.7, 0, 0, 0, shade2(c) + 0x202020, { rough: 1 });
  return g;
}
function wc() {
  const g = G();
  box(g, 1.0, 0.9, 1.6, 0, 0, 0.1, WHITE, { rough: 0.2 });
  cyl(g, 0.62, 0.3, 0, 0.9, 0.35, 0xffffff, { rough: 0.2 });
  box(g, 1.3, 1.5, 0.6, 0, 0.9, -0.8, WHITE, { rough: 0.2 });
  return g;
}
function basin() {
  const g = G();
  box(g, 0.6, 2.4, 0.6, 0, 0, -0.2, WHITE, { rough: 0.2 });
  box(g, 1.8, 0.35, 1.4, 0, 2.4, 0, WHITE, { rough: 0.2 });
  cyl(g, 0.05, 0.4, 0, 2.75, -0.5, 0xbbbbbb, { metal: 0.9, rough: 0.2 });
  return g;
}
function mirror(x, z, face, w = 1.8) {
  const swap = face === 'E' || face === 'W';
  box(scene, swap ? 0.06 : w, 2.2, swap ? w : 0.06, x, 4.0, z, 0xdff0ff, { metal: 0.8, rough: 0.1 });
}
// shower corner: tray + glass on the listed sides
function shower(cx, cz, size, glassSides) {
  box(scene, size, 0.12, size, cx, 0, cz, 0xe0e0e0, { rough: 0.3 });
  const gl = { opacity: 0.25, rough: 0.05 };
  glassSides.forEach(s => {
    const half = size / 2;
    if (s === 'N') box(scene, size, 6.5, 0.05, cx, 0.12, cz - half, 0xaad4ff, gl);
    if (s === 'S') box(scene, size, 6.5, 0.05, cx, 0.12, cz + half, 0xaad4ff, gl);
    if (s === 'W') box(scene, 0.05, 6.5, size, cx - half, 0.12, cz, 0xaad4ff, gl);
    if (s === 'E') box(scene, 0.05, 6.5, size, cx + half, 0.12, cz, 0xaad4ff, gl);
  });
  addCollider(cx - size / 2, cz - size / 2, cx + size / 2, cz + size / 2);
}
function stool() {
  const g = G();
  cyl(g, 0.5, 0.15, 0, 2.0, 0, 0x2c2c2c);
  cyl(g, 0.08, 2.0, 0, 0, 0, 0x888888, { metal: 0.8 });
  return g;
}

// ---------- MASTER BEDROOM ----------
place(bed(0xb5483b, 6, 6.8), 12, 3.9, 'S', 6.5, 7.1);
place(nightstand(), 8.1, 1.3, 'S', 1.6, 1.4);
place(nightstand(), 15.9, 1.3, 'S', 1.6, 1.4);
place(rug(9, 5.5, 0x7a8fa6), 12, 7.4, 'S', 9, 5.5, false);
place(wardrobe(6, 2), 8.2, 11.8, 'N', 6, 2);
place(wardrobe(4.3, 2), 5.9, 2.55, 'E', 4.3, 2);
place(dresser(4), 19.4, 9.6, 'W', 4, 1.6);
place(sofa(3.2, 0x8a6b4e), 18.4, 2.0, 'S', 3.2, 3);
place(plant(), 5.6, 9.4, 'S', 1.4, 1.4);

// ---------- MASTER TOILET ----------
place(wc(), 24.0, 1.4, 'S', 1.4, 2.2);
place(basin(), 25.8, 4.5, 'W', 1.8, 1.4);
mirror(26.48, 4.5, 'W');
shower(25.25, 6.75, 2.5, ['N', 'W']);

// ---------- BEDROOM 2 ----------
place(bed(0x3f7f6f, 5.2, 6.6), 36.5, 3.9, 'S', 5.7, 6.9);
place(nightstand(), 33.1, 1.3, 'S', 1.6, 1.4);
place(nightstand(), 39.9, 1.3, 'S', 1.6, 1.4);
place(rug(8, 5, 0xc9a66b), 36.5, 7.4, 'S', 8, 5, false);
place(wardrobe(6, 2), 27.9, 3.4, 'E', 6, 2);
place(bookshelf(3, 1), 27.5, 9.6, 'E', 3, 1);
place(table(4.5, 2.2), 41.1, 9.5, 'W', 4.5, 2.2);
box(scene, 0.1, 1.5, 1.8, 41.5, 2.4, 9.5, 0x111111);
place(chair(0x3b3b3b), 38.9, 9.5, 'E', 1.5, 1.5, false);
place(plant(), 41.2, 12.0, 'S', 1.4, 1.4);

// ---------- PASSAGE (between the bedrooms) ----------
place(table(3.5, 1.2, 2.8), 23.5, 9.2, 'S', 3.5, 1.2);
box(scene, 2.2, 1.6, 0.06, 23.5, 4.6, 8.43, 0x2f6f9f);
box(scene, 1.9, 1.3, 0.07, 23.5, 4.75, 8.44, 0xf1c40f);
place(plant(4), 25.8, 9.4, 'S', 1.4, 1.4);

// ---------- FAMILY ROOM ----------
place(tvUnit(5.5), 9.3, 13.95, 'S', 5.5, 1.5);
place(rug(9, 7, 0xb9774a), 9.3, 18.2, 'S', 9, 7, false);
place(table(3.8, 2, 1.4, 0x6e4b2e), 9.3, 16.9, 'S', 3.8, 2);
place(sofa(7.5, 0x6b7c93), 9.3, 20.4, 'N', 7.5, 3);
place(sofa(3.2, 0x8f5d6a), 13.3, 17.4, 'W', 3.2, 3);
place(plant(4), 6.2, 14.5, 'S', 1.4, 1.4);
place(plant(3), 17.0, 22.8, 'S', 1.4, 1.4);

// ---------- DINING ROOM ----------
place(table(6.5, 3.4), 22.85, 19.4, 'S', 6.5, 3.4);
[[-1.5, 17.15, 'S'], [1.5, 17.15, 'S'], [-1.5, 21.65, 'N'], [1.5, 21.65, 'N'], [-3.8, 19.4, 'E'], [3.8, 19.4, 'W']]
  .forEach(([dx, z, f]) => place(chair(), 22.85 + dx, z, f, 1.5, 1.5, false));
cyl(scene, 0.5, 0.5, 22.85, 2.4, 19.4, 0xd9e8f2, { rTop: 0.3 });   // centre bowl

// ---------- LIVING ROOM ----------
place(tvUnit(6), 38.5, 13.95, 'S', 6, 1.5);
place(rug(9, 7, 0x8f6a8f), 36.5, 18.3, 'S', 9, 7, false);
place(table(4, 2, 1.4, 0x6e4b2e), 36.5, 17.0, 'S', 4, 2);
place(sofa(7, 0xb8654a), 36.5, 20.5, 'N', 7, 3);
place(sofa(5.2, 0xb8654a), 30.4, 18.3, 'E', 5.2, 3);
place(plant(4), 28.6, 14.4, 'S', 1.4, 1.4);
place(nightstand(), 41.3, 18.5, 'W', 1.6, 1.4);

// ---------- KITCHEN ----------
{
  const k = scene;
  box(k, 6.5, 3.0, 2, 10.25, 0, 35.6, 0xe9e2d2);            // cabinets
  addCollider(7.0, 34.6, 13.5, 36.6);
  box(k, 6.6, 0.15, 2.1, 10.25, 3.0, 35.55, 0x303030, { rough: 0.3 });  // counter top
  // stove
  box(k, 2.0, 0.08, 1.7, 10.2, 3.15, 35.5, 0x111111, { rough: 0.2 });
  [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]].forEach(([x, z]) => cyl(k, 0.3, 0.06, 10.2 + x, 3.23, 35.5 + z, 0x444444));
  box(k, 2.4, 1.2, 1.4, 10.2, 6.2, 36.0, 0xaaaaaa, { metal: 0.8, rough: 0.3 });   // hood
  box(k, 1.0, 3.0, 0.9, 10.2, 7.4, 36.15, 0xaaaaaa, { metal: 0.8, rough: 0.3 });
  // sink
  box(k, 1.9, 0.1, 1.3, 12.5, 3.14, 35.5, 0xc7ccd1, { metal: 0.8, rough: 0.3 });
  cyl(k, 0.05, 0.7, 12.5, 3.15, 36.1, 0xbbbbbb, { metal: 0.9 });
  box(k, 0.7, 0.45, 0.5, 8.0, 3.15, 35.8, 0x222222);       // microwave
  // top cupboards
  box(k, 2.0, 2.0, 0.8, 8.0, 5.5, 36.2, 0xcfae86);
  box(k, 2.0, 2.0, 0.8, 12.5, 5.5, 36.2, 0xcfae86);
  // fridge
  place((() => { const g = G(); box(g, 2.6, 6.3, 2.4, 0, 0, 0, 0xd7dbe0, { metal: 0.5, rough: 0.3 }); box(g, 0.08, 6.0, 0.05, 0, 0.1, 1.22, 0x666666); box(g, 0.1, 1.2, 0.1, 1.0, 3.5, 1.25, 0x555555); box(g, 0.1, 1.2, 0.1, 1.0, 1.5, 1.25, 0x555555); return g; })(), 5.7, 35.3, 'N', 2.6, 2.4);
  // island and stools
  box(k, 3.2, 3.0, 2.0, 10.2, 0, 31.6, 0xcfae86);
  box(k, 3.4, 0.15, 2.2, 10.2, 3.0, 31.6, 0x303030, { rough: 0.3 });
  addCollider(8.6, 30.6, 11.8, 32.6);
  place(stool(), 9.4, 29.7, 'S', 1, 1, false);
  place(stool(), 11.0, 29.7, 'S', 1, 1, false);
}

// ---------- UTILITY ----------
box(scene, 2.1, 3, 2.1, 1.5, 0, 35.4, 0xf2f2f2, { rough: 0.3 });                 // washing machine
cyl(scene, 0.7, 0.1, 2.58, 1.1, 35.4, 0x333b45, { rough: 0.1 }).rotation.z = Math.PI / 2;
addCollider(0.45, 34.35, 2.55, 36.45);
box(scene, 2.1, 3, 2.1, 1.35, 0, 27.1, 0xcfae86);                                // utility sink
box(scene, 1.6, 0.1, 1.5, 1.35, 3.0, 27.1, 0xc7ccd1, { metal: 0.8 });
addCollider(0.3, 26.05, 2.4, 28.15);
place(bookshelf(3.5, 1.0, 6.0), 0.9, 33.0, 'E', 3.5, 1.0);
cyl(scene, 0.8, 1.8, 3.0, 0, 34.5, 0x6d8cab, { rTop: 0.95 });                  // laundry basket

// ---------- PUJA ROOM ----------
{
  const g = G();
  box(g, 1.2, 2.4, 1.6, 0, 0, 0, 0xc9954a);
  box(g, 1.0, 1.4, 1.3, 0, 2.4, 0, 0xe3b865);
  cyl(g, 1.05, 0.9, 0, 3.8, 0, 0xc9954a, { seg: 4, rTop: 0.1 });
  ball(g, 0.18, 0.55, 2.8, 0, 0xf2c200, { emissive: 0x6a5000 });
  ball(g, 0.1, 0.55, 2.55, -0.4, 0xff7a00, { emissive: 0xff5a00 });
  box(g, 0.1, 0.5, 0.1, 0.65, 2.4, 0.45, 0xffffff);
  place(g, 16.8, 26.85, 'W', 1.6, 1.2);
  box(scene, 1.8, 0.04, 1.4, 15.2, 0, 26.85, 0xb83a3a, { rough: 1 });
}

// ---------- STORE ROOM ----------
place(bookshelf(5, 1.2, 6.5), 16.8, 30.5, 'W', 5, 1.2);
box(scene, 2.2, 1.4, 1.4, 14.9, 0, 32.2, 0x2f4f6f);
box(scene, 1.3, 1.1, 1.0, 14.6, 0, 28.6 + 0.0, 0xc9a66b);

// ---------- TOILET A ----------
place(wc(), 19.0, 31.6, 'N', 1.4, 2.2);
place(basin(), 18.5, 28.6, 'E', 1.8, 1.4);
mirror(17.82, 28.6, 'E');
shower(21.4, 31.5, 2.4, ['N', 'W']);

// ---------- TOILET B ----------
place(wc(), 27.2, 31.6, 'N', 1.4, 2.2);
place(basin(), 28.0, 28.6, 'W', 1.8, 1.4);
mirror(28.68, 28.6, 'W');
shower(24.2, 31.5, 2.4, ['N', 'E']);

// ---------- BEDROOM 3 ----------
place(bed(0xd4a017, 5.2, 6.6), 38.6, 31.5, 'W', 6.9, 5.7);
place(nightstand(), 41.4, 28.0, 'W', 1.6, 1.4);
place(nightstand(), 41.4, 35.0, 'W', 1.6, 1.4);
place(rug(5, 8, 0x6f8fa6), 34.5, 31.5, 'S', 5, 8, false);
place(wardrobe(6, 2), 30.2, 32.0, 'E', 6, 2);
place(dresser(4), 34.8, 35.9, 'N', 4, 1.6);
place(sofa(3.2, 0x5f8f6f), 41.0, 26.9, 'S', 3.2, 3);
place(plant(), 29.9, 27.0, 'S', 1.4, 1.4);

// ---------- BALCONIES ----------
function patio(cx, cz) {
  const t = G();
  cyl(t, 1.0, 0.15, 0, 2.3, 0, 0x8b6b4a);
  cyl(t, 0.12, 2.3, 0, 0, 0, 0x555555);
  place(t, cx, cz, 'S', 2, 2);
  place(chair(0xd9d2c2), cx, cz - 1.7, 'S', 1.5, 1.5, false);
  place(chair(0xd9d2c2), cx, cz + 1.7, 'N', 1.5, 1.5, false);
}
patio(2.3, 3.4);
place(plant(3.6), 0.9, 10.5, 'S', 1.4, 1.4);
place(plant(3), 3.8, 11.8, 'S', 1.4, 1.4);
place(plant(3), 0.9, 1.0, 'S', 1.4, 1.4);
patio(2.3, 22.2);
place(plant(4), 0.9, 14.5, 'S', 1.4, 1.4);
place(plant(3), 0.9, 16.2, 'S', 1.4, 1.4);

// ============================================================
//  MOVING AROUND
// ============================================================
const player = { x: 40.0, z: 22.7, yaw: Math.PI / 2, pitch: 0 };
const RADIUS = 0.7;
const keys = {};
let mode = 'walk';
let started = false;
const orbit = { yaw: 0.5, el: 1.0, dist: 78, target: new THREE.Vector3(21.2, 0, 18.4) };

const startEl = document.getElementById('start');
const roomEl = document.getElementById('room');
const topBtn = document.getElementById('topBtn');
const hintEl = document.getElementById('hint');

function blocked(x, z) {
  for (const c of colliders) {
    if (x + RADIUS > c.x1 && x - RADIUS < c.x2 && z + RADIUS > c.z1 && z - RADIUS < c.z2) return true;
  }
  return false;
}

function setMode(m) {
  mode = m;
  if (m === 'top') {
    if (document.pointerLockElement) document.exitPointerLock();
    startEl.classList.add('hidden');
    topBtn.textContent = 'Walk (T)';
    hintEl.textContent = 'Drag mouse = turn  |  Scroll = zoom  |  T = back to walking';
    roomEl.classList.add('hidden');
  } else {
    topBtn.textContent = 'Top view (T)';
    hintEl.textContent = 'W A S D = walk  |  Mouse = look  |  Shift = run  |  T = top view';
    roomEl.classList.remove('hidden');
    if (!started) startEl.classList.remove('hidden');
  }
}
topBtn.addEventListener('click', e => { e.stopPropagation(); setMode(mode === 'walk' ? 'top' : 'walk'); topBtn.blur(); });

startEl.addEventListener('click', () => {
  started = true;
  startEl.classList.add('hidden');
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ok: drag to look instead */ }
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && mode === 'walk' && started) { started = false; startEl.classList.remove('hidden'); }
});
canvas.addEventListener('click', () => {
  if (mode === 'walk' && !document.pointerLockElement) {
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
});

let dragging = false;
canvas.addEventListener('mousedown', () => { dragging = true; });
window.addEventListener('mouseup', () => { dragging = false; });
window.addEventListener('mousemove', e => {
  const locked = document.pointerLockElement === canvas;
  if (mode === 'walk' && (locked || dragging)) {
    player.yaw -= e.movementX * 0.0025;
    player.pitch = Math.max(-1.3, Math.min(1.3, player.pitch - e.movementY * 0.0025));
  } else if (mode === 'top' && dragging) {
    orbit.yaw -= e.movementX * 0.005;
    orbit.el = Math.max(0.25, Math.min(1.5, orbit.el + e.movementY * 0.005));
  }
});
window.addEventListener('wheel', e => {
  if (mode === 'top') orbit.dist = Math.max(25, Math.min(150, orbit.dist + e.deltaY * 0.05));
}, { passive: true });

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyT') setMode(mode === 'walk' ? 'top' : 'walk');
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let lastName = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (mode === 'walk') {
    const turn = (keys.ArrowLeft || keys.KeyQ ? 1 : 0) - (keys.ArrowRight || keys.KeyE ? 1 : 0);
    player.yaw += turn * 1.8 * dt;
    const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const speed = (keys.ShiftLeft || keys.ShiftRight ? 13 : 6) * dt;
    const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    let dx = (-sy * fwd + cy * side), dz = (-cy * fwd - sy * side);
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      dx = (dx / len) * speed; dz = (dz / len) * speed;
      if (!blocked(player.x + dx, player.z)) player.x += dx;
      if (!blocked(player.x, player.z + dz)) player.z += dz;
    }
    camera.position.set(player.x, EYE, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    const name = roomAt(player.x, player.z);
    if (name !== lastName) { roomEl.textContent = name; lastName = name; }
  } else {
    const r = orbit.dist * Math.cos(orbit.el);
    camera.position.set(orbit.target.x + r * Math.sin(orbit.yaw), orbit.dist * Math.sin(orbit.el), orbit.target.z + r * Math.cos(orbit.yaw));
    camera.lookAt(orbit.target);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// small handle used only for testing the page
window.__house = { player, setMode, orbit };
