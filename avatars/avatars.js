/* WakaWaka SL persona avatars: stylised 3D characters built from three.js primitives (r128).
   Avatars.build(persona) returns a THREE.Group; Avatars.PERSONAS lists the 14 personas. */
(function () {
const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);

/* ---------- materials ---------- */
const mcache = {};
function mat(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!mcache[k]) { const m = new T.MeshStandardMaterial(Object.assign({ roughness: .62, metalness: 0 }, o)); m.color.set(c).convertSRGBToLinear(); if (o.emissive !== undefined) m.emissive.set(o.emissive).convertSRGBToLinear(); mcache[k] = m; }
  return mcache[k];
}
const GOLD = () => mat(0xf2b632, { roughness: .25, metalness: .9 });
const SILVER = () => mat(0xd6dbe0, { roughness: .25, metalness: .9 });
function tex(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
const PATTERNS = {
  wax: (a, b, c) => tex((g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 64 + 32 + (y % 2) * 32, cy = y * 64 + 32;
      g.fillStyle = b; g.beginPath(); g.arc(cx % w, cy, 22, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(cx % w, cy, 10, 0, 7); g.fill(); } }),
  zig: (a, b) => tex((g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 12;
    for (let y = 20; y < h; y += 52) { g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + (x / 32 % 2 ? 18 : -18)); g.stroke(); } }),
  tropic: (a, b, c) => tex((g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { const x = (i * 97) % w, y = (i * 61) % h; g.fillStyle = i % 2 ? b : c;
      g.beginPath(); g.ellipse(x, y, 30, 12, i, 0, 7); g.fill(); } }),
  check: (a, b) => tex((g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
    for (let i = 0; i < w; i += 64) { g.globalAlpha = .45; g.fillRect(i, 0, 28, h); g.fillRect(0, i, w, 28); } g.globalAlpha = 1; }),
  circuit: (a, b, c) => tex((g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.lineWidth = 5;
    for (let i = 0; i < 18; i++) { g.strokeStyle = i % 2 ? b : c; let x = (i * 53) % w, y = (i * 37) % h; g.beginPath(); g.moveTo(x, y);
      x += 40; g.lineTo(x, y); y += 30; g.lineTo(x, y); g.stroke(); g.strokeRect(x - 6, y - 6, 12, 12); } }),
};
function pmat(p, rep = 1) { const t = p; t.repeat.set(rep, rep); return new T.MeshStandardMaterial({ map: t, roughness: .7 }); }

/* ---------- geometry helpers ---------- */
function capsuleGeo(r, len, seg = 12) {
  const pts = [], h = len / 2;
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + i / seg * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r, Math.sin(a) * r - h)); }
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r, Math.sin(a) * r + h)); }
  pts[0].x = 0.0001; pts[pts.length - 1].x = 0.0001;
  return new T.LatheGeometry(pts, 20);
}
function rboxGeo(w, h, d, r) {
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
  const s = new T.Shape(), x = -w / 2 + r, y = -h / 2 + r, iw = w - 2 * r, ih = h - 2 * r;
  s.moveTo(x, y); s.lineTo(x + iw, y); s.lineTo(x + iw, y + ih); s.lineTo(x, y + ih); s.lineTo(x, y);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 5, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals(); return g;
}
function add(parent, geo, m, p, rot, sc) {
  const o = new T.Mesh(geo, m); if (p) o.position.copy(p); if (rot) o.rotation.set(rot[0], rot[1], rot[2]); if (sc) o.scale.set(sc[0], sc[1], sc[2]);
  o.castShadow = true; parent.add(o); return o;
}
const sphere = (g, r, m, p, sc) => add(g, new T.SphereGeometry(r, 28, 20), m, p, null, sc);
const box = (g, w, h, d, m, p, rot, r = .04) => add(g, rboxGeo(w, h, d, r), m, p, rot);
const cyl = (g, rt, rb, h, m, p, rot, seg = 24) => add(g, new T.CylinderGeometry(rt, rb, h, seg), m, p, rot);
const torus = (g, r, t, m, p, rot, arc = Math.PI * 2) => add(g, new T.TorusGeometry(r, t, 12, 40, arc), m, p, rot);
function limb(g, a, b, r, m) {
  const d = b.clone().sub(a), len = d.length(), o = add(g, capsuleGeo(r, Math.max(.001, len)), m, a.clone().add(b).multiplyScalar(.5));
  o.quaternion.setFromUnitVectors(UP, d.normalize()); return o;
}
function heart(g, c, p, s) {
  const sh = new T.Shape(); sh.moveTo(0, -.5); sh.bezierCurveTo(-.9, .1, -.4, .8, 0, .35); sh.bezierCurveTo(.4, .8, .9, .1, 0, -.5);
  const o = add(g, new T.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 3 }), mat(c, { emissive: c, emissiveIntensity: .25 }), p);
  o.scale.setScalar(s); return o;
}

