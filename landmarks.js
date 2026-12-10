/* Landmarks: one custom low-poly model per place in the app.
 *
 * Every model is authored in "icon units": 1 unit across = the long side of the standard generic
 * building on this map, 1 unit up = its height (both medians of the OSM building layer, passed in
 * as `icon`). The whole model is then multiplied by LANDMARK_SCALE, so a model 1 unit long is
 * LANDMARK_SCALE times the generic building. The National Stadium is the exception: it is built at
 * its real OSM size, which is already larger than that.
 *
 * Parts are merged into one mesh per model (plus a simpler LOD mesh without the small details),
 * all sharing a single vertex-coloured material and one set of primitive templates.
 */
(function () {
'use strict';
const LANDMARK_SCALE = 25;          // change this to make every model bigger or smaller (was 10; 2.5x)
const LOD_ZOOM = 2.5;              // below this camera zoom the simpler version is shown
const MIN_FREE = .15, MIN_KEPT = .3;
// places whose pin sits on another model's building: they keep their pin and events but get no model of their own
const SHARED = { view: 'fcc' };   // The View Hotel: same address (17 Wallace Johnson Street) as the FCC Building, 6 m apart   // smallest a model may be shrunk to keep clear of its neighbours (generic / owner-sized)

const C = {
  white: 0xf4f1ea, cream: 0xeee3cc, pale: 0xe6e0d2, concrete: 0xb5b1a8, dark: 0x3a3f47, glass: 0x5d88a8,
  grey: 0x8f9398, steel: 0x9aa3ad, red: 0xd62828, sand: 0xf0dca3, grass: 0x58a84a, lawn: 0x6cbf56,
  wood: 0x8a6a4a, thatch: 0xb08a4a, water: 0x4fc3f7, pave: 0xcfc9bc, asphalt: 0x5a5f66, rock: 0x8b8680,
  leaf: 0x2f8f3a, trunk: 0x7a5534, stone: 0xc9b99a, roofgrey: 0x7d8288, line: 0xffffff,
  boat: [0xd62828, 0x1eb53a, 0xffd23f, 0x0072c6], cont: [0xd62828, 0x0072c6, 0x1eb53a, 0xf2a900, 0x6b4f9e, 0xe0e0e0],
};

// ---------- shared templates (made once) ----------
let T = null;
function templates() {
  if (T) return T;
  const ni = g => g.toNonIndexed();
  T = {
    box: ni(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)),
    cyl: ni(new THREE.CylinderGeometry(.5, .5, 1, 12).translate(0, .5, 0)),
    cyl6: ni(new THREE.CylinderGeometry(.5, .5, 1, 6).translate(0, .5, 0)),
    cone: ni(new THREE.ConeGeometry(.5, 1, 12).translate(0, .5, 0)),
    pyr: ni(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0)),
    dome: ni(new THREE.SphereGeometry(.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1)),
    disc: ni(new THREE.CylinderGeometry(.5, .5, 1, 24).translate(0, .5, 0)),
  };
  // rounded slab (superellipse outline, 1 x 1 base, height 1): used for flat ground plates so they are not hard rectangles
  const sh = new THREE.Shape(); for (let k = 0; k <= 48; k++) { const t = k / 48 * Math.PI * 2, c = Math.cos(t), s2 = Math.sin(t), x = Math.sign(c) * Math.abs(c) ** .35 * .5, y = Math.sign(s2) * Math.abs(s2) ** .35 * .5; k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  T.slab = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2); if (T.slab.index) T.slab = T.slab.toNonIndexed();
  // gable prism: 1 x 1 base, ridge along x at height 1
  const g = new THREE.BufferGeometry(), v = [];
  const A = [-.5, 0, -.5], B = [.5, 0, -.5], Cc = [.5, 0, .5], D = [-.5, 0, .5], E = [-.5, 1, 0], F = [.5, 1, 0];
  [[A, E, B], [B, E, F], [D, Cc, E], [Cc, F, E], [A, D, E], [B, F, Cc]].forEach(t => t.forEach(p => v.push(...p)));
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); T.gable = g;
  return T;
}

// ---------- builder ----------
function Builder() { this.parts = []; this.det = false; this.bb = [1e9, -1e9, 1e9, -1e9, 0]; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
Builder.prototype.add = function (t, x, y, z, w, h, d, col, ry = 0, rx = 0, rz = 0) {
  if (t === 'box' && y <= .001 && y >= -.001 && h <= .03 && !rx && !rz) t = 'slab';   // flat ground plate -> rounded corners
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(w, h, d);
  const m = new THREE.Matrix4().compose(_p, _q, _s);
  this.parts.push({ g: T[t], m, col, det: this.det });
  const r = Math.hypot(w, d) / 2;   // loose footprint bound
  if (!this.det || h > .3) { const b = this.bb; b[0] = Math.min(b[0], x - r); b[1] = Math.max(b[1], x + r); b[2] = Math.min(b[2], z - r); b[3] = Math.max(b[3], z + r); b[4] = Math.max(b[4], y + h); }
  return this;
};
Builder.prototype.geo = function (g, col) { this.parts.push({ g, m: new THREE.Matrix4(), col, det: this.det }); return this; };
// extrude an outline [[x,z],...] from y0 to y1
Builder.prototype.prism = function (poly, y0, y1, wall, roof) {
  const v = [], cv = [];
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const tri = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), []);
  const wc = new THREE.Color(wall), rc = new THREE.Color(roof);
  for (const [i, j, k] of tri) {
    let a = poly[i], b = poly[j], c = poly[k];
    if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) [b, c] = [c, b];
    for (const p of [a, b, c]) { v.push(p[0], y1, p[1]); cv.push(rc.r, rc.g, rc.b); }
  }
  for (let k = 0; k < poly.length; k++) {
    let a = poly[k], b = poly[(k + 1) % poly.length];
    const nx = b[1] - a[1], nz = -(b[0] - a[0]), mxp = (a[0] + b[0]) / 2 - cx, mzp = (a[1] + b[1]) / 2 - cz;
    if (nx * mxp + nz * mzp < 0) [a, b] = [b, a];
    v.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
    for (let q = 0; q < 6; q++) cv.push(wc.r, wc.g, wc.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(cv, 3));
  this.parts.push({ g, m: new THREE.Matrix4(), col: null, det: this.det });
  const b = this.bb; for (const p of poly) { b[0] = Math.min(b[0], p[0]); b[1] = Math.max(b[1], p[0]); b[2] = Math.min(b[2], p[1]); b[3] = Math.max(b[3], p[1]); } b[4] = Math.max(b[4], y1);
  return this;
};
Builder.prototype.merge = function (lod) {
  const ps = this.parts.filter(p => !(lod && p.det));
  let n = 0; for (const p of ps) n += p.g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color(); let o = 0;
  for (const p of ps) {
    const P = p.g.attributes.position, N = p.g.attributes.normal, K = p.g.attributes.color; nm.getNormalMatrix(p.m);
    if (p.col !== null) c.setHex(p.col);
    for (let i = 0; i < P.count; i++, o++) {
      v.fromBufferAttribute(P, i).applyMatrix4(p.m); pos.set([v.x, v.y, v.z], o * 3);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], o * 3);
      if (p.col === null) col.set([K.getX(i), K.getY(i), K.getZ(i)], o * 3); else col.set([c.r, c.g, c.b], o * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere(); return g;
};

// ---------- reusable details ----------
function palm(b, x, z, s = 1) {
  const d = b.det; b.det = true;
  b.add('cyl6', x, 0, z, .025 * s, .9 * s, .025 * s, C.trunk, 0, .08);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.add('box', x + Math.cos(a) * .07 * s, .86 * s, z + Math.sin(a) * .07 * s, .16 * s, .025, .04 * s, C.leaf, -a, 0, -.35); }
  b.det = d;
}
function tree(b, x, z, s = 1) { const d = b.det; b.det = true; b.add('cyl6', x, 0, z, .03 * s, .25 * s, .03 * s, C.trunk); b.add('cone', x, .2 * s, z, .16 * s, .7 * s, .16 * s, C.leaf); b.det = d; }
function brella(b, x, z, col) { const d = b.det; b.det = true; b.add('cyl6', x, 0, z, .008, .3, .008, C.white); b.add('cone', x, .28, z, .1, .08, .1, col); b.det = d; }
function hut(b, x, z, w = .14, h = .3) { b.add('box', x, 0, z, w, h, w, C.cream); b.add('pyr', x, h, z, w * 1.35, h * .8, w * 1.35, C.thatch); }
function boat(b, x, z, col, ry = 0, L = .22) { const d = b.det; b.det = true; b.add('box', x, 0, z, L, .06, L * .28, col, ry); b.det = d; }
function floors(b, x, z, w, d, h, n, col = C.dark, faces = 'xz') { // thin window bands wrapped round a block
  const db = b.det; b.det = true;
  for (let i = 0; i < n; i++) {
    const y = (i + .45) / n * h;
    if (faces.includes('z')) { b.add('box', x, y, z - d / 2 - .004, w * .9, h / n * .28, .01, col); b.add('box', x, y, z + d / 2 + .004, w * .9, h / n * .28, .01, col); }
    if (faces.includes('x')) { b.add('box', x - w / 2 - .004, y, z, .01, h / n * .28, d * .9, col); b.add('box', x + w / 2 + .004, y, z, .01, h / n * .28, d * .9, col); }
  }
  b.det = db;
}
const aspect = (L, lo = .35) => L && L.fp ? Math.max(lo, Math.min(1, L.fp[1] / L.fp[0])) : .6;