/* ---------- arm poses: shoulder → elbow → hand, for +x (right) arm; left arm is mirrored unless given ---------- */
const POSE = {
  down: { e: [.53, 1.07, .02], h: [.57, .80, .08] },
  hold: { e: [.54, 1.07, -.02], h: [.42, 1.04, .36] },
  selfie: { e: [.66, 1.42, .16], h: [.46, 1.74, .46] },
  cross: { e: [.5, 1.1, .26], h: [-.16, 1.16, .44] },
  wave: { e: [.74, 1.56, .04], h: [.76, 1.94, .12] },
  hip: { e: [.74, 1.04, -.06], h: [.47, .86, .06] },
  carry: { e: [.56, 1.06, .04], h: [.64, .84, .14] },
  chest: { e: [.55, 1.04, .10], h: [.30, 1.18, .38] },
};

/* ---------- the builder ---------- */
function build(P) {
  const G = new T.Group(), skin = mat(P.skin, { roughness: .55 }), fem = P.fem;
  const topM = P.topPat ? pmat(P.topPat(), 1.5) : mat(P.top), botM = mat(P.bottom), hairM = mat(P.hair || 0x1a120d, { roughness: .8 });
  const big = P.belly, sw = fem ? .74 : .80;           // shoulder/torso width
  const shY = 1.36, shX = sw / 2 + .04;

  /* legs and shoes */
  const legR = P.baggy ? .16 : .135;
  for (const s of [-1, 1]) {
    const hip = V(s * .18, .78, 0), knee = V(s * .19, .44, .03), ank = V(s * .19, .14, .02);
    if (P.pants === 'shorts') { limb(G, hip, knee, legR + .01, botM); limb(G, knee, ank, .11, skin); }
    else if (P.pants === 'skirt') { limb(G, hip, ank, .11, skin); }
    else { limb(G, hip, ank, legR, botM); if (P.cargo) box(G, .08, .14, .14, botM, V(s * (.18 + legR), .52, .02), null, .03);
      if (P.stripe) box(G, .03, .62, .03, mat(0xffffff), V(s * (.18 + legR - .01), .46, 0), null, .01); }
    if (P.shoes === 'slides') { box(G, .22, .05, .36, mat(P.shoeCol || 0x222222), V(s * .19, .03, .06), null, .02); box(G, .2, .06, .14, mat(P.shoeCol || 0x222222), V(s * .19, .07, .08), null, .03); sphere(G, .07, skin, V(s * .19, .08, .16)); }
    else if (P.shoes === 'sandals') { box(G, .22, .04, .36, mat(0x7a5230), V(s * .19, .02, .06), null, .02); sphere(G, .08, skin, V(s * .19, .08, .1), [1, .7, 1.4]); box(G, .21, .03, .03, mat(0x7a5230), V(s * .19, .1, .12), null, .01); }
    else { const tall = P.shoes === 'chunky' ? .17 : P.shoes === 'boots' ? .2 : .12, c = mat(P.shoeCol || 0x222222, { roughness: .5 });
      box(G, .25, tall, .42, c, V(s * .19, tall / 2, .07), null, .06);
      if (P.shoes === 'chunky') box(G, .27, .06, .44, mat(P.soleCol || 0xffffff), V(s * .19, .03, .07), null, .03); }
  }
  /* skirt / dress */
  if (P.pants === 'skirt') cyl(G, .40, .52, .46, botM, V(0, .62, 0));
  /* torso */
  const tH = .72, tY = 1.10;
  if (P.crop) { box(G, sw, .40, .46, topM, V(0, 1.26, 0), null, .14); box(G, sw - .1, .32, .40, skin, V(0, .95, 0), null, .12); cyl(G, .36, .36, .1, botM, V(0, .80, 0)); }
  else box(G, sw, tH, .46, topM, V(0, tY, 0), null, .15);
  if (big) sphere(G, .40, topM, V(0, .98, .12), [1.05, .92, 1]);
  if (P.top2) {                                        // open jacket / blazer showing an inner layer
    box(G, .26, .66, .04, mat(P.top2), V(0, 1.10, .23), null, .02);
    if (P.piping) for (const s of [-1, 1]) box(G, .025, .68, .03, mat(P.piping, { emissive: P.piping, emissiveIntensity: .5 }), V(s * .14, 1.10, .245), null, .01);
    if (P.lapel) for (const s of [-1, 1]) box(G, .1, .3, .03, topM, V(s * .16, 1.30, .245), [0, 0, s * .35], .01);
  }
  if (P.long) cyl(G, .45, .56, .62, topM, V(0, .56, 0));            // kaftan / long robe
  if (P.hood) { torus(G, .25, .085, topM, V(0, 1.45, -.12), [Math.PI / 2.4, 0, 0]); for (const s of [-1, 1]) cyl(G, .012, .012, .24, mat(0xeeeeee), V(s * .07, 1.30, .245)); }
  if (P.collar) for (const s of [-1, 1]) box(G, .16, .06, .1, P.collarCol ? mat(P.collarCol) : topM, V(s * .1, 1.47, .16), [0, s * .3, s * -.5], .02);
  if (P.stripe) for (const s of [-1, 1]) box(G, .03, .7, .03, mat(0xffffff), V(s * (sw / 2 - .01), 1.1, .2), null, .01);
  if (P.buttons) for (let i = 0; i < 3; i++) sphere(G, .018, mat(0xf4f0e6), V(0, 1.28 - i * .16, .235));
  /* neck */
  cyl(G, .12, .13, .16, skin, V(0, 1.50, 0));
  /* arms */
  const sleeve = P.sleeves || 'long', wide = P.long ? .05 : 0;
  for (const s of [-1, 1]) {
    const pose = POSE[(s > 0 ? P.armR : P.armL) || 'down'], sh = V(s * shX, shY, 0);
    const e = V(pose.e[0] * s, pose.e[1], pose.e[2]), h = V(pose.h[0] * s, pose.h[1], pose.h[2]);
    if (s < 0 && P.armL === 'cross') h.x = -pose.h[0] * s * -1;     // crossed: hand ends on the opposite side
    sphere(G, .15 + wide, sleeve === 'none' ? skin : topM, sh);
    limb(G, sh, e, .105 + wide, sleeve === 'none' ? skin : topM);
    limb(G, e, h, .095 + (sleeve === 'long' ? wide : 0), sleeve === 'long' ? topM : skin);
    if (sleeve === 'roll') torus(G, .1, .03, topM, e.clone().lerp(h, .15), [Math.PI / 2, 0, 0]);
    const hand = sphere(G, .088, skin, h);
    G.userData['hand' + (s > 0 ? 'R' : 'L')] = h;
    if (P.bangles) for (let i = 0; i < 3; i++) torus(G, .1, .018, GOLD(), h.clone().lerp(e, .18 + i * .05), [Math.PI / 2, 0, 0]);
    if (P.watch && s > 0) torus(G, .1, .025, P.watch === 'gold' ? GOLD() : mat(0x222222), h.clone().lerp(e, .2), [Math.PI / 2, 0, 0]);
    if (P.rings) torus(G, .05, .014, GOLD(), h.clone().add(V(0, -.04, .05)), [0, 0, 0]);
  }
  /* head */
  const hy = 1.88, hr = .44, head = new T.Group(); head.position.set(0, hy, 0); G.add(head);
  if (P.tilt) head.rotation.z = P.tilt;
  sphere(head, hr, skin, V(0, 0, 0), [1, 1, .96]);
  for (const s of [-1, 1]) sphere(head, .08, skin, V(s * .43, -.02, -.02), [.5, 1, .8]);
  // eyes
  const eyeY = .02, eyeX = .155;
  for (const s of [-1, 1]) {
    sphere(head, .1, mat(0xffffff, { roughness: .2 }), V(s * eyeX, eyeY, .36), [1, 1.08, .55]);
    sphere(head, .062, mat(P.iris || 0x3b2312, { roughness: .2 }), V(s * eyeX, eyeY - .005, .405), [1, 1, .4]);
    sphere(head, .034, mat(0x0a0604, { roughness: .1 }), V(s * eyeX, eyeY - .005, .425), [1, 1, .3]);
    sphere(head, .014, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: .8 }), V(s * eyeX + .02, eyeY + .025, .44));
    if (P.sleepy) sphere(head, .104, skin, V(s * eyeX, eyeY + .035, .362), [1.02, .62, .58]);
    if (fem) box(head, .14, .02, .02, mat(0x0a0604), V(s * (eyeX + .02), eyeY + .085, .4), [0, 0, -s * .15], .008);
    const browAng = P.mood === 'tough' ? s * .32 : P.mood === 'smug' ? -s * .12 : -s * .08;
    box(head, .15, .035, .04, mat(P.brow || 0x1a100a), V(s * eyeX, eyeY + (P.mood === 'tough' ? .12 : .15), .39), [0, 0, browAng], .015);
  }
  sphere(head, .06, mat(P.skin, { roughness: .5 }), V(0, -.1, .43), [1.2, .9, 1]);       // nose
  const lipC = mat(P.lips || 0x5a2a20, { roughness: .3 });
  if (P.mood === 'tough') box(head, .14, .025, .03, lipC, V(0, -.22, .4), null, .01);
  else if (P.mood === 'grin') { sphere(head, .1, mat(0x3a0f0f), V(0, -.21, .37), [1.1, .55, .5]); box(head, .15, .03, .02, mat(0xffffff), V(0, -.185, .405), null, .01); }
  else torus(head, .08, .018, lipC, V(0, -.17, .405), [0, 0, Math.PI + (P.mood === 'smug' ? .35 : 0)], Math.PI * (P.mood === 'smug' ? .7 : 1));
  if (P.blush) for (const s of [-1, 1]) sphere(head, .06, mat(P.blush, { transparent: true, opacity: .45 }), V(s * .24, -.1, .34), [1, .6, .4]);
  /* facial hair */
  if (P.beard) { const bm = mat(P.beard, { roughness: .9 }); sphere(head, .42, bm, V(0, -.3, .02), [1.0, .5, 1]); sphere(head, .075, bm, V(0, -.13, .43), [1.7, .45, .6]);
    torus(head, .07, .025, mat(0xf2f2f2), V(0, -.21, .435), [0, 0, Math.PI], Math.PI); }
  if (P.goatee) sphere(head, .06, hairM, V(0, -.3, .36), [1, 1.2, .8]);
  if (P.grey) for (const s of [-1, 1]) box(head, .15, .035, .04, mat(0x8a8a8a), V(s * eyeX, eyeY + .15, .4), [0, 0, -s * .08], .015);
  /* hair */
  const cap = (cov = 1.25, back = -.35, m = hairM, r = hr * 1.04) => { const o = add(head, new T.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, cov), m, V(0, .02, -.02)); o.rotation.x = back; return o; };
  const crown = (n, f) => { for (let i = 0; i < n; i++) { const a = i * 2.39996, y = 1 - (i / (n - 1)) * .9, rr = Math.sqrt(1 - y * y); f(V(Math.cos(a) * rr, y, Math.sin(a) * rr), i); } };
  switch (P.hairStyle) {
    case 'fade': cap(1.05, -.3); break;
    case 'afro': cap(1.3, -.3); crown(70, (d) => { if (d.z > .55 && d.y < .5) return; sphere(head, .13, hairM, d.clone().multiplyScalar(.47).add(V(0, .08, -.04))); }); break;
    case 'twists': cap(1.2, -.3); crown(46, (d, i) => { if (d.z > .6 && d.y < .45) return; const p = d.clone().multiplyScalar(.46).add(V(0, .05, -.03));
      limb(head, p, p.clone().add(d.clone().multiplyScalar(.17)), .045, P.tipCols ? mat(P.tipCols[i % P.tipCols.length], { roughness: .8 }) : hairM); }); break;
    case 'dreads': cap(1.25, -.35); for (let i = 0; i < 26; i++) { const a = -2.6 + i / 25 * 5.2, p = V(Math.sin(a) * .42, .18, Math.cos(a) * .42 - .04);
      if (Math.abs(a) < .6) continue; limb(head, p, p.clone().add(V(Math.sin(a) * .08, -.36, -.04)), .045, hairM); } break;
    case 'braids': cap(1.3, -.25);
      for (let i = 0; i < 34; i++) { const a = -2.5 + i / 33 * 5.0; if (Math.abs(a) < .55) continue;
        const p = V(Math.sin(a) * .44, .12, Math.cos(a) * .44 - .05), end = p.clone().add(V(Math.sin(a) * .08, -.86, -.06));
        const m = P.tipCols && i % 3 === 0 ? mat(P.tipCols[0], { roughness: .8 }) : hairM; limb(head, p, end, .04, m);
        if (i % 4 === 1) cyl(head, .05, .05, .06, GOLD(), p.clone().lerp(end, .45), null, 12); } break;
    case 'ponytail': cap(1.3, -.15); sphere(head, .14, hairM, V(0, .3, -.38)); limb(head, V(0, .26, -.48), V(0, -.42, -.56), .1, hairM); torus(head, .1, .025, mat(P.accent || 0xff4fd8), V(0, .22, -.46), [1.2, 0, 0]); break;
    case 'short': cap(1.15, -.35); sphere(head, .2, hairM, V(.12, .34, .14), [1.4, .5, 1]); break;
  }
  /* headwear */
  const hw = P.hat;
  if (hw === 'bonnet') { sphere(head, .52, mat(P.hatCol, { roughness: .25, metalness: .1 }), V(0, .16, -.08), [1, .82, 1.02]); torus(head, .45, .04, mat(P.hatCol, { roughness: .25 }), V(0, .0, -.02), [Math.PI / 2 - .25, 0, 0]); }
  if (hw === 'wrap') { const wm = pmat(PATTERNS.wax('#e8641c', '#1aa39a', '#ffd23f'), 1.2); sphere(head, .5, wm, V(0, .2, -.06), [1.02, .85, 1]); sphere(head, .17, wm, V(.08, .52, .12), [1.3, .9, 1]); sphere(head, .14, wm, V(-.12, .5, .1)); }
  if (hw === 'bucket') { cyl(head, .38, .46, .26, mat(P.hatCol), V(0, .33, -.02)); cyl(head, .64, .64, .03, mat(P.hatCol), V(0, .21, -.02), [.12, 0, 0], 32); }
  if (hw === 'sunhat') { sphere(head, .4, mat(P.hatCol), V(0, .22, -.02), [1.1, .7, 1.1]); cyl(head, .8, .8, .025, mat(P.hatCol), V(0, .23, 0), [.15, 0, 0], 36); torus(head, .42, .03, mat(P.hatBand || 0x5b3a1a), V(0, .26, -.02), [Math.PI / 2 + .15, 0, 0]); }
  if (hw === 'bandana') { torus(head, .445, .05, mat(P.hatCol), V(0, .17, -.02), [Math.PI / 2 - .2, 0, 0]); sphere(head, .07, mat(P.hatCol), V(0, .2, -.46)); }
  if (hw === 'cap') { sphere(head, .465, mat(P.hatCol), V(0, .06, -.02)).geometry = new T.SphereGeometry(.465, 32, 16, 0, Math.PI * 2, 0, 1.45); box(head, .46, .03, .32, mat(P.hatCol), V(0, .12, .5), [-.1, 0, 0], .015); }
  /* eyewear */
  if (P.glasses) { const gm = mat(P.glasses.frame, { roughness: .3, emissive: P.glasses.glow || 0, emissiveIntensity: P.glasses.glow ? .7 : 0 });
    for (const s of [-1, 1]) { add(head, new T.TorusGeometry(.11, .022, 10, 32), gm, V(s * eyeX, eyeY, .47));
      if (P.glasses.lens) add(head, new T.CircleGeometry(.1, 28), mat(P.glasses.lens, { transparent: true, opacity: P.glasses.dark ? .92 : .25, roughness: .1 }), V(s * eyeX, eyeY, .475)); }
    box(head, .09, .02, .02, gm, V(0, eyeY + .01, .48), null, .008); }
  if (P.shadesUp) for (const s of [-1, 1]) add(head, new T.CircleGeometry(.1, 28), mat(0x111111, { roughness: .1 }), V(s * .14, .3, .37), [-.7, 0, 0]);
  /* neckwear */
  if (P.chain) torus(G, .25, .022, P.chain === 'silver' ? SILVER() : GOLD(), V(0, 1.40, .07), [Math.PI / 2 - .5, 0, 0]);
  if (P.headphones) { torus(G, .26, .04, mat(0x222222), V(0, 1.44, .02), [Math.PI / 2 - .35, 0, 0]); for (const s of [-1, 1]) cyl(G, .09, .09, .07, mat(P.hpCol || 0xff5a3c), V(s * .25, 1.46, .08), [0, 0, Math.PI / 2]); }
  if (P.earbuds) for (const s of [-1, 1]) sphere(head, .035, mat(0xffffff, { roughness: .2 }), V(s * .44, -.02, .03));
  if (P.lanyard) { for (const s of [-1, 1]) box(G, .025, .36, .02, mat(0x1e4fd8), V(s * .08, 1.32, .235), [0, 0, s * .3], .008); box(G, .12, .16, .02, mat(0xffffff), V(0, 1.06, .25), null, .015); box(G, .08, .03, .01, mat(0x1e4fd8), V(0, 1.11, .262), null, .005); }
  /* straps and bags */
  if (P.crossbody) { const st = box(G, .07, 1.0, .03, mat(0x2a2522), V(0, 1.08, .245), [0, 0, .78], .01); box(G, .3, .07, .03, mat(0x223a3a, { emissive: 0x22e0d6, emissiveIntensity: .6 }), V(.05, 1.03, .262), [0, 0, .78], .01);
    box(G, .2, .2, .1, mat(0x6b4226), V(.36, .78, .2), null, .04); }
  if (P.backpack) { box(G, .6, .66, .26, mat(P.backpack), V(0, 1.12, -.36), null, .1); for (const s of [-1, 1]) box(G, .06, .6, .03, mat(P.backpack), V(s * .22, 1.14, .235), null, .015); }
  if (P.laptopBag) { box(G, .5, .36, .1, mat(0x2b2b30), V(-.5, .86, .08), null, .04); box(G, .05, 1.0, .03, mat(0x2b2b30), V(-.05, 1.1, .245), [0, 0, -.72], .012); }
  if (P.tote) { box(G, .34, .38, .06, mat(P.tote), V(-.58, .82, .05), null, .03); torus(G, .12, .02, mat(P.tote), V(-.58, 1.04, .05), [0, 0, 0], Math.PI); if (P.pins) for (let i = 0; i < 3; i++) sphere(G, .035, mat([0xff4fd8, 0xffd23f, 0x3cf0ff][i]), V(-.66 + i * .08, .86, .09)); }
  if (P.camera) { box(G, .24, .16, .1, mat(0x222222), V(0, 1.0, .3), null, .03); cyl(G, .06, .06, .08, mat(0x111111, { roughness: .2 }), V(0, 1.0, .38), [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) box(G, .03, .45, .02, mat(0x222222), V(s * .2, 1.25, .24), [0, 0, -s * .4], .01); }
  if (P.flag) { cyl(G, .008, .008, .3, mat(0x8a6a3a), V(.3, .86, .24)); [0x1eb53a, 0xffffff, 0x0072c6].forEach((c, i) => box(G, .16, .04, .01, mat(c), V(.39, .98 - i * .04, .24), null, .004)); }
  if (P.blanket) { const bm = pmat(PATTERNS.check('#9a7bd8', '#ffffff'), 2); bm.side = T.DoubleSide;
    add(G, new T.CylinderGeometry(.5, .66, .95, 32, 1, true, Math.PI * .3, Math.PI * 1.4), bm, V(0, 1.02, -.02)); }
  /* held props */
  const hR = G.userData.handR, hL = G.userData.handL;
  const prop = { phone: (h, glow) => { const o = box(G, .11, .21, .02, mat(0x16161a), h.clone().add(V(0, .06, .07)), [-.2, 0, 0], .015); box(G, .09, .18, .005, mat(glow || 0x2d6cff, { emissive: glow || 0x2d6cff, emissiveIntensity: .8 }), h.clone().add(V(0, .06, .084)), [-.2, 0, 0], .002); return o; },
    coffee: (h) => { cyl(G, .06, .05, .16, mat(0xf3efe7), h.clone().add(V(0, .06, .05))); cyl(G, .065, .065, .025, mat(0x3b2a20), h.clone().add(V(0, .15, .05))); },
    flute: (h) => { add(G, new T.LatheGeometry([[0, 0], [.05, 0], [.008, .02], [.008, .14], [.045, .2], [.05, .32], [0, .3]].map(p => new T.Vector2(p[0], p[1])), 20), mat(0xfff3c4, { transparent: true, opacity: .65, roughness: .05 }), h.clone().add(V(0, -.02, .05))); },
    keys: (h) => { torus(G, .04, .01, SILVER(), h.clone().add(V(0, -.1, .06))); box(G, .05, .09, .025, mat(0x111111), h.clone().add(V(0, -.17, .06)), null, .012); },
    cash: (h) => { for (let i = 0; i < 6; i++) box(G, .18, .09, .005, mat(i % 2 ? 0x2e8b57 : 0x3aa66a), h.clone().add(V(0, .08, .08 + i * .004)), [0, 0, -.6 + i * .24], .004); },
    books: (h) => { [0xc0392b, 0x2e86de, 0xf1c40f].forEach((c, i) => box(G, .3, .07, .22, mat(c), h.clone().add(V(0, .02 + i * .07, .06)), [0, .2 * i, 0], .015)); },
    tablet: (h) => { box(G, .32, .23, .02, mat(0x16161a), h.clone().add(V(-.06, .1, .08)), [-.35, 0, 0], .02); box(G, .28, .19, .005, mat(0x1aa39a, { emissive: 0x1aa39a, emissiveIntensity: .7 }), h.clone().add(V(-.06, .1, .094)), [-.35, 0, 0], .003); },
    product: (h) => { box(G, .2, .2, .2, mat(0xff8a3d), h.clone().add(V(0, .08, .06)), [0, .4, 0], .02); box(G, .21, .04, .21, mat(0xffffff), h.clone().add(V(0, .12, .06)), [0, .4, 0], .005); },
    bowl: (h) => { add(G, new T.SphereGeometry(.17, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xff8a8a), h.clone().add(V(0, .12, .1))); for (let i = 0; i < 7; i++) sphere(G, .04, mat([0xffd23f, 0xff7a3d, 0xc28a4a][i % 3]), h.clone().add(V(Math.cos(i) * .09, .13, .1 + Math.sin(i) * .09))); },
    remote: (h) => box(G, .06, .2, .03, mat(0x1a1a1a), h.clone().add(V(0, .05, .06)), [-.3, 0, 0], .015),
    passport: (h) => box(G, .12, .16, .02, mat(0x1d3d8f), h.clone().add(V(0, .06, .07)), [-.2, 0, 0], .01),
    map: (h) => box(G, .34, .24, .01, mat(0xf1e6c8), h.clone().add(V(-.08, .1, .08)), [-.4, 0, .1], .004),
    bottle: (h) => { cyl(G, .055, .055, .26, mat(0x3cb6e8, { roughness: .2 }), h.clone().add(V(0, .06, .05))); cyl(G, .04, .04, .04, mat(0x222222), h.clone().add(V(0, .21, .05))); },
  };
  if (P.holdR) [].concat(P.holdR).forEach(k => prop[k](hR, P.phoneGlow));
  if (P.holdL) [].concat(P.holdL).forEach(k => prop[k](hL, P.phoneGlow));
  /* ground props */
  if (P.suitcase) { box(G, .46, .62, .26, mat(P.suitcase), V(.82, .4, -.05), null, .06); for (const s of [-1, 1]) cyl(G, .012, .012, .34, SILVER(), V(.82 + s * .12, .88, -.05)); box(G, .28, .03, .03, SILVER(), V(.82, 1.05, -.05), null, .012);
    box(G, .1, .14, .01, mat(0xffd23f), V(.68, .6, .09), [0, 0, .3], .01); for (const s of [-1, 1]) sphere(G, .04, mat(0x111111), V(.82 + s * .17, .06, -.05)); }
  if (P.ringlight) { cyl(G, .015, .015, 1.4, mat(0x222222), V(.9, .72, .2)); for (let i = 0; i < 3; i++) limb(G, V(.9, .12, .2), V(.9 + Math.cos(i * 2.1) * .2, 0, .2 + Math.sin(i * 2.1) * .2), .012, mat(0x222222));
    torus(G, .26, .035, mat(0xffffff, { emissive: 0xfff4e0, emissiveIntensity: 1 }), V(.9, 1.6, .2)); box(G, .1, .19, .02, mat(0x16161a), V(.9, 1.6, .2), null, .015); }
  if (P.hearts) [[.75, 2.3, .2, .16, 0xff4f7a], [-.8, 2.05, .1, .12, 0xff7aa8], [.55, 2.62, 0, .1, 0xffffff]].forEach(h => heart(G, h[4], V(h[0], h[1], h[2]), h[3]));
  G.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return G;
}

/* ---------- the personas ---------- */
const SK = { deep: 0x5e3923, dark: 0x6f442a, brown: 0x80502f, med: 0x9c643a, light: 0xb27c50, fair: 0xd99f78, pink: 0xe2a582 };
const PERSONAS = [
  { id: 'slay-queen', name: 'Slay Queen', life: 'Fashion, beauty, social media and nightlife', bg: ['#ff8fd0', '#7a3cff'],
    fem: 1, skin: SK.dark, lips: 0xd2417a, hairStyle: 'braids', hair: 0x141010, tipCols: [0xff6fb5], top: 0xffffff, crop: 1, sleeves: 'none', bottom: 0x2a2a30, baggy: 1, shoes: 'chunky', shoeCol: 0x111111, soleCol: 0xffffff,
    chain: 'gold', bangles: 1, rings: 1, armR: 'selfie', holdR: 'phone', armL: 'hip', mood: 'smug', blush: 0xff6f8f },
  { id: 'tech-bro', name: 'Tech Bro', life: 'Technology, innovation and startups', bg: ['#62f3ff', '#2a4dff'],
    skin: SK.med, hairStyle: 'twists', hair: 0x3a2214, top: 0x2b2d33, top2: 0x1f2f78, piping: 0xff7a1a, hood: 1, bottom: 0x18181c, cargo: 1, shoes: 'boots', shoeCol: 0x1d5a70,
    glasses: { frame: 0x7ff6ff, glow: 0x3cf0ff, lens: 0xbff8ff }, crossbody: 1, armR: 'hold', holdR: 'phone', phoneGlow: 0x3cf0ff, armL: 'down', mood: 'calm' },
  { id: 'rich-kid', name: 'Rich Kid', life: 'Luxury, entertainment and networking', bg: ['#ffe9a8', '#c8962c'],
    skin: SK.dark, hairStyle: 'fade', top: 0xf4ead2, collar: 1, buttons: 1, sleeves: 'long', bottom: 0x3a3226, shoes: 'loafers', shoeCol: 0x6b3a1e,
    chain: 'gold', watch: 'gold', shadesUp: 1, armR: 'hold', holdR: 'flute', armL: 'hold', holdL: 'keys', mood: 'smug' },
  { id: 'house-pikin', name: 'House Pikin (HP)', life: 'Homebody: rarely goes out, always indoors', bg: ['#e7dcff', '#9b86e8'],
    skin: SK.brown, hat: 'bonnet', hatCol: 0xa070e0, top: 0x9aa0a8, hood: 1, bottom: 0xf2a7c3, pants: 'shorts', shoes: 'slides', shoeCol: 0xfff0f6,
    blanket: 1, headphones: 1, hpCol: 0xff7a3d, armR: 'hold', holdR: 'bowl', armL: 'hold', holdL: 'remote', sleepy: 1, mood: 'calm' },
  { id: 'sugar-daddy', name: 'Sugar Daddy', life: 'Rich men over 40 who spend big on their partners', bg: ['#4fd18b', '#0b5a35'],
    skin: SK.deep, hairStyle: 'bald', beard: 0x2a2420, grey: 1, belly: 1, topPat: () => PATTERNS.zig('#0f6b45', '#f2b632'), long: 1, sleeves: 'long', bottom: 0x0f6b45, shoes: 'loafers', shoeCol: 0x3a2214,
    glasses: { frame: 0xc9a227, lens: 0x6a3a1a, dark: 1 }, rings: 1, watch: 'gold', chain: 'gold', armR: 'hold', holdR: 'cash', armL: 'down', mood: 'grin' },
  { id: '9-to-5er', name: '9–5er', life: 'Office workers living for the weekend', bg: ['#b8c8e8', '#4b5d80'],
    skin: SK.brown, hairStyle: 'fade', top: 0xbfd8f2, collar: 1, buttons: 1, sleeves: 'roll', bottom: 0x22304a, shoes: 'loafers', shoeCol: 0x1a1a1a,
    lanyard: 1, laptopBag: 1, watch: 'black', armR: 'hold', holdR: 'coffee', armL: 'down', mood: 'calm' },
  { id: 'eastend-man', name: 'Eastend Man', life: 'Street-tough guys from the East End', bg: ['#ffb070', '#b3401a'],
    skin: SK.deep, hairStyle: 'dreads', hair: 0x1a120d, hat: 'bandana', hatCol: 0xc0262d, top: 0xf2f2f2, sleeves: 'none', bottom: 0x5c5a3a, pants: 'shorts', cargo: 1, shoes: 'slides', shoeCol: 0x1a1a1a,
    chain: 'silver', armR: 'cross', armL: 'cross', mood: 'tough', goatee: 1 },
  { id: 'gen-z', name: 'Gen Z', life: 'Trends, TikTok and good vibes', bg: ['#a8ffd8', '#c7a2ff'],
    skin: SK.light, hairStyle: 'twists', hair: 0x2a1a10, tipCols: [0xff6fb5, 0xb47aff, 0x55e6a5], top: 0xffd1e8, sleeves: 'short', bottom: 0x8fb4e8, baggy: 1, shoes: 'chunky', shoeCol: 0xffffff, soleCol: 0xb47aff,
    tote: 0xfff2c2, pins: 1, armR: 'selfie', holdR: 'phone', armL: 'down', mood: 'grin', earbuds: 1 },
  { id: 'jc', name: 'JC (Just Came)', life: 'Diaspora back home for December to flex and enjoy', bg: ['#9fd8ff', '#2d7fe0'],
    skin: SK.brown, hairStyle: 'fade', hat: 'bucket', hatCol: 0xf2efe6, top: 0x141418, stripe: 1, bottom: 0x141418, shoes: 'chunky', shoeCol: 0xffffff, soleCol: 0xffffff,
    glasses: { frame: 0x111111, lens: 0x111111, dark: 1 }, chain: 'gold', suitcase: 0xff5a3c, flag: 1, armR: 'hold', holdR: 'passport', armL: 'down', mood: 'grin' },
  { id: 'expat', name: 'Expat', life: 'Foreigners working in Sierra Leone', bg: ['#fff0d2', '#d9b77a'],
    skin: SK.fair, blush: 0xff8a7a, brow: 0x6b4a2a, iris: 0x4a6a8a, hairStyle: 'short', hair: 0x7a5030, hat: 'sunhat', hatCol: 0xe8d6a8, top: 0xf6f3ea, collar: 1, sleeves: 'roll', bottom: 0xc8b48a, shoes: 'boots', shoeCol: 0x9a6a3a,
    tote: 0xe8dcc0, armR: 'wave', armL: 'hold', holdL: 'bottle', mood: 'calm' },
  { id: 'entrepreneur', name: 'Entrepreneur', life: 'Business owners and hustlers building something', bg: ['#7ff0dc', '#0d7a72'],
    fem: 1, skin: SK.dark, lips: 0x8a2a3a, hat: 'wrap', topPat: () => PATTERNS.wax('#1f2a5a', '#e8641c', '#ffd23f'), top: 0x1f2a5a, top2: 0xe8641c, lapel: 1, bottom: 0xe8641c, pants: 'skirt', shoes: 'loafers', shoeCol: 0x1f2a5a,
    armR: 'hold', holdR: 'tablet', armL: 'hold', holdL: 'product', mood: 'calm', rings: 1 },
  { id: 'tourist', name: 'Tourist', life: 'Visitors exploring Sierra Leone', bg: ['#8ff7ec', '#159ab0'],
    skin: SK.pink, blush: 0xff8a7a, brow: 0xa07a3a, iris: 0x3f7a5a, hairStyle: 'short', hair: 0xd8b25a, hat: 'sunhat', hatCol: 0xe9cf7a, hatBand: 0xff5a3c,
    topPat: () => PATTERNS.tropic('#ff7a5a', '#2fbf71', '#ffd23f'), top: 0xff7a5a, sleeves: 'short', bottom: 0xd8c49a, pants: 'shorts', shoes: 'sandals',
    backpack: 0x2f7fbf, camera: 1, glasses: { frame: 0x222222, lens: 0x222222, dark: 1 }, armR: 'hold', holdR: 'map', armL: 'down', mood: 'grin' },
  { id: 'influencer', name: 'Influencer', life: 'Content creators always on camera', bg: ['#ffb0a0', '#ff4f7a'],
    fem: 1, skin: SK.med, lips: 0xe0507a, hairStyle: 'ponytail', hair: 0x1a120d, accent: 0xffd23f, top: 0xffd23f, sleeves: 'long', bottom: 0xff4fd8, baggy: 1, shoes: 'chunky', shoeCol: 0xffffff, soleCol: 0xff4fd8,
    chain: 'gold', ringlight: 1, hearts: 1, armR: 'selfie', holdR: 'phone', phoneGlow: 0xff4f7a, armL: 'hip', mood: 'grin', blush: 0xff6f8f },
  { id: 'student', name: 'Student', life: 'University and college students', bg: ['#fff3a0', '#f0b400'],
    skin: SK.dark, hairStyle: 'afro', hair: 0x1a120d, top: 0xc0262d, sleeves: 'long', collar: 1, collarCol: 0xffffff, bottom: 0x3a5f9a, shoes: 'chunky', shoeCol: 0xffffff, soleCol: 0xdddddd,
    glasses: { frame: 0x3a2214 }, backpack: 0x2a3a6a, earbuds: 1, armR: 'chest', holdR: 'books', armL: 'down', mood: 'calm' },
];

window.Avatars = { build, PERSONAS };
})();