// generic shapes for places with no usable reference (flagged in the README)
function lounge(b, v) {
  b.add('box', 0, 0, 0, 1, .02, .62, C.pave);
  b.add('box', -.08, 0, -.05, .62, .55, .36, C.white); b.add('box', -.08, .55, -.05, .66, .05, .4, C.dark);
  b.add('box', -.08, .6, -.05, .4, .4, .26, C.white); b.add('box', -.08, 1, -.05, .48, .04, .32, C.dark);
  b.add('box', .38, .38, -.05, .22, .03, .4, C.wood);
  for (let i = 0; i < 4; i++) b.add('cyl6', .3 + (i % 2) * .16, 0, -.2 + (i > 1) * .3, .015, .38, .015, C.wood);
  b.det = true; for (let i = 0; i < 4; i++) brella(b, -.35 + i * .2, .24, C.boat[(i + v) % 4]); b.det = false;
  palm(b, -.45, -.25); palm(b, .45, .25);
}
function beach(b, L, opt = {}) {
  b.add('box', 0, 0, 0, 1.3, .015, .5, C.sand);
  const huts = opt.huts || 3; for (let i = 0; i < huts; i++) hut(b, -.45 + i * (.9 / Math.max(1, huts - 1)), -.12, .16, .3);
  b.det = true; for (let i = 0; i < 6; i++) brella(b, -.5 + i * .2, .12, C.boat[i % 4]); b.det = false;
  for (let i = 0; i < 5; i++) palm(b, -.55 + i * .27, -.24 + (i % 2) * .05);
  if (opt.boats) for (let i = 0; i < opt.boats; i++) boat(b, -.3 + i * .2, .3 + (i % 2) * .05, C.boat[i % 4], .3);
}
function resort(b, n, pool = true) {
  b.add('box', 0, 0, 0, 1.2, .015, .8, C.lawn);
  b.add('box', 0, 0, -.2, .5, .5, .22, C.cream); b.add('pyr', 0, .5, -.2, .6, .35, .3, C.thatch);
  for (let i = 0; i < n; i++) { const x = -.48 + (i % 5) * .24, z = .12 + Math.floor(i / 5) * .2; b.add('box', x, 0, z, .12, .25, .12, C.white); b.add('pyr', x, .25, z, .16, .15, .16, C.roofgrey); }
  if (pool) b.add('box', .38, 0, -.22, .26, .03, .14, C.water);
  for (let i = 0; i < 6; i++) palm(b, -.55 + i * .22, -.36);
}
function stand(b, x, z, w, d, h, ry = 0) { const s = 3; for (let i = 0; i < s; i++) b.add('box', x, 0, z + (i - 1) * d / s * (ry ? 0 : 1), w, h * (i + 1) / s, d / s, C.concrete, ry); }

// ---------- one model per place ----------
const MODELS = {
  stadium(b, L) {       // real size, in metres (see `real` below)
    const rx = L.fp[0] / 2, rz = L.fp[1] / 2;
    const prof = [[.66, 0], [.7, .25], [.96, 1], [1.03, 1], [1.05, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    b.geo(new THREE.LatheGeometry(prof, 48).scale(rx, 18, rz).toNonIndexed(), C.concrete);
    b.add('disc', 0, 0, 0, rx * 1.36, .6, rz * 1.36, 0xc0583a);           // track
    b.add('box', 0, .62, 0, 105, .2, 68, C.grass);                          // FIFA-size pitch
    b.det = true; b.add('box', 0, .83, 0, .6, .05, 68, C.line); b.add('box', -52.3, .83, 0, .6, .05, 68, C.line); b.add('box', 52.3, .83, 0, .6, .05, 68, C.line);
    b.add('box', 0, .83, -33.8, 105, .05, .6, C.line); b.add('box', 0, .83, 33.8, 105, .05, .6, C.line); b.det = false;
    b.add('box', 0, 18, -rz * 1.0, rx * .9, 1, rz * .32, C.white, 0, -.12);  // cantilever roof over one long stand (side assumed)
    b.bb = [-rx * 1.05, rx * 1.05, -rz * 1.05, rz * 1.05, 19];
  },
  lumley(b, L) { beach(b, L, { huts: 3 }); b.add('box', .45, 0, -.12, .26, .38, .18, C.white); b.add('box', .45, .38, -.12, .3, .03, .22, C.dark); },
  golf(b) {
    b.add('disc', 0, 0, 0, 1.2, .015, .75, C.lawn);
    b.add('box', -.3, 0, -.15, .5, .4, .26, C.white); b.add('pyr', -.3, .4, -.15, .6, .25, .34, C.roofgrey);
    b.add('disc', .3, .015, .12, .38, .01, .26, 0x8fd16a); b.add('disc', .1, .015, .25, .14, .01, .08, C.sand);
    b.add('cyl6', .34, 0, .1, .01, .8, .01, C.white); b.add('box', .38, .66, .1, .08, .12, .006, C.red);
    for (let i = 0; i < 4; i++) tree(b, -.5 + i * .3, .32);
  },
  amuse(b) {
    b.add('box', 0, 0, 0, 1.2, .015, .9, C.grass);
    b.add('box', -.5, 0, 0, .04, .5, .04, C.red); b.add('box', -.5, 0, .2, .04, .5, .04, C.red); b.add('box', -.5, .5, .1, .06, .06, .28, C.red); // gate
    b.add('disc', .05, 0, 0, .34, .08, .34, C.white); b.add('cyl', .05, .08, 0, .04, .4, .04, C.steel); b.add('cone', .05, .45, 0, .44, .25, .44, C.red);  // carousel
    b.det = true; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.add('box', .05 + Math.cos(a) * .12, .08, Math.sin(a) * .12, .04, .12, .04, C.boat[i % 4]); }
    b.add('box', .4, 0, -.25, .3, .02, .015, C.steel); b.add('box', .27, 0, -.25, .015, .35, .015, C.steel); b.add('box', .53, 0, -.25, .015, .35, .015, C.steel); b.add('box', .4, .35, -.25, .28, .015, .015, C.steel); b.det = false;
    for (let i = 0; i < 6; i++) tree(b, -.4 + (i % 3) * .3, i < 3 ? -.35 : .38);
  },
  market(b, L) {
    b.prism(L.poly.map(([x, z]) => [x, z * 1.6]), 0, .85, C.cream, C.roofgrey);
    b.add('gable', 0, .85, 0, 1, .22, .3, C.roofgrey);
    b.det = true; for (let i = 0; i < 9; i++) { const x = -.44 + i * .11; b.add('box', x, 0, -.2, .06, .36, .02, C.dark); b.add('box', x, 0, .2, .06, .36, .02, C.dark); }
    b.add('box', -.2, .45, -.2, .2, .3, .015, 0x2a9d8f); b.add('box', .22, .45, -.2, .2, .3, .015, 0xe76f51); b.det = false;   // painted murals on the walls
  },
  attouga(b, L) {
    const D = aspect(L, .6);
    b.add('box', 0, 0, 0, 1, .02, D, C.grass);
    b.det = true; b.add('box', 0, .02, 0, .01, .01, D * .9, C.line); b.add('box', 0, .02, -D * .45, .95, .01, .01, C.line); b.add('box', 0, .02, D * .45, .95, .01, .01, C.line); b.det = false;
    b.add('box', 0, 0, -D * .58, .9, .28, .12, C.concrete); b.add('box', 0, 0, -D * .66, .9, .5, .06, C.concrete);
    b.add('box', 0, 0, D * .58, .9, .2, .1, C.concrete);
  },
  leicester(b, L) {
    b.prism(L.poly, 0, .6, C.white, C.concrete);
    b.add('cyl6', -.2, 0, .02, .1, 4.2, .1, C.steel); b.add('cone', -.2, 0, .02, .24, 1.4, .24, C.steel);      // main mast (shortened)
    b.det = true; for (let i = 1; i < 8; i++) b.add('box', -.2, i * .5, .02, .16, .02, .16, C.steel); b.det = false;
    b.add('cyl6', .32, 0, -.1, .06, 2.4, .06, C.steel);                                                      // second mast
    b.add('box', .1, .9, .42, .7, .06, .3, C.wood); b.add('box', .1, 0, .42, .05, .9, .05, C.wood);          // viewing deck
    b.det = true; b.add('box', .1, .96, .57, .7, .12, .01, C.white); b.det = false;
  },
  tacugama(b) {
    b.add('box', 0, 0, 0, 1.2, .015, .9, 0x3f7f3a);
    for (const [x, z] of [[-.3, -.15], [0, .1], [.3, -.12]]) { b.add('cyl', x, 0, z, .18, .28, .18, C.cream); b.add('cone', x, .28, z, .28, .3, .28, C.thatch); }
    for (const [x, z] of [[.45, .28], [.5, .32]]) b.add('box', x, 0, z, .03, .55, .03, C.wood);                      // treehouse on stilts
    b.add('box', .48, .55, .3, .2, .2, .16, C.wood); b.add('pyr', .48, .75, .3, .26, .2, .22, C.thatch);
    for (let i = 0; i < 6; i++) tree(b, -.58 + i * .23, -.42, .9);
  },
  hq(b) { lounge(b, 0); }, chapter(b) { b.group(buildChapterOne(THREE), 6); }, kabbana(b) { lounge(b, 2); }, kona(b) { lounge(b, 3); },
  radisson(b, L) {
    b.add('box', 0, 0, .55, 1.4, .015, .7, C.lawn);                                                          // garden
    b.prism(L.poly, 0, 2.0, C.white, C.concrete); floors(b, 0, 0, 1, .42, 2.0, 5);
    b.add('box', 0, 0, -.28, .22, .3, .12, C.white); b.add('box', 0, .3, -.3, .3, .04, .18, C.dark);           // central entrance (symmetrical front)
    for (let i = 0; i < 6; i++) palm(b, -.6 + i * .24, .7);
  },
  bintumani(b, L) {
    b.prism(L.poly, 0, 1.8, C.white, C.concrete); floors(b, 0, .02, .95, .5, 1.8, 6, C.dark, 'z');
    b.add('box', 0, 0, .65, 1.1, .02, .5, C.asphalt);                                                        // car park
    b.det = true; for (let i = 0; i < 9; i++) b.add('box', -.48 + i * .12, .02, .65, .008, .005, .3, C.line);
    for (let i = 0; i < 7; i++) b.add('box', -.42 + i * .12, .02, .58 + (i % 2) * .12, .05, .05, .09, C.boat[i % 4]); b.det = false;
  },
  lead(b, L) {
    b.prism(L.poly, 0, 1.1, C.white, C.concrete); floors(b, 0, 0, 1, .42, 1.1, 2);
    for (const [x, z] of [[-.4, .45], [0, .55], [.4, .45]]) { b.add('box', x, 0, z, .3, 1.1, .2, C.white); b.add('box', x, 1.1, z, .32, .03, .22, C.concrete); }
    b.add('box', .05, 0, .3, .34, .025, .12, C.pave); b.add('box', -.02, .02, .3, .22, .02, .08, C.water); b.add('box', .17, .02, .3, .07, .02, .07, C.water);  // pool + children's pool
  },
  aqua(b) {
    b.add('box', 0, 0, 0, 1, .015, .6, C.pave); b.add('box', -.15, 0, -.1, .5, .45, .3, C.white); b.add('box', -.15, .45, -.1, .54, .04, .34, C.roofgrey);
    b.add('box', .3, 0, .25, .3, .02, .14, C.concrete, .2);                                                  // slipway
    b.det = true; for (let i = 0; i < 3; i++) { boat(b, .3 + i * .12, -.1, C.white, 1.57, .16); b.add('cyl6', .3 + i * .12, .04, -.1, .006, .32, .006, C.white); } b.det = false;
  },
  sugarland(b, L) { beach(b, L, { huts: 2 }); },
  francos(b, L) { resort(b, 4); },
  oceanview(b) { resort(b, 6); },
  theplace(b) { resort(b, 10); },
  island(b) {
    b.add('box', 0, 0, .25, 1.3, .015, .35, C.sand);
    b.add('disc', 0, 0, -.18, 1, .12, .5, C.rock);                                                            // rocky shelf off the beach
    for (let i = 0; i < 6; i++) hut(b, -.38 + i * .15, -.18 + (i % 2) * .08, .12, .28);
    for (let i = 0; i < 4; i++) palm(b, -.5 + i * .33, .3);
  },
  kent(b, L) { beach(b, L, { huts: 2, boats: 4 }); },
  countrylodge(b) {
    b.add('box', 0, 0, 0, 1.2, .015, .8, C.lawn);
    b.add('box', -.2, 0, -.15, .6, .9, .26, C.white); b.add('box', .25, 0, .05, .3, .7, .4, C.white); floors(b, -.2, -.15, .6, .26, .9, 3);
    b.add('box', -.2, .9, -.15, .64, .04, .3, C.concrete); b.add('box', .25, .7, .05, .34, .04, .44, C.concrete);
    b.add('box', -.2, 0, .2, .3, .03, .14, C.water);                                                          // outdoor pool
  },
  swiss(b) {
    b.add('box', 0, 0, 0, 1, .015, .6, C.pave);
    b.add('box', 0, 0, -.05, .8, 1.5, .34, C.white); floors(b, 0, -.05, .8, .34, 1.5, 5); b.add('box', 0, 1.5, -.05, .84, .05, .38, C.concrete);
    b.add('box', .25, .3, .2, .3, .03, .14, C.red); b.add('box', .25, 0, .27, .02, .3, .02, C.dark);          // café awning
  },
  view(b) {
    b.add('box', 0, 0, 0, .8, .015, .5, C.pave);
    b.add('box', 0, 0, 0, .7, 1.9, .4, C.white); floors(b, 0, 0, .7, .4, 1.9, 6);
    b.add('box', 0, 1.9, 0, .72, .04, .42, C.concrete);                                                       // top-floor terrace
    b.add('box', -.1, 1.94, 0, .3, .3, .2, C.glass); b.add('box', 0, 2.24, 0, .5, .03, .34, C.dark);
    b.det = true; b.add('box', 0, 1.94, .2, .7, .07, .01, C.white); b.add('box', 0, 1.94, -.2, .7, .07, .01, C.white); b.det = false;
  },
  hello(b) {
    b.add('box', 0, 0, 0, .9, .015, .55, C.pave); b.add('box', 0, 0, 0, .7, .7, .38, C.cream); b.add('gable', 0, .7, 0, .76, .3, .42, C.roofgrey);
    b.add('box', 0, .45, -.2, .4, .14, .015, C.dark);                                                         // signboard (blank: no logos)
  },
  cotton(b) {
    b.add('disc', 0, 0, 0, 1, .01, 1, C.asphalt); b.add('disc', 0, .01, 0, .62, .03, .62, C.grass);           // roundabout
    b.add('cyl', 0, 0, 0, .2, .5, .2, C.trunk);                                                               // remaining trunk
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.add('box', Math.cos(a) * .14, 0, Math.sin(a) * .14, .12, .26, .04, C.trunk, -a); }  // buttress roots
    b.add('dome', .04, .45, 0, .22, .25, .2, C.leaf);                                                         // surviving leafy part
  },
  state(b, L) {
    b.add('box', 0, 0, 0, 1.2, .015, .75, C.lawn);
    b.prism(L.poly, 0, .9, C.white, C.roofgrey);
    b.add('box', -.05, 0, 0, .14, 1.7, .14, C.white); b.add('pyr', -.05, 1.7, 0, .17, .2, .17, C.roofgrey);  // central tower
    b.add('box', 0, 0, .36, 1.1, .35, .05, C.stone);                                                          // Fort Thornton bastion wall
    for (const x of [-.55, .55]) b.add('box', x, 0, .36, .14, .4, .14, C.stone, Math.PI / 4);
    b.add('box', 0, 0, .36, .12, .42, .07, C.stone); b.add('box', 0, 0, .36, .06, .24, .08, C.dark);           // gate
  },
  parliament(b, L) {
    b.add('box', 0, 0, 0, 1.2, .015, 1.1, C.pave);
    b.prism(L.poly.map(([x, z]) => [x * .9, z * .9]), 0, .7, C.concrete, C.concrete);
    b.add('box', 0, .7, 0, .7, .2, .7, C.concrete); b.add('box', 0, .9, 0, .5, .15, .5, C.concrete);         // stepped terraces
    b.add('dome', 0, 1.05, 0, .32, .25, .32, C.pale);                                                         // the short dome
    b.add('cyl', .52, 0, .42, .2, .7, .2, C.stone); b.add('cyl', .52, .7, .42, .22, .05, .22, C.stone);       // Martello tower at the entrance
  },
  cathedral(b, L) {
    b.prism(L.poly.map(([x, z]) => [x * .85 + .07, z]), 0, .8, C.pale, C.pale);
    b.add('gable', .07, .8, 0, .85, .35, .5, C.roofgrey);
    b.add('box', -.4, 0, 0, .22, 1.35, .22, C.pale); b.add('box', -.4, 1.35, 0, .25, .06, .25, C.stone);     // squat square tower
    b.det = true; for (const x of [-.47, -.33]) for (const z of [-.11, .11]) b.add('box', x, 1.41, z, .04, .08, .04, C.stone);
    for (let i = 0; i < 5; i++) { b.add('box', -.15 + i * .14, .25, -.27, .05, .3, .01, C.dark); b.add('box', -.15 + i * .14, .25, .27, .05, .3, .01, C.dark); } b.det = false;
  },
  mosque(b) {
    b.add('box', 0, 0, 0, 1, .015, .85, C.pave);
    b.add('box', 0, 0, 0, .62, .8, .55, C.white); b.add('cyl', 0, .8, 0, .3, .12, .3, C.white); b.add('dome', 0, .92, 0, .3, .5, .3, C.pale);
    for (const x of [-.4, .4]) { b.add('cyl', x, 0, -.32, .07, 2.4, .07, C.white); b.add('cyl', x, 1.9, -.32, .1, .06, .1, C.pale); b.add('cone', x, 2.4, -.32, .07, .3, .07, C.pale); }
  },
  youyi(b) {
    b.add('box', 0, 0, 0, 1.1, .015, .55, C.pave);
    b.add('box', 0, 0, 0, 1, 3.0, .34, C.cream); floors(b, 0, 0, 1, .34, 3.0, 9); b.add('box', 0, 3.0, 0, 1.02, .05, .36, C.concrete);
    b.add('box', 0, 0, -.25, .4, .35, .16, C.cream);
  },
  fbc(b, L) {
    b.add('box', 0, 0, .1, 1.3, .015, 1, C.lawn);
    b.prism(L.poly, 0, 1.1, C.white, C.concrete);
    b.add('box', -.2, 0, .38, .6, .8, .22, C.white); b.add('box', .45, 0, .3, .25, .6, .4, C.white);
    b.det = true; for (let i = 0; i < 12; i++) b.add('box', -.46 + i * .085, 0, -.17, .012, 1.1, .05, C.concrete);  // sun-shading fins
    for (let i = 0; i < 7; i++) b.add('box', -.47 + i * .09, 0, .26, .012, .8, .04, C.concrete); b.det = false;
  },
  cape(b) {
    b.add('disc', 0, 0, 0, .7, .03, .7, C.rock);
    b.add('cyl', 0, 0, 0, .2, 2.4, .2, C.white);
    for (let i = 0; i < 3; i++) b.add('cyl', 0, .5 + i * .6, 0, .205, .22, .205, C.red);                     // three red bands
    b.add('cyl', 0, 2.4, 0, .26, .05, .26, C.dark); b.add('cyl', 0, 2.45, 0, .16, .28, .16, C.red); b.add('cone', 0, 2.73, 0, .2, .15, .2, C.red);  // red lantern
  },
  quay(b) {
    b.add('box', 0, 0, 0, 1.6, .05, .6, C.concrete);
    b.det = true; for (let i = 0; i < 18; i++) b.add('box', -.6 + (i % 6) * .14, .05 + Math.floor(i / 6) % 2 * .12, -.1 + Math.floor(i / 12) * .2 + (i % 3) * .002, .12, .12, .05, C.cont[i % 6]); b.det = false;
    for (const x of [-.3, .3]) { b.add('box', x - .08, .05, .22, .03, .9, .03, C.red); b.add('box', x + .08, .05, .22, .03, .9, .03, C.red); b.add('box', x, .95, .32, .05, .05, .55, C.red); }
    b.add('box', 0, 0, .46, 1.1, .3, .16, C.dark); b.add('box', -.35, .3, .46, .2, .25, .14, C.white);        // ship alongside
  },
  kissyferry(b) {
    b.add('box', 0, 0, -.15, .9, .02, .35, C.pave);
    b.add('box', -.15, 0, -.18, .5, .45, .24, C.cream); b.add('gable', -.15, .45, -.18, .56, .2, .3, C.roofgrey);   // waiting hall
    b.add('box', .25, 0, .15, .1, .04, .55, C.concrete);                                                       // ramp / pier
    b.add('box', .25, 0, .7, .34, .2, .7, C.white); b.add('box', .25, .2, .6, .3, .06, .4, C.dark); b.add('box', .25, .26, .5, .2, .3, .2, C.white); b.add('box', .25, .56, .5, .22, .04, .22, C.red);    // car ferry
  },
  seacoach(b) {
    b.add('box', 0, 0, -.18, .7, .02, .3, C.pave);
    b.add('box', -.1, 0, -.2, .36, .4, .2, C.white); b.add('box', -.1, .4, -.2, .4, .03, .24, C.dark);
    b.add('box', .1, 0, .15, .08, .04, .6, C.wood);                                                            // jetty
    boat(b, .25, .25, C.white, 1.57, .24); boat(b, -.05, .3, C.boat[3], 1.57, .24);
  },
  banana(b) {
    b.add('box', 0, 0, 0, 1.3, .015, .6, C.sand);
    b.add('box', -.25, 0, -.08, .34, .45, .18, C.white); b.add('gable', -.25, .45, -.08, .36, .2, .2, C.red);   // whitewashed St Luke's church
    b.add('box', -.45, 0, -.08, .06, .7, .06, C.white);
    b.add('box', .2, 0, -.15, .3, .3, .02, C.stone); b.add('box', .2, 0, .02, .3, .22, .02, C.stone); b.add('box', .06, 0, -.07, .02, .26, .17, C.stone);  // ruins of the 1881 church
    b.add('box', .1, 0, .45, .07, .04, .5, C.wood);                                                            // jetty
    b.add('box', .03, 0, .25, .02, .3, .02, C.wood); b.add('box', .17, 0, .25, .02, .3, .02, C.wood); b.add('box', .1, .26, .25, .16, .05, .01, C.white);  // welcome banner
    boat(b, .25, .6, C.boat[0], .4); boat(b, -.05, .62, C.boat[1], -.3);
    for (let i = 0; i < 5; i++) palm(b, -.55 + i * .27, .22);
  },
};
// generic models for places added later (no references for their buildings; flagged in LANDMARKS.md)
MODELS.gigibonta = function (b) { lounge(b, 1); };
MODELS.decode = function (b, L) { beach(b, L, { huts: 2 }); };   // generic: beach bar with huts and umbrellas
MODELS.warehouse = function (b) {          // club in a warehouse-style shed
  b.add('box', 0, 0, 0, 1.1, .015, .6, C.pave);
  b.add('box', 0, 0, 0, .9, .55, .45, C.concrete); b.add('gable', 0, .55, 0, .96, .22, .5, C.roofgrey);
  b.add('box', 0, .2, -.23, .3, .3, .02, C.dark); b.add('box', 0, .48, -.235, .5, .06, .01, C.boat[0]);
};
MODELS.fcc = function (b) {                // New City Hall: 15 storeys (storey count from sources; shape generic)
  b.add('box', 0, 0, 0, .9, .015, .6, C.pave);
  b.add('box', 0, 0, 0, .6, 3.6, .42, C.white); floors(b, 0, 0, .6, .42, 3.6, 15, C.glass); b.add('box', 0, 3.6, 0, .62, .05, .44, C.concrete);
  b.add('box', 0, 0, -.28, .4, .3, .14, C.white);
};
MODELS.jmbicc = function (b) {             // conference centre: wide hall with an entrance canopy
  b.add('box', 0, 0, 0, 1.4, .015, .9, C.pave);
  b.add('box', 0, 0, .05, 1.2, .6, .6, C.cream); b.add('box', 0, .6, .05, 1.24, .06, .64, C.roofgrey);
  b.add('box', 0, 0, -.25, .5, .35, .02, C.glass); b.add('box', 0, .42, -.36, .7, .04, .24, C.white);
  for (const x of [-.3, .3]) b.add('cyl6', x, 0, -.45, .02, .42, .02, C.white);
};
MODELS.ballanta = function (b) {          // generic: two-storey school building with a small covered stage
  b.add('box', 0, 0, 0, 1, .015, .65, C.pave);
  b.add('box', -.12, 0, .05, .62, .55, .4, C.cream); floors(b, -.12, .05, .62, .4, .55, 2); b.add('gable', -.12, .55, .05, .66, .18, .44, C.roofgrey);
  b.add('box', .36, 0, -.08, .24, .02, .3, C.wood); b.add('box', .36, .3, -.08, .28, .03, .34, C.boat[3]);
  for (const x of [.25, .47]) for (const z of [-.22, .06]) b.add('cyl6', x, 0, z, .02, .3, .02, C.white);
  tree(b, .38, .22);
};
MODELS.limkokwing = function (b) {        // generic: campus block with a glass front, lawn and palms
  b.add('box', 0, 0, 0, 1.3, .015, .9, C.lawn);
  b.add('box', 0, 0, .1, 1, .7, .4, C.white); floors(b, 0, .1, 1, .4, .7, 3, C.glass); b.add('box', 0, .7, .1, 1.04, .05, .44, C.dark);
  b.add('box', 0, 0, -.12, .36, .5, .06, C.glass); b.add('box', 0, .5, -.16, .5, .04, .16, C.white);
  palm(b, -.55, -.3); palm(b, .55, -.3); palm(b, -.55, .35);
};
MODELS.odc = function (b) {               // generic: modern office block with a glass front and an orange band
  b.add('box', 0, 0, 0, 1.2, .015, .8, C.pave);
  b.add('box', 0, 0, .05, .9, .8, .45, C.white); floors(b, 0, .05, .9, .45, .8, 4, C.glass); b.add('box', 0, .8, .05, .94, .05, .49, C.dark);
  b.add('box', 0, .6, -.18, .92, .08, .02, 0xff7900); b.add('box', 0, 0, -.2, .3, .25, .06, C.glass);
  tree(b, -.5, -.25); tree(b, .5, -.25);
};
MODELS.chickentown = function (b) {       // generic: beachfront fast-food restaurant with a red roof band, sign and outdoor tables
  b.add('box', 0, 0, 0, 1.1, .015, .7, C.sand);
  b.add('box', -.1, 0, .08, .62, .4, .38, C.white); b.add('box', -.1, .4, .08, .66, .08, .42, C.red); b.add('box', -.1, 0, -.12, .4, .26, .02, C.glass);
  b.add('box', -.1, .5, -.1, .3, .1, .02, 0xffd23f);
  for (let i = 0; i < 3; i++) { b.add('box', .38, 0, -.22 + i * .18, .12, .08, .12, C.wood); brella(b, .38, -.22 + i * .18, C.red); }
  palm(b, -.48, -.25);
};
MODELS.cabenda = function (b) {          // generic: mid-rise hotel block with a pool deck and palms
  b.add('box', 0, 0, 0, 1.2, .015, .8, C.pave);
  b.add('box', -.15, 0, .1, .7, .75, .4, C.cream); floors(b, -.15, .1, .7, .4, .75, 4); b.add('box', -.15, .75, .1, .74, .05, .44, C.roofgrey);
  b.add('box', -.15, 0, -.12, .3, .2, .06, C.glass); b.add('box', -.15, .2, -.16, .42, .03, .14, C.red);
  b.add('box', .38, 0, -.12, .32, .03, .4, C.water);
  b.det = true; for (let i = 0; i < 3; i++) brella(b, .38, -.28 + i * .16, C.boat[i % 4]); b.det = false;
  palm(b, .5, .32); palm(b, -.55, -.3);
};
MODELS.mangopeak = function (b) {        // generic: hillside restaurant with a covered terrace and trees
  b.add('box', 0, 0, 0, 1.1, .015, .75, C.lawn);
  b.add('box', -.2, 0, .1, .5, .4, .35, C.cream); b.add('gable', -.2, .4, .1, .56, .16, .4, C.roofgrey);
  b.add('box', .28, 0, -.05, .42, .03, .5, C.wood); b.add('box', .28, .32, -.05, .46, .03, .54, C.thatch);
  for (const x of [.1, .46]) for (const z of [-.27, .17]) b.add('cyl6', x, 0, z, .015, .32, .015, C.wood);
  tree(b, -.45, -.25); tree(b, .45, .3); tree(b, -.1, -.3);
};
MODELS.sportszone = function (b) {       // generic: sports centre with an outdoor pitch (kept small: it sits between beach venues)
  const k = .65;
  b.add('box', 0, 0, 0, 1.2 * k, .015, .8 * k, C.pave);
  b.add('box', -.3 * k, 0, .05 * k, .5 * k, .32, .55 * k, C.white); b.add('box', -.3 * k, .32, .05 * k, .54 * k, .04, .59 * k, C.roofgrey);
  b.add('box', -.3 * k, .1, -.23 * k, .3 * k, .1, .01, C.glass);
  b.add('box', .32 * k, 0, 0, .46 * k, .02, .66 * k, C.grass); b.add('box', .32 * k, .02, 0, .02, .005, .66 * k, C.white);
  for (const z of [-.33, .33]) b.add('box', .32 * k, 0, z * k, .14 * k, .08, .01, C.white);
};
MODELS.lacsvilla = function (b) {        // generic: two-storey villa in a walled garden
  b.add('box', 0, 0, 0, 1.1, .015, .8, C.lawn);
  b.add('box', -.1, 0, .05, .6, .5, .4, C.white); floors(b, -.1, .05, .6, .4, .5, 2); b.add('pyr', -.1, .5, .05, .66, .2, .46, C.roofgrey);
  b.add('box', -.1, 0, -.18, .24, .22, .06, C.wood);
  for (const z of [-.39, .39]) b.add('box', 0, 0, z, 1.1, .08, .02, C.cream);
  tree(b, .42, .2); palm(b, .42, -.22); palm(b, -.46, -.25);
};
MODELS.things = function (b) {            // generic: two-storey street-front venue with an awning and sign
  b.add('box', 0, 0, 0, .9, .015, .6, C.pave);
  b.add('box', 0, 0, .05, .7, .7, .42, C.cream); floors(b, 0, .05, .7, .42, .7, 2); b.add('box', 0, .7, .05, .74, .05, .46, C.roofgrey);
  b.add('box', 0, .1, -.17, .4, .22, .02, C.glass); b.add('box', 0, .34, -.24, .6, .03, .16, C.boat[2]);
  b.add('box', 0, .52, -.165, .4, .08, .01, C.dark);
  palm(b, -.4, -.22);
};
MODELS.bbqbox = function (b, L) { beach(b, L, { huts: 2 }); b.add('box', .35, 0, .05, .18, .12, .1, C.dark); };  // generic: grill on a beach
MODELS.lagoonda = function (b) {          // generic: hotel block, casino hall and club
  b.add('box', 0, 0, 0, 1.2, .015, .8, C.pave);
  b.add('box', -.25, 0, -.1, .5, 1.1, .4, C.cream); floors(b, -.25, -.1, .5, .4, 1.1, 4);
  b.add('box', .3, 0, .05, .5, .45, .5, C.white); b.add('box', .3, .45, .05, .54, .04, .54, C.dark);
  b.add('box', .3, .2, -.21, .3, .12, .02, C.boat[0]);
  palm(b, -.5, .3); palm(b, .55, -.3);
};
MODELS.airport = function (b, L) {   // terminal on its OSM outline; tower, runway and plane are illustrative
  b.add('box', .05, 0, .25, 2.0, .015, 1.6, C.grass);                                                     // airfield
  b.add('box', .05, .015, .2, 1.7, .01, .95, C.concrete);                                                  // apron
  b.prism(L.poly, .025, .75, C.glass, C.white);                                                            // terminal (OSM outline)
  b.prism(L.poly.map(([x, z]) => [x * .97, z * .97]), .75, .82, C.white, C.pale);                         // roof edge
  b.add('box', .05, .015, .88, 1.9, .012, .17, C.asphalt);                                                // runway
  b.det = true; for (let i = 0; i < 9; i++) b.add('box', -.75 + i * .2, .027, .88, .1, .004, .015, C.line); b.det = false;
  b.add('cyl', -.75, 0, -.3, .1, 1.1, .1, C.white); b.add('cyl', -.75, 1.1, -.3, .2, .14, .2, C.glass);    // control tower
  b.add('cone', -.75, 1.24, -.3, .22, .08, .22, C.white);
  const px = .72, pz = .15;                                                                              // airliner on the apron
  b.add('cyl', px, .05, pz, .07, .55, .07, C.white, 0, 0, Math.PI / 2);
  b.add('cone', px - .275, .05, pz, .07, .08, .07, C.white, 0, 0, Math.PI / 2);
  b.add('box', px - .02, .07, pz, .12, .012, .62, C.grey);                                                 // wings
  b.add('box', px + .24, .1, pz, .07, .12, .012, C.red);                                                   // tail fin
  b.add('box', px + .24, .085, pz, .06, .01, .22, C.grey);                                                 // tailplane
};
// ---------- LOR Restaurant & Rooftop Bar: the owner's own three.js model, kept as supplied ----------
// Modelled from photos of the building: a long charcoal-clad commercial block on the Peninsular Highway
// (Juba–Goderich) with the sea behind; shops on the ground floor; a 3-storey left wing with a glass-railed roof
// terrace and billboard; a 4-storey right block with a glass rooftop bar; and the signature yellow frame
// (top band, right edge, diagonal down to a yellow panel with a black screen). Tenant logos/wordmarks are left
// off on purpose – signs are plain panels. Sizes are estimated from the photos (about 66 m long, 16 m tall).
// Units: metres, true size. Origin = ground centre. Axes: +X east, +Y up, -Z north. The road (front) is to the
// south (+Z in three.js) and the sea to the north. On the map the group is turned (ROT.lor) so the sea side
// faces the real shoreline.
// One change from the supplied code: its sea plane is left out, because the map already draws the real sea.
function buildLor(THREE) {
  const COLORS = {
    paving: 0x8c8f8f, charcoal: 0x45484d, band: 0x26282b, panel: 0x5b5e63, glass: 0x2b3a48, shop: 0x1a1f25,
    curtain: 0xe6e8ea, yellow: 0xf7b500, black: 0x0e0f10, gold: 0xc8a24a, white: 0xf5f4ee, signred: 0xc8282d,
    signblue: 0x2b3f9c, rail: 0x8fb3c9, skyglass: 0x8fa9bc, billboard: 0x9c7a3c, column: 0xb8322a, asphalt: 0x46484c, kerb: 0xbdbab2, sea: 0x1b8fc9, rock: 0x5a524b,
    trunk: 0x88501e, leaf: 0x309322, car1: 0xc9ccd1, car2: 0x1e1e20, plant: 0x2f7d32,
  };
  const mats = {};
  const mat = (c) => (mats[c] ??= new THREE.MeshStandardMaterial({
    color: COLORS[c], roughness: ['glass', 'rail', 'skyglass'].includes(c) ? 0.2 : 0.8, metalness: 0,
    transparent: c === 'rail', opacity: c === 'rail' ? 0.5 : 1,
  }));
  const g = new THREE.Group(); g.name = 'lor_restaurant';

  // box(x, z, y0, sx, sz, sy, colour): x east, z = metres NORTH of the front line (road side is negative), y0 base
  const box = (x, z, y0, sx, sz, sy, c, rotZ = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(c));
    m.position.set(x, y0 + sy / 2, -z); m.rotation.z = rotZ; g.add(m); return m;
  };
  const cyl = (x, z, y0, r1, r2, h, c, seg = 10) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, h, seg), mat(c));
    m.position.set(x, y0 + h / 2, -z); g.add(m); return m;
  };

  const D = 20, F = -D / 2;                 // depth; F = front face line (road side)
  const GF = 4.5, FH = 3.6;                 // ground-floor and upper-floor heights
  const front = (x, y0, sx, sy, c, d = 0.25, out = 0) => box(x, F - d / 2 - out, y0, sx, d, sy, c);

  // ---- Site ------------------------------------------------------------------------------------------------------
  box(0, -6, 0, 84, 50, 0.12, 'paving');
  box(0, -27, 0, 84, 12, 0.1, 'asphalt');                                  // Peninsular Highway
  for (let i = 0; i < 20; i++) box(-38 + i * 4, -21.2, 0.1, 3.4, 0.6, 0.35, 'kerb');  // kerb blocks
  // box(0, 24, -0.3, 84, 18, 0.2, 'sea');                                  // sea behind the building (left out on the map)
  for (let i = 0; i < 14; i++) { const r = new THREE.Mesh(new THREE.SphereGeometry(1.3 + (i % 3) * 0.4, 8, 6), mat('rock')); r.scale.y = 0.5; r.position.set(-36 + i * 5.5, 0.1, -(15.5 + (i % 2))); g.add(r); }

  // ---- Ground floor: shops along the whole frontage ---------------------------------------------------------------
  box(0, 0, 0.12, 66, D, GF, 'charcoal');
  for (let i = 0; i < 16; i++) front(-31 + i * 4.13, 0.12, 3.7, 3.3, 'shop', 0.2);          // shop glazing
  front(0, 3.45, 66, 1.15, 'band', 0.4, 0.15);                                               // sign fascia
  front(-20, 3.6, 7, 0.8, 'signblue', 0.1, 0.55); front(-20.8, 3.65, 1.2, 0.7, 'signred', 0.1, 0.6);
  front(-1, 3.6, 8, 0.7, 'white', 0.1, 0.55); front(12, 3.6, 7, 0.7, 'white', 0.1, 0.55);
  front(24, 3.6, 7, 0.7, 'gold', 0.1, 0.55);

  // ---- Upper floors: ribbon windows between dark slab bands -------------------------------------------------------
  const wing = (x0, x1, nFloors) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box(cx, 0, GF + 0.12, w, D, nFloors * FH, 'charcoal');
    for (let f = 0; f < nFloors; f++) {
      const y = GF + 0.12 + f * FH;
      front(cx, y, w, 0.7, 'band', 0.4, 0.2);                                     // slab edge band
      front(cx, y + 0.7, w - 0.4, FH - 0.7, 'glass', 0.15);                       // ribbon glazing
      for (let k = 0; k < Math.floor(w / 3); k++) front(x0 + 1.5 + k * 3, y + 0.7, 0.12, FH - 0.7, 'band', 0.12, 0.1);  // mullions
    }
    front(cx, GF + 0.12 + nFloors * FH, w, 0.6, 'band', 0.4, 0.2);               // roof edge
  };
  wing(-33, -5, 2);                                                               // left wing: ground + 2
  wing(-5, 33, 3);                                                                // right block: ground + 3
  for (let k = 0; k < 6; k++) box(-30 + k * 4.6, F + 1.2, GF + 0.12 + FH + 0.7, 0.6, 0.6, FH - 0.7, 'column');   // red columns seen through the glass
  // curtains drawn in some first/second-floor bays of the right block (as in the photos)
  front(14, GF + 0.12 + FH + 0.8, 8, FH - 1.0, 'curtain', 0.1, 0.12);
  front(14, GF + 0.12 + 0.8, 8, FH - 1.0, 'curtain', 0.1, 0.12);

  // solid sign wall on the right part of the front, and the windowless grey east end wall with panel grid
  front(26.5, GF + 0.12, 11, 3 * FH, 'charcoal', 0.3, 0.25);
  front(26.5, GF + 6.8, 6.5, 1.6, 'gold', 0.08, 0.6);                             // restaurant sign plaque (no wordmark)
  front(26.5, GF + 8.6, 1.6, 1.4, 'gold', 0.08, 0.6);
  front(26.5, GF + 1.2, 6.5, 1.0, 'gold', 0.08, 0.6);                             // gym sign plaque
  box(33.1, 0, 0.12, 0.25, D, GF + 3 * FH + 0.6, 'panel');
  for (let r = 1; r < 6; r++) box(33.25, 0, r * 2.8, 0.06, D, 0.08, 'band');
  for (let c = 1; c < 7; c++) box(33.25, -D / 2 + c * (D / 7), 0.12, 0.06, 0.08, GF + 3 * FH + 0.4, 'band');

  // ---- Signature yellow frame -------------------------------------------------------------------------------------
  const top = GF + 0.12 + 3 * FH + 0.6;                                           // ≈ 15.4 m
  const yo = 0.7;                                                                 // stands proud of the facade
  box(19.5, F - yo / 2 - 0.2, top - 1.3, 27, yo, 1.5, 'yellow');                  // top band (x 6 → 33)
  box(32.3, F - yo / 2 - 0.2, GF + 0.12, 1.5, yo, top - GF - 0.12 + 0.2, 'yellow'); // right edge
  // yellow panel (≈ 10 m wide, from the shop fascia up to mid second floor) with a black LED screen
  box(-1, F - yo / 2 - 0.2, GF + 0.12, 10, yo, 5.8, 'yellow');
  box(-1.5, F - yo - 0.25, GF + 1.8, 5.6, 0.15, 2.6, 'black');
  // diagonal band from the panel's top-right corner up to the top band's west end
  {
    const x1 = 3.1, y1 = GF + 0.12 + 5.8 - 0.7, x2 = 6.4, y2 = top - 0.55;
    const len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 1.2, 1.6, yo), mat('yellow'));
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, -(F - yo / 2 - 0.2)); m.rotation.z = ang; g.add(m);
  }

  // ---- Rooftop bar (glass pavilion) on the middle of the right block -----------------------------------------------
  const yr = top;
  box(-0.5, 0, yr, 11, D - 4, 3.4, 'skyglass');
  for (let k = 0; k <= 6; k++) box(-6 + k * 1.83, F + 2 - 0.1, yr, 0.12, 0.2, 3.4, 'band');
  box(-0.5, 0, yr + 3.4, 11.6, D - 3.4, 0.35, 'band');
  box(-0.5, F + 0.9, yr, 11, 0.08, 1.1, 'rail');                                  // glass balustrade at the edge

  // ---- Left-wing roof terrace with glass railing, billboard and planters -----------------------------------------
  const yl = GF + 0.12 + 2 * FH + 0.6;
  box(-19, F + 0.3, yl, 28, 0.08, 1.1, 'rail'); box(-32.8, 0, yl, 0.08, D - 0.6, 1.1, 'rail');
  for (let i = 0; i < 5; i++) { box(-28 + i * 5, F + 1.5, yl, 1.2, 1.2, 0.8, 'charcoal'); const s = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), mat('plant')); s.position.set(-28 + i * 5, yl + 1.4, -(F + 1.5)); g.add(s); }
  cyl(-30, F + 4, yl, 0.15, 0.15, 3.2, 'band', 6); cyl(-25, F + 4, yl, 0.15, 0.15, 3.2, 'band', 6);
  box(-27.5, F + 4, yl + 3.2, 6, 0.3, 3.0, 'band'); box(-27.5, F + 3.8, yl + 3.4, 5.6, 0.1, 2.6, 'billboard');   // billboard
  for (let k = 0; k < 4; k++) { cyl(-20 + k * 4, 2, yl, 0.6, 0.6, 0.75, 'white', 10); }

  // ---- Street: parked cars, palms -----------------------------------------------------------------------------------
  for (let i = 0; i < 7; i++) { const c = i % 2 ? 'car2' : 'car1', x = -34 + i * 5.2, z = F - 6; box(x, z, 0.12, 4.4, 1.9, 0.8, c); box(x + 0.2, z, 0.92, 2.4, 1.7, 0.6, c); }
  box(26, F - 5, 0.12, 4.6, 2.0, 0.9, 'car1'); box(26.2, F - 5, 1.02, 2.8, 1.8, 0.7, 'car1');
  const palm = (x, z, h) => {
    cyl(x, z, 0.12, 0.22, 0.16, h, 'trunk', 6);
    for (let k = 0; k < 6; k++) {
      const frond = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.7), mat('leaf'));
      frond.geometry.translate(1.5, 0, 0);
      const pivot = new THREE.Group(); pivot.position.set(x, 0.12 + h, -z); pivot.rotation.y = (k * Math.PI) / 3;
      frond.rotation.z = -0.35; pivot.add(frond); g.add(pivot);
    }
  };
  palm(-38, F - 2, 9); palm(38, F - 2, 9);

  return g;
}
// ---------- Chapter One: the owner's own three.js model, kept as supplied ----------
// Modelled from photos: large black-clad beachfront complex. Street side: forecourt car park with bollards,
// ribbon-glazed upper floor over a gold-studded wall, solid black block with a grey-framed sign panel,
// double-height glass entrance with chandeliers, panelled black facade with glass band and grey canopy,
// silver eagle sculpture. Thick light-grey roof coping; set-back upper level on the beach side with water tanks
// and rooftop terrace. Beach side: raised grey deck, glass balustrade, large pool, loungers, round daybeds on the
// sand, palms, cabana and bar kiosk. Telecom lattice mast beside the building. Logos left off (plain panels).
// Sizes estimated from photos (≈56 m frontage, ≈11 m main roof, ≈15 m upper level).
// Units: metres, true size. Origin = ground centre of the building. Axes: +X along the road, +Y up,
// road side towards +Z (three.js), beach side towards -Z. On the map the group is turned (ROT.chapter) so the
// road side faces Lumley Beach Road and the beach side the sea.
// One change from the supplied code: its sea plane is left out, because the map already draws the real sea.
function buildChapterOne(THREE) {
  const COLORS = {
    black: 0x1b1c1f, panel: 0x26282c, seam: 0x101113, coping: 0xc2c5c7, glass: 0x2d4a4c, glassR: 0x5f7f8f,
    gold: 0xc9a44a, chand: 0xf0c060, concrete: 0x8e9194, deck: 0xd6d8d9, pool: 0x1f6fd1, sand: 0xe6d3a8,
    sea: 0x6f97a8, white: 0xf4f4f2, wood: 0x6b4a2f, silver: 0xc8cbd0, mast: 0xc9cdd2, mastRed: 0xc23b2f,
    trunk: 0x88501e, leaf: 0x309322, asphalt: 0x46484c, tank: 0x15161a, car1: 0xe9e9e6, car2: 0x24314f,
  };
  const mats = {};
  const mat = (c) => (mats[c] ??= new THREE.MeshStandardMaterial({
    color: COLORS[c], roughness: ['glass', 'glassR', 'pool'].includes(c) ? 0.15 : 0.8, metalness: c === 'silver' ? 0.6 : 0,
    transparent: c === 'glassR', opacity: c === 'glassR' ? 0.55 : 1, emissive: c === 'chand' ? 0x7a5200 : 0x000000,
  }));
  const g = new THREE.Group(); g.name = 'chapter_one';

  // box(x, z, y0, sx, sz, sy, colour): x along road, z = metres from the building centre towards the ROAD (front)
  const box = (x, z, y0, sx, sz, sy, c) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(c)); m.position.set(x, y0 + sy / 2, z); g.add(m); return m;
  };
  const cyl = (x, z, y0, r1, r2, h, c, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, h, seg), mat(c)); m.position.set(x, y0 + h / 2, z); g.add(m); return m;
  };
  const ball = (x, z, y, r, c, sy = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat(c)); m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m;
  };

  const L = 56, D = 26, F = D / 2;          // building length, depth; F = street face (z = +13)
  const H = 10, CP = 1.3;                   // main roof height, coping height
  const fr = (x, y0, sx, sy, c, d = 0.25, out = 0) => box(x, F + d / 2 + out, y0, sx, d, sy, c);   // on the street face

  // ---- Site ------------------------------------------------------------------------------------------------------
  box(0, F + 9, 0, 64, 18, 0.12, 'concrete');                    // forecourt car park
  box(0, F + 22, 0, 70, 8, 0.1, 'asphalt');                       // Lumley Beach Road
  for (let i = 0; i < 24; i++) cyl(-30 + i * 2.6, F + 17.5, 0.12, 0.12, 0.12, 0.9, 'black', 6);   // bollards
  box(0, F + 17.5, 0.75, 62, 0.04, 0.04, 'black');               // chain
  // parked cars
  for (const [x, z, c] of [[-20, F + 6, 'car1'], [-14, F + 7, 'car1'], [6, F + 6, 'car2'], [14, F + 8, 'car1']]) { box(x, z, 0.12, 2.0, 4.4, 0.8, c); box(x, z - 0.2, 0.92, 1.8, 2.4, 0.6, c); }
  // silver eagle sculpture on a black plinth
  box(22, F + 5, 0.12, 2.6, 2.6, 1.6, 'black');
  ball(22, F + 5, 3.2, 1.3, 'silver', 1.25); ball(22, F + 5.9, 3.6, 0.7, 'silver', 0.8); box(22, F + 6.6, 3.3, 0.3, 0.9, 0.35, 'gold');

  // ---- Main block ------------------------------------------------------------------------------------------------
  box(0, 0, 0.12, L, D, H, 'black');
  box(0, 0, H + 0.12, L + 0.8, D + 0.8, CP, 'coping');                                        // thick light-grey coping
  box(0, 0, H + 0.12 + CP, L - 1, D - 1, 0.1, 'deck');                                         // roof membrane

  // left section (x -28 … -8): ribbon glazing upstairs, grey frame/canopy, gold-studded wall below
  fr(-18, 6.2, 19, 3.2, 'glass', 0.15);
  for (let k = 0; k < 10; k++) fr(-27 + k * 2, 6.2, 0.15, 3.2, 'seam', 0.15, 0.05);
  fr(-18, 5.4, 20, 0.6, 'coping', 0.8, 0.0);                                                 // grey band / canopy
  fr(-27.6, 0.12, 0.6, 9.9, 'coping', 0.8, 0.0);                                             // grey frame, left end
  fr(-18, 0.12, 19.5, 4.6, 'seam', 0.2);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 24; k++) box(-27.2 + k * 0.8, F + 0.3, 0.6 + r * 1.0, 0.32, 0.12, 0.42, 'gold');   // gold studs
  fr(-18, 2.0, 2.0, 1.6, 'gold', 0.1, 0.2);                                                  // crest plaque (no logo)

  // middle section (x -8 … 2): solid black with grey-framed sign panel
  fr(-3, 5.0, 6.2, 3.6, 'coping', 0.3); fr(-3, 5.4, 5.2, 2.8, 'panel', 0.32);
  fr(-3, 0.12, 10, 4.5, 'black', 0.2);

  // entrance (x 2 … 10): double-height glass curtain wall with chandeliers, gold-dot screen
  fr(6, 0.12, 7.4, 9.4, 'glass', 0.15);
  for (let k = 0; k <= 6; k++) fr(2.3 + k * 1.23, 0.12, 0.12, 9.4, 'seam', 0.15, 0.05);
  for (let r = 1; r < 4; r++) fr(6, r * 2.4, 7.4, 0.1, 'seam', 0.15, 0.05);
  for (const [x, y] of [[4, 7.2], [6.5, 6.4], [8.5, 7.6], [5, 4.8], [8, 4.6]]) ball(x, F - 1.2, y, 0.55, 'chand');
  fr(10.5, 0.12, 1.6, 7.5, 'seam', 0.2); for (let r = 0; r < 8; r++) for (let k = 0; k < 2; k++) box(10.2 + k * 0.6, F + 0.25, 0.7 + r * 0.85, 0.3, 0.1, 0.3, 'chand');

  // right section (x 11 … 28): panelled black facade, thin glass band, grey canopy, full-height shop glazing
  fr(19.5, 5.4, 17, 4.7, 'panel', 0.2);
  for (let k = 0; k <= 12; k++) fr(11.2 + k * 1.4, 5.4, 0.06, 4.7, 'seam', 0.2, 0.05);
  for (let r = 1; r < 4; r++) fr(19.5, 5.4 + r * 1.2, 17, 0.06, 'seam', 0.2, 0.05);
  fr(19.5, 4.6, 17, 0.8, 'glassR', 0.15, 0.05);
  fr(19.5, 3.9, 17.4, 0.45, 'coping', 1.6, 0.0);
  fr(19.5, 0.12, 17, 3.8, 'glass', 0.15);
  for (let k = 0; k <= 8; k++) fr(11.2 + k * 2.1, 0.12, 0.1, 3.8, 'seam', 0.15, 0.05);

  // ---- Set-back upper level on the beach side, water tanks, rooftop terrace -------------------------------------
  const yU = H + 0.12 + CP;
  box(8, -5, yU, 32, 14, 3.4, 'black');
  box(8, -5, yU + 3.4, 32.6, 14.6, 0.9, 'coping');
  box(8, -12.1, yU + 0.6, 28, 0.15, 2.4, 'glass');                                            // beach-side windows
  for (let k = 0; k <= 10; k++) box(-6 + k * 2.8, -12.15, yU + 0.6, 0.12, 0.2, 2.4, 'seam');
  for (let k = 0; k < 4; k++) cyl(-2 + k * 2.4, 4.5, yU, 0.9, 0.9, 1.6, 'tank', 12);          // water tanks
  for (let k = 0; k < 4; k++) { cyl(-20 + k * 5, -8, yU, 0.05, 0.05, 2.3, 'wood', 5); const c = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.6, 8), mat('white')); c.position.set(-20 + k * 5, yU + 2.3, -8); g.add(c); }
  box(-14, -12.6, yU, 26, 0.1, 1.1, 'glassR');                                                // terrace balustrade

  // ---- Beach side: raised deck, pool, loungers, daybeds, cabana, bar kiosk ---------------------------------------
  const B = -D / 2;                                                                            // beach-side face
  box(0, B - 11, 0.12, 60, 22, 1.1, 'deck');
  box(2, B - 10, 1.22, 26, 9, 0.05, 'pool'); box(2, B - 10, 1.1, 27, 10, 0.12, 'coping');
  box(0, B - 22, 1.22, 60, 0.1, 1.1, 'glassR');                                               // glass balustrade to the sand
  for (let k = 0; k < 7; k++) box(-12 + k * 4, B - 4.5, 1.22, 0.8, 2.0, 0.35, 'white');       // loungers by the pool
  for (let k = 0; k < 5; k++) box(17, B - 6 - k * 2.4, 1.22, 2.0, 0.8, 0.35, 'white');
  box(-23, B - 9, 1.22, 7, 6, 0.3, 'wood'); for (const [dx, dz] of [[-3, -2.6], [3, -2.6], [-3, 2.6], [3, 2.6]]) box(-23 + dx, B - 9 + dz, 1.22, 0.25, 0.25, 2.8, 'wood');
  box(-23, B - 9, 4.0, 7.6, 6.6, 0.3, 'wood');                                                 // cabana pergola
  box(24, B - 8, 1.22, 5, 8, 3.0, 'concrete'); box(24, B - 8, 4.22, 5.6, 8.6, 0.3, 'black');  // bar kiosk
  // sand, round daybeds, palms, sea
  box(0, B - 34, 0, 70, 24, 0.1, 'sand');
  // box(0, B - 52, -0.25, 76, 14, 0.15, 'sea');                                               // (left out on the map)
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) {
    const x = -22 + k * 8.5 + (r % 2) * 4, z = B - 26 - r * 6;
    cyl(x, z, 0.1, 1.5, 1.5, 0.35, 'concrete', 16); cyl(x, z, 0.45, 1.35, 1.35, 0.15, 'white', 16);
  }
  const palm = (x, z, h, y0 = 0.1) => {
    cyl(x, z, y0, 0.22, 0.16, h, 'trunk', 6);
    for (let k = 0; k < 6; k++) {
      const frond = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.7), mat('leaf')); frond.geometry.translate(1.5, 0, 0);
      const pivot = new THREE.Group(); pivot.position.set(x, y0 + h, z); pivot.rotation.y = (k * Math.PI) / 3; frond.rotation.z = -0.35; pivot.add(frond); g.add(pivot);
    }
  };
  for (const [x, z, h] of [[-12, B - 16, 9], [6, B - 15, 10], [14, B - 30, 8], [-28, B - 28, 10]]) palm(x, z, h, x === -12 || x === 6 ? 1.22 : 0.1);
  for (let k = 0; k < 6; k++) palm(30, B - 18 - k * 4, 9 + (k % 2));                         // row of palms along the side
  palm(26, F + 4, 8);

  // ---- Telecom lattice mast beside the building --------------------------------------------------------------------
  const mx = -34, mz = -6, mh = 42;
  const beam = (p, q, t, c) => {                                        // thin bar between two points
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), mat(c));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m);
  };
  const half = (y) => 2.4 * (1 - y / mh) + 0.45;
  const corners = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [mx + sx * half(y), y, mz + sz * half(y)]);
  const seg = 10;
  for (let i = 0; i < seg; i++) {
    const y0 = i * mh / seg, y1 = (i + 1) * mh / seg, c0 = corners(y0), c1 = corners(y1);
    const col = i >= seg - 3 && i % 2 === 1 ? 'mastRed' : 'mast';
    for (let k = 0; k < 4; k++) {
      beam(c0[k], c1[k], 0.22, col);                                    // legs
      beam(c1[k], c1[(k + 1) % 4], 0.12, col);                          // ring
      beam(c0[k], c1[(k + 1) % 4], 0.08, col);                          // diagonal braces
      beam(c0[(k + 1) % 4], c1[k], 0.08, col);
    }
  }
  for (const y of [30, 36, 40]) box(mx + 0.9, mz, y, 0.4, 0.8, 1.6, 'white');

  return g;
}
// Turn a three.js group into Builder parts (one merged mesh, like every other model). Parts smaller than
// `small` metres are details, left out of the simplified far-away version. The map uses one plain material
// per model, so the glass railings show as solid light blue rather than see-through.
Builder.prototype.group = function (g, small) {
  g.updateMatrixWorld(true); const bx = new THREE.Box3(), b = this.bb;
  g.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; geo.computeBoundingBox();
    bx.copy(geo.boundingBox).applyMatrix4(o.matrixWorld); const sz = bx.getSize(new THREE.Vector3());
    const det = Math.max(sz.x, sz.y, sz.z) < small;
    this.parts.push({ g: geo, m: o.matrixWorld.clone(), col: o.material.color.getHex(), det });
    if (!det) { b[0] = Math.min(b[0], bx.min.x); b[1] = Math.max(b[1], bx.max.x); b[2] = Math.min(b[2], bx.min.z); b[3] = Math.max(b[3], bx.max.z); }
    b[4] = Math.max(b[4], bx.max.y);
  });
  return this;
};
MODELS.lor = function (b) { b.group(buildLor(THREE), 6); };
// owner-supplied models (tools/waka_models.py), baked into models3d.js by tools/bake_models.py: true size, in metres,
// already turned to their OSM outlines and placed on the map, so they are drawn with no extra rotation
Builder.prototype.baked = function (id) {
  const W = window.WAKA_MODELS, m = W && W.m[id]; if (!m) return false;
  for (const p of m.parts) {
    const bin = atob(p.v), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const q = new Int16Array(u.buffer), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] * W.q;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.computeVertexNormals(); g.computeBoundingBox();
    this.parts.push({ g, m: new THREE.Matrix4(), col: parseInt(p.c, 16), det: !!p.d });
    const bx = g.boundingBox, b = this.bb;
    if (!p.d) { b[0] = Math.min(b[0], bx.min.x); b[1] = Math.max(b[1], bx.max.x); b[2] = Math.min(b[2], bx.min.z); b[3] = Math.max(b[3], bx.max.z); }
    b[4] = Math.max(b[4], bx.max.y);
  }
  this.cover = m.cover; return true;
};
const BAKED = ['state', 'cathedral', 'stadium', 'radisson', 'lead'].filter(id => window.WAKA_MODELS && window.WAKA_MODELS.m[id]);
for (const id of BAKED) { const old = MODELS[id]; MODELS[id] = function (b, L) { if (!b.baked(id)) old(b, L); }; }
const REAL = { stadium: true, lor: true, chapter: true };
for (const id of BAKED) REAL[id] = true;
const SIZE = { lor: 4, chapter: 4 };   // owner's request: these true-size models drawn 4x larger so they stand out
// owner-supplied models: true-size models enlarged to about the footprint of the icon-scale models they replaced (stadium stays true size)
Object.assign(SIZE, { state: 3.5, cathedral: 5, radisson: 2.5, lead: 3 });
// models turned to face a real feature, for places with no OSM outline to take a rotation from
const ROT = { lor: 1.533, chapter: 1.833 };
for (const id of BAKED) ROT[id] = 0;   // chapter: road side towards Lumley Beach Road (fitted from the road line in the map's road data)
// LOR: sea side towards the shoreline (fitted from the coast in the elevation data, which runs about 2° east of north here)
const GROUND = {};               // models whose parts follow the terrain themselves (none at present)
const inPoly = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// ---------- placement ----------
function obbHit(a, b) {   // separating-axis test on two oriented rectangles
  for (const r of [a, b]) for (const ax of [[Math.cos(r.rot), -Math.sin(r.rot)], [Math.sin(r.rot), Math.cos(r.rot)]]) {
    const pr = q => { let lo = 1e9, hi = -1e9; for (const p of q.pts) { const d = p[0] * ax[0] + p[1] * ax[1]; lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; };
    const [a0, a1] = pr(a), [b0, b1] = pr(b); if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}

function build(o) {
  const { scene, places, data, yAt, U, EX, icon, gcol } = o;
  templates();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), padMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const out = { items: [], meshes: [], overlaps: [], LANDMARK_SCALE, icon };
  // pass 1: build every model in its own units and measure it
  const pre = [];
  for (const p of places) {
    const L = data[p.id] || { confirmed: false }, make = MODELS[p.id]; if (!make || SHARED[p.id]) continue;
    if (L.confirmed) { p.x = L.x; p.z = L.z; p.lat = L.lat; p.lon = L.lon; }
    const rot = ROT[p.id] !== undefined ? ROT[p.id] : L.confirmed && L.rot !== undefined && !L.noRot ? L.rot : 0;
    if (GROUND[p.id]) L.gy = (dx, dz) => yAt(p.x + dx, p.z + dz) / (EX * U);   // terrain height in metres
    const b = new Builder(); make(b, L);
    const real = REAL[p.id], sH0 = real ? (SIZE[p.id] || 1) : LANDMARK_SCALE * icon.l, sV0 = real ? (SIZE[p.id] || 1) : LANDMARK_SCALE * icon.h;  // metres per unit
    const gFull = b.merge(false), gLod = b.merge(true); gFull.computeBoundingBox(); const bx = gFull.boundingBox;
    pre.push({ p, L, rot, sH0, sV0, f: 1, gFull, gLod, bb: [bx.min.x, bx.max.x, bx.min.z, bx.max.z, bx.max.y], cover: b.cover, prot: !!(SIZE[p.id] || real) });
  }
  // pass 2: no two models may overlap. Shrink overlapping ones round their own centre until they are clear:
  // generic models first; owner-sized and true-size models only when two of them meet.
  const ptsOf = q => { const [x0, x1, z0, z1] = q.bb, k = q.sH0 * q.f, cs = Math.cos(q.rot), sn = Math.sin(q.rot);
    return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([lx, lz]) => [q.p.x + (cs * lx + sn * lz) * k, q.p.z + (-sn * lx + cs * lz) * k]); };
  pre.forEach(q => { q.pts = ptsOf(q); });
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;
    for (let i = 0; i < pre.length; i++) for (let j = i + 1; j < pre.length; j++) if (obbHit(pre[i], pre[j])) {
      let who = [pre[i], pre[j]].filter(q => !q.prot && q.f > MIN_FREE); if (!who.length) who = [pre[i], pre[j]].filter(q => q.f > MIN_KEPT);
      for (const q of who) { q.f *= .93; q.pts = ptsOf(q); moved = true; }
    }
    if (!moved) break;
  }
  // then grow each one back as far as it goes without touching a neighbour
  for (let pass = 0; pass < 40; pass++) {
    let grew = false;
    for (const q of pre) if (q.f < 1) {
      const f0 = q.f; q.f = Math.min(1, q.f / .96); q.pts = ptsOf(q);
      if (pre.some(o2 => o2 !== q && obbHit(q, o2))) { q.f = f0; q.pts = ptsOf(q); } else grew = true;
    }
    if (!grew) break;
  }
  out.shrunk = pre.filter(q => q.f < 1).map(q => [q.p.id, +q.f.toFixed(2)]);
  // pass 3: place them, each on a rounded pad in the colour of the ground beneath it that slopes down to the terrain
  for (const q of pre) {
    const { p, L, rot, gFull, gLod, f } = q, sH = q.sH0 * f, sV = q.sV0 * f, [x0, x1, z0, z1, top] = q.bb, pts = q.pts;
    const cs = Math.cos(rot), sn = Math.sin(rot), toW = (lx, lz) => [p.x + cs * lx + sn * lz, p.z - sn * lx + cs * lz];   // model-relative metres -> world metres
    const ring = (hx, hz, ox, oz) => { const r = []; for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
      r.push(toW(ox + Math.sign(c) * Math.sqrt(Math.abs(c)) * hx, oz + Math.sign(s2) * Math.sqrt(Math.abs(s2)) * hz)); } return r; };   // superellipse: a rectangle with round corners
    const ocx = (x0 + x1) / 2 * sH, ocz = (z0 + z1) / 2 * sH, hx = (x1 - x0) / 2 * sH + 2, hz = (z1 - z0) / 2 * sH + 2;
    const inner = ring(hx, hz, ocx, ocz);
    const ys = inner.concat(pts, [[p.x, p.z]]).map(w => yAt(w[0], w[1])), base = GROUND[p.id] ? 0 : Math.max(...ys), dropM = (base - Math.min(...ys)) / (EX * U);
    const kv = sV * EX * U;
    let pad = null;
    if (!GROUND[p.id]) {
      const w = Math.min(30, Math.max(2, dropM * 2)), outer = ring(hx + w, hz + w, ocx, ocz), cw = toW(ocx, ocz);
      const col = new THREE.Color(gcol ? gcol(cw[0], cw[1]) : C.stone), dark = col.clone().multiplyScalar(.9), v = [], cv = [];
      const P = (w2, y, c) => { v.push(w2[0] * U, y, w2[1] * U); cv.push(c.r, c.g, c.b); };
      for (let k = 0; k < 48; k++) {
        const a = inner[k], b2 = inner[(k + 1) % 48], A = outer[k], B = outer[(k + 1) % 48];
        P(cw, base, col); P(b2, base, col); P(a, base, col);
        const ya = yAt(A[0], A[1]) - .3 * EX * U, yb = yAt(B[0], B[1]) - .3 * EX * U;
        P(a, base, col); P(b2, base, col); P(A, ya, dark); P(b2, base, col); P(B, yb, dark); P(A, ya, dark);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cv, 3)); g.computeVertexNormals();
      pad = new THREE.Mesh(g, padMat); scene.add(pad);
    }
    const grp = new THREE.Group(); grp.position.set(p.x * U, base, p.z * U); grp.rotation.y = rot; grp.scale.set(sH * U, kv, sH * U);
    const m = mat.clone(), full = new THREE.Mesh(gFull, m), lod = new THREE.Mesh(gLod, m);
    full.userData.id = lod.userData.id = p.id; grp.add(full, lod); lod.visible = false; scene.add(grp);
    p.top = base + top * kv; p.model = grp;
    // halo for venues with events: a glowing ring on the ground plus a soft disc, both additive
    const R = Math.max((x1 - x0), (z1 - z0)) * sH / 2 * U * 1.25;
    const halo = new THREE.Group(); halo.position.set(p.x * U, base + .05, p.z * U); halo.visible = false;
    const hm = new THREE.MeshBasicMaterial({ color: 0xff7a45, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const dm = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const hring = new THREE.Mesh(new THREE.RingGeometry(R * .9, R, 48), hm), disc = new THREE.Mesh(new THREE.CircleGeometry(R * .9, 48), dm), pulse = new THREE.Mesh(new THREE.RingGeometry(R * .94, R, 48), hm.clone());
    for (const r of [hring, disc, pulse]) { r.rotation.x = -Math.PI / 2; r.renderOrder = 2; halo.add(r); }
    scene.add(halo);
    const item = { p, grp, full, lod, pad, mat: m, halo, ring: hring, pulse, base, R, pts, rot, cx: p.x, cz: p.z, ext: [(x1 - x0) * sH / 2, (z1 - z0) * sH / 2], confirmed: !!L.confirmed, src: L.src, cand: L.candidate, cover: q.cover, reach: Math.max(300, ...pts.map(w => Math.hypot(w[0] - p.x, w[1] - p.z))) };
    out.items.push(item); out.meshes.push(full, lod);
  }
  // overlapping models: keep both, lift the label of the later one
  const its = out.items;
  for (let i = 0; i < its.length; i++) for (let j = i + 1; j < its.length; j++) if (obbHit(its[i], its[j])) {
    const lo = its[j].p.ev && !its[i].p.ev ? its[i] : its[j];
    lo.p.lift = (lo.p.lift || 0) + 1; out.overlaps.push([its[i].p.id, its[j].p.id, lo.p.id]);
  }
  // generic OSM buildings and trees to hide: anything whose centre falls inside a model's footprint (+3 m)
  out.covers = (x, z) => {
    for (const it of its) {
      const dx = x - it.cx, dz = z - it.cz; if (Math.abs(dx) > it.reach || Math.abs(dz) > it.reach) continue;
      if (it.cover) { const k = it.grp.scale.x / U; if (it.cover.some(r => inPoly(dx / k, dz / k, r))) return true; continue; }   // cover outlines are in model metres
      const lx = Math.cos(it.rot) * dx - Math.sin(it.rot) * dz, lz = Math.sin(it.rot) * dx + Math.cos(it.rot) * dz;
      const b0 = it.grp, sH = b0.scale.x / U;
      const bb = it.bbLocal || (it.bbLocal = (() => { const g = it.full.geometry; g.computeBoundingBox(); return g.boundingBox; })());
      if (lx >= bb.min.x * sH - 3 && lx <= bb.max.x * sH + 3 && lz >= bb.min.z * sH - 3 && lz <= bb.max.z * sH + 3) return true;
    }
    return false;
  };
  // hot(p): the place has events in the current view. Those models glow, float and get a pulsing halo.
  out.update = (show, zoom, hot, now = 0, still = false) => {
    const far = zoom < LOD_ZOOM, t = now / 1000;
    for (const it of its) {
      const vis = show(it.p), h = vis && !!(hot && hot(it.p));
      it.grp.visible = vis; if (it.pad) it.pad.visible = vis; it.full.visible = !far; it.lod.visible = far; it.halo.visible = vis;
      if (!h) { const w = still ? .5 : (Math.sin(t * 1.6 + it.base) + 1) / 2; it.mat.emissive.setRGB(.4 * (.5 + .5 * w), .16 * (.5 + .5 * w), .04); it.ring.material.opacity = .4 + .25 * w; it.pulse.material.opacity = 0; }
      if (h) {
        const w = still ? .5 : (Math.sin(t * 2.4 + it.base) + 1) / 2;
        it.mat.emissive.setRGB(.55 * (.45 + .55 * w), .22 * (.45 + .55 * w), .05);
        it.grp.position.y = it.base + (still ? .3 : .3 + w * .6) * Math.max(1, it.R / 12);
        const k = still ? 0 : (t * .7 + it.base) % 1; it.pulse.scale.setScalar(1 + k * .8); it.pulse.material.opacity = still ? 0 : .7 * (1 - k);
        it.ring.material.opacity = .55 + .35 * w;
      } else if (it.hot) { it.grp.position.y = it.base; it.pulse.scale.setScalar(1); }
      it.hot = h;
    }
  };
  const ray = new THREE.Raycaster();
  out.pick = (ndc, cam) => { ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(out.meshes.filter(m => m.visible && m.parent.visible), false); return h.length ? h[0].object.userData.id : null; };
  return out;
}

window.Landmarks = { build, LANDMARK_SCALE, LOD_ZOOM, MODELS };
})();
