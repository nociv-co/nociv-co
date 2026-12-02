// Case Zero geometry. Everything is flat layers in millimeters (a polygon set stacked between two heights),
// so any outline works, holes are exact, and the same layers can be cut into puzzle pieces for any printer bed.
// Uses ClipperLib (Boost license, /vendor/clipper) for the 2D math and three.js only to triangulate.
import * as THREE from 'three';
const CL = window.ClipperLib, SC = 1000; // clipper works in integers, 1 unit = 1/1000 mm

export const RULE = { T: 2.4, F: 2.0, LT: 2.4, POSTR: 3.6, PILOT: 2.5, HOLE: 3.4, CLR: 0.3, MAG: 6.3, MAGD: 3.2, KR: 4.2, PIN: 2.1, FIT: 0, SEAM: 0.075 }; // FIT: extra room around every opening, SEAM: room on each side of a split seam. Both follow the Clearance setting.

// ---------- polygon helpers ----------
const toC = (poly) => poly.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }));
const fromC = (path) => path.map((p) => [p.X / SC, p.Y / SC]);
export function circle(cx, cy, r, n) { n = n || Math.max(24, Math.min(96, Math.round(r * 6))); const o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
export function rect(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
export function rrect(x0, y0, x1, y1, r, rs) {
  // rs = per corner radii [bl, br, tr, tl] (y up)
  const R = rs || [r, r, r, r], o = [], seg = 10;
  const corner = (cx, cy, rad, a0) => { if (rad <= 0.01) { o.push([cx, cy]); return; } for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; o.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); } };
  corner(x0 + R[0], y0 + R[0], R[0], Math.PI); if (R[0] <= 0.01) o[o.length - 1] = [x0, y0];
  corner(x1 - R[1], y0 + R[1], R[1], -Math.PI / 2); if (R[1] <= 0.01) o[o.length - 1] = [x1, y0];
  corner(x1 - R[2], y1 - R[2], R[2], 0); if (R[2] <= 0.01) o[o.length - 1] = [x1, y1];
  corner(x0 + R[3], y1 - R[3], R[3], Math.PI / 2); if (R[3] <= 0.01) o[o.length - 1] = [x0, y1];
  return o;
}
function clip(type, subj, cl) {
  const c = new CL.Clipper(), out = new CL.Paths();
  c.AddPaths(subj.map(toC), CL.PolyType.ptSubject, true);
  if (cl && cl.length) c.AddPaths(cl.map(toC), CL.PolyType.ptClip, true);
  c.Execute(type, out, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
  return out.map(fromC);
}
export const union = (a, b) => clip(CL.ClipType.ctUnion, a, b || []);
export const diff = (a, b) => (b && b.length ? clip(CL.ClipType.ctDifference, a, b) : union(a));
export const inter = (a, b) => clip(CL.ClipType.ctIntersection, a, b);
export function offset(polys, d) {
  const co = new CL.ClipperOffset(2, 0.05 * SC), out = new CL.Paths();
  co.AddPaths(polys.map(toC), CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
  co.Execute(out, d * SC);
  return out.map(fromC);
}
export function area(polys) { return polys.reduce((s, p) => s + CL.Clipper.Area(toC(p)) / SC / SC, 0); }
export function bbox(polys) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; polys.forEach((p) => p.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); })); return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; }
export function inside(inner, outer) { return area(diff(inner, outer)) < 0.5; }
const rot = (p, a, cx, cy) => p.map(([x, y]) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; });

// ---------- the outline of each body style ----------
// W x D is the outside size. Returns one polygon, y goes up (front of the device is y = 0).
export function outline(style, W, D) {
  if (style === 'face') return [circle(W / 2, D / 2, Math.min(W, D) / 2, 96).map(([x, y]) => [W / 2 + (x - W / 2) * (W / Math.min(W, D)), D / 2 + (y - D / 2) * (D / Math.min(W, D))])];
  if (style === 'calc') return [rrect(0, 0, W, D, 10)];
  if (style === 'vcalc') return [rrect(0, 0, W, D, 5)]; /* vintage desk calculator body: a plain, boxy case. The sloped top is the Raised Shroud's Slope option, added on top */
  if (style === 'hand') return [rrect(0, 0, W, D, 6, [Math.min(W, D) * 0.2, 6, 6, 6].map((v, i) => (i === 1 ? Math.min(W, D) * 0.22 : v)))];
  if (style === 'pad') {
    const g = Math.min(W * 0.26, D * 0.62), body = rrect(g * 0.35, D * 0.18, W - g * 0.35, D, 14);
    const gl = circle(g * 0.55, g * 0.62, g * 0.62, 64), gr = circle(W - g * 0.55, g * 0.62, g * 0.62, 64);
    return union([body, gl, gr]);
  }
  if (style === 'groove') return [rrect(0, 0, W, D, 3)];
  if (style === 'camera') return [rrect(0, 0, W, D, 10)];
  if (style === 'panel') return [rrect(0, 0, W, D, 3)];
  if (style === 'egg' || style === 'pudge' || style === 'trek') return keyOutline(style, W, D);
  if (style === 'holo') return union([circle(W / 2, D - HOLO.R, HOLO.R, 128), rect(W / 2 - HOLO.TAB[0] / 2, D - 2 * HOLO.R - 8, W / 2 + HOLO.TAB[0] / 2, D - 2 * HOLO.R + 6)]); /* the ring's footprint, solid: what the layout and the bed see */
  return [rrect(0, 0, W, D, 6)];
}
// ---------- Mini Holo-Fan: the protective ring (125 mm shroud, Y spokes, 130-size 5 V motor hub, 6 x 3 mm Hall magnet at 12 o'clock) and its desk stand ----------
export const HOLO = { R: 62.5, RIM: 5, HUB: 14, SPOKE: 10, DEPTH: 12, LIP: 2, BOSS: 7, MOTOR: [20.6, 15.6], MAGR: 46.5, MAGD: 6.3, MAGH: 3.2, TAB: [32, 10] };
function holoBase(W, D) { const H = HOLO, cx = W / 2, cy = D - H.R, spoke = (a) => { const c = Math.cos(a), s = Math.sin(a), w = H.SPOKE / 2, r0 = H.HUB - 1, r1 = H.R - H.RIM + 1; return [[cx + c * r0 - s * w, cy + s * r0 + c * w], [cx + c * r1 - s * w, cy + s * r1 + c * w], [cx + c * r1 + s * w, cy + s * r1 - c * w], [cx + c * r0 + s * w, cy + s * r0 - c * w]]; };
  return union(diff([circle(cx, cy, H.R, 128)], [circle(cx, cy, H.R - H.RIM, 128)]).concat([circle(cx, cy, H.HUB, 48), rect(cx - H.TAB[0] / 2, cy - H.R - 8, cx + H.TAB[0] / 2, cy - H.R + H.RIM + 1)], [90, 210, 330].map((d) => spoke(d * Math.PI / 180)))); } /* the rim, hub, 3 spokes and the foot tab that slots into the stand */
export function holoRing(W, D) { const H = HOLO, cx = W / 2, cy = D - H.R, body = holoBase(W, D), mag = circle(cx, cy + H.MAGR, H.MAGD / 2, 32), motor = inter([circle(cx, cy, H.MOTOR[0] / 2, 64)], [rect(cx - H.MOTOR[0], cy - H.MOTOR[1] / 2, cx + H.MOTOR[0], cy + H.MOTOR[1] / 2)]);
  return [{ polys: diff(body, [circle(cx, cy, H.BOSS / 2, 32), mag]), z0: 0, z1: H.LIP }, /* front face (on the bed): the lip the motor sits against, its boss and shaft through the 7 mm hole */
    { polys: diff(body, motor.concat([mag])), z0: H.LIP, z1: H.MAGH }, /* the 6 x 3 mm magnet pocket opens on the front face of the 12 o'clock spoke, where the blade's Hall sensor passes */
    { polys: diff(body, motor), z0: H.MAGH, z1: H.DEPTH }]; } /* the motor pocket: a 130-size motor body (20.4 x 15.2 mm with flats), push in from the back */
export function holoStand() { const H = HOLO, sx = H.TAB[0] / 2 + 0.3, sy = H.DEPTH / 2 + 0.3, block = rrect(-sx - 4, -sy - 4, sx + 4, sy + 4, 2);
  return [{ polys: [rrect(-55, -30, 55, 30, 8)], z0: 0, z1: 4 }, { polys: [block], z0: 4, z1: 6 }, { polys: diff([block], [rect(-sx, -sy, sx, sy)]), z0: 6, z1: 6 + H.TAB[1] - 2 }]; } /* a wide, low foot with a snug slot for the ring's tab */
// The keychain and pocket shells (our own shapes, proportions only, no badges): a body, a solid lug with a 5.2 mm cord hole, all inside W x D.
const chamf = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
export function keyBody(style, W, D) { // the shell without its lug or vents: what the trims follow
  if (style === 'egg') { const Db = D - 9, k = 0.13, pts = []; for (let i = 0; i < 96; i++) { const t = (i / 96) * Math.PI * 2, u = -Math.cos(t); pts.push([Math.sin(t) * (1 - k * u), Db / 2 * (1 + u)]); } /* wider low, narrower high, like an egg */
    const m = Math.max(...pts.map((p) => Math.abs(p[0]))); return [pts.map(([x, y]) => [W / 2 + x / m * W / 2, y])]; }
  if (style === 'pudge') { const c = Math.min(W - 9, D) * 0.16; return [chamf(0, 0, W - 9, D, c)]; } /* the lug takes the right 9 mm */
  const c = Math.min(W, D) * 0.12; return [chamf(0, 0, W, D, c)];
}
function keyOutline(style, W, D) {
  const body = keyBody(style, W, D), lug = (cx, cy, nk) => diff(union([body[0], circle(cx, cy, 5.5, 40), nk]), [circle(cx, cy, 2.6, 28)]);
  if (style === 'egg') return lug(W / 2, D - 5.5, rect(W / 2 - 5, D - 15, W / 2 + 5, D - 5.5));
  if (style === 'pudge') return lug(W - 5.5, D * 0.72, rect(W - 16, D * 0.72 - 5, W - 5.5, D * 0.72 + 5));
  const vy = D - Math.min(W, D) * 0.12 - 4.5, vents = [-1, 0, 1].map((i) => rrect(W / 2 + i * 7 - 2.2, vy - 1.2, W / 2 + i * 7 + 2.2, vy + 1.2, 1.19)); /* three short vent slots through the top */
  return diff(body, vents);
}
// Where the screw posts go: inside the walls, near the far left, right, top and bottom of the outline.
export function postSpots(out, n, inset) { /* inset: mm further in (or out, below 0) from where the posts would go, after a test fit */
  const inner = offset(out, -(RULE.T + RULE.POSTR + 0.4 + Math.max(-0.4, inset || 0))), b = bbox(inner), pts = [];
  if (!inner.length) return pts;
  const ring = inner.reduce((a, p) => (p.length > a.length ? p : a), inner[0]);
  const targets = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  if (n > 4) targets.push([(b.x0 + b.x1) / 2, b.y0], [(b.x0 + b.x1) / 2, b.y1]);
  targets.forEach(([tx, ty]) => { let best = null, bd = 1e9; ring.forEach(([x, y]) => { const d = (x - tx) ** 2 + (y - ty) ** 2; if (d < bd) { bd = d; best = [x, y]; } }); if (best && !pts.some((p) => Math.hypot(p[0] - best[0], p[1] - best[1]) < RULE.POSTR * 3)) pts.push(best); });
  return pts;
}

// ---------- the cut each part makes in the deck ----------
export function cutShape(P, x, y, rotq, extra) {
  const c = P.cut || { o: 'rect', w: P.w, h: P.h }, out = [], a = (rotq || 0) * Math.PI / 2;
  const R = (poly) => rot(poly, a, x, y);
  const tol = (extra || 0) + RULE.FIT;
  if (c.o === 'circle') out.push(circle(x, y, c.d / 2 + tol));
  else if (c.o === 'rect') { const oy = y + (c.dy || 0); /* dy: an opening that is not in the middle of its part (a keyboard has a strip above the keys) */ out.push(R(rrect(x - c.w / 2 - tol, oy - c.h / 2 - tol, x + c.w / 2 + tol, oy + c.h / 2 + tol, 1.2))); }
  else if (c.o === 'slot') out.push(R(rrect(x - c.w / 2 - tol, y - c.h / 2 - tol, x + c.w / 2 + tol, y + c.h / 2 + tol, c.h / 2 + tol - 0.01)));
  else if (c.o === 'cross') { const w = c.w / 2 + 0.4 + tol, t = c.t / 2 + 0.4 + tol; out.push(...union([R(rect(x - w, y - t, x + w, y + t)), R(rect(x - t, y - w, x + t, y + w))])); }
  else if (c.o === 'keys') { for (let j = 0; j < c.m; j++) for (let i = 0; i < c.n; i++) out.push(R(circle(x + (i - (c.n - 1) / 2) * c.p, y + (j - (c.m - 1) / 2) * c.p, c.d / 2 + tol, 32))); } /* a keypad: a hole per key */
  else if (c.o === 'ring') { for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2, r = c.d / 2 - c.t / 2; out.push(circle(x + Math.cos(an) * r, y + Math.sin(an) * r, 2.2, 20)); } }
  else if (c.o === 'grille') { out.push(circle(x, y, 1.5, 16)); for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; out.push(circle(x + 6 * Math.cos(an), y + 6 * Math.sin(an), 1.5, 16)); } for (let i = 0; i < 10; i++) { const an = i * Math.PI / 5 + 0.3; out.push(circle(x + 10.5 * Math.cos(an), y + 10.5 * Math.sin(an), 1.25, 16)); } }
  if (P.bolts) P.bolts.forEach(([bx, by]) => { const p = rot([[x + bx, y + by]], a, x, y)[0]; out.push(circle(p[0], p[1], 2.2, 20)); });
  (P.userHoles || []).forEach((h) => { const p = rot([[x + h.x, y + h.y]], a, x, y)[0]; out.push(circle(p[0], p[1], h.d / 2 + 0.2 + RULE.FIT, 28)); });
  // parts tagged on a photo of a built board: each one cuts its catalog hole at the spot that was tapped
  (P.userCuts || []).forEach((u) => { const p = rot([[x + u.x, y + u.y]], a, x, y)[0]; out.push(...cutShape({ cut: u.cut, w: 1, h: 1 }, p[0], p[1], rotq, extra)); });
  return out;
}
// The room a part takes on the deck (for overlap checks and the layout picture).
export function footprint(P, x, y, rotq) {
  // keep = half the room it needs on top (nut, flange, fingers). The board under it counts too.
  const c = P.cut || {}, k = P.keep || 0, cw = c.o === 'circle' ? c.d + 2 : c.o === 'cross' ? c.w + 2 : 0;
  let w = Math.max(P.w, 2 * k, cw), h = Math.max(P.h, 2 * k, cw);
  if (P.screen || P.bolts || P.measured) { w = P.w; h = P.h; }
  if (rotq % 2) { const t = w; w = h; h = t; }
  return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2, w, h };
}

// ---------- build one half (tray + deck) as layers ----------
// layer = { polys, z0, z1 }. Units mm, z up, tray floor at z = 0.
// A stepped wall port: the plug bore through the wall, a recess round it from the outside for the cable's moulded boot, and a thin collar round it on the inside the socket butts against.
export const STEP = { boot: 1.2, bd: 1.2, col: 1.2, cd: 0.6 };
function portEnv(p) { if (!p.step || !p.rects.length) return null; const s0 = Math.min(...p.rects.map((q) => q.s0)), s1 = Math.max(...p.rects.map((q) => q.s1)), z0 = Math.min(...p.rects.map((q) => q.z0)), z1 = Math.max(...p.rects.map((q) => q.z1));
  return Object.assign({ c: (s0 + s1) / 2, hw: (s1 - s0) / 2, z0, z1 }, STEP, p.step === true ? {} : p.step); }
const e2 = (e) => (e ? e.cd + 1 : 1);
export function buildHalf(o) {
  // o: { style, W, D, H, parts:[{P,x,y,r}], inside:[{P,x,y,r}], hinge, magnets, port, joins, deckOnTop }
  const R = RULE, out = outline(o.style, o.W, o.D);
  const innerWall = offset(out, -R.T), deckPoly = offset(out, -(R.T + R.CLR));
  const posts = o.noPosts ? [] : postSpots(out, o.W * o.D > 30000 ? 6 : 4, o.inset); /* the keychain shells: no posts, the deck presses onto a ledge */
  const H = o.H, deckZ = H - R.LT - (o.recess || 0); // a recess leaves room for caps and knobs when the lid closes
  const tray = [], deck = [], extra = [];
  const inlay = [], stick = [], D = 0.6; // D = how deep a mark or texture goes (3 layers at 0.2 mm)
  // floor, with marks on the bottom face: dips (filled with a second color or paint), cut throughs (vents), pockets for glue-on pieces
  // a face, arms and legs on the outside of a lid: the lid's floor is its outside
  const oS = [], oU = [], oH = [], oB = [];
  const mounts = o.mounts || [], plateM = mounts.filter((m) => m.face === 'plate'), wallM = mounts.filter((m) => m.face !== 'bottom' && m.face !== 'plate').map((m) => Object.assign({ bands: m.type === 'screw' ? [{ z0: +(m.zc - PLUG + 0.1).toFixed(3), z1: +(m.zc + PLUG - 0.1).toFixed(3), hw: PLUG - 0.1 }] : mountBands(m) }, m)), botM = mounts.filter((m) => m.face === 'bottom');
  botM.forEach((m) => { if (m.type === 'snap') { const s = mountSlot() / 2; oH.push(rect(m.x - s, m.y - s, m.x + s, m.y + s)); } else oH.push(circle(m.x, m.y, R.PILOT / 2 + R.FIT, 20)); }); /* a mounted part on the bottom: its hole through the floor */
  (o.decoOut || []).forEach((dq) => { if (dq.arm) { oH.push(circle(dq.x, dq.y, 1.35, 20)); oB.push(circle(dq.x, dq.y, 4.6, 28)); } else if (dq.mt === 'raised') oU.push(...dq.polys); else oS.push(...dq.polys); });
  const bm0 = marks(o.bottom), bm = oS.length ? Object.assign({}, bm0, { recess: union(bm0.recess.concat(oS)) }) : bm0, floorCut = diff(out, oH.length ? union(bm.cut.concat(oH)) : bm.cut);
  if (oU.length) { const up = inter(union(oU), out); if (up.length) stick.push({ layers: [{ polys: up, z0: -1.6, z1: 0 }], face: 'bottom' }); }
  if (oB.length) tray.push({ polys: diff(inter(union(oB), innerWall), union(oH)), z0: R.F, z1: Math.max(R.F + 3, Math.min(R.F + 6, deckZ - 0.4)), tag: 'frame' }); /* plastic behind an arm screw, so its thread holds */
  if (bm.recess.length) { tray.push({ polys: diff(floorCut, bm.recess), z0: 0, z1: D, tag: 'floor' }); tray.push({ polys: floorCut, z0: D, z1: R.F, tag: 'floor' }); if (bm.fill.length) inlay.push({ polys: inter(bm.fill, floorCut), z0: 0, z1: D, tag: 'inlayB' }); }
  else tray.push({ polys: floorCut, z0: 0, z1: R.F, tag: 'floor' });
  bm.stick.forEach((sp) => { sp.layers.forEach((l) => { const h = l.z1; l.z0 = -(h - D); l.z1 = D; }); sp.face = 'bottom'; stick.push(sp); });
  const hz = o.hatch ? hatchZone(out, o.hatch, o.hatchTol, o.hatchPack) : null; /* an access hatch in the floor: a door pocket from below, a smaller opening above it, the ledge between is the recessed lip */
  if (hz) { const fl = tray.splice(0, tray.length); fl.forEach((l) => { if (l.tag !== 'floor') { tray.push(l); return; }
      if (l.z0 < hz.dT - 1e-6) tray.push(Object.assign({}, l, { polys: diff(l.polys, hz.pockets || [hz.pocket]), z1: Math.min(l.z1, hz.dT) }));
      if (l.z1 > hz.dT + 1e-6) tray.push(Object.assign({}, l, { polys: diff(l.polys, [hz.open].concat(hz.holes)), z0: Math.max(l.z0, hz.dT) })); });
    tray.push({ polys: diff(inter([hz.frame], innerWall), [hz.open].concat(hz.holes)), z0: R.F, z1: hz.top, tag: 'frame' }); }
  // walls: split into height bands where the USB notch, the snap groove or a texture changes the outline
  const wallBase = diff(out, innerWall), wt = o.walls && o.walls.kind && o.walls.kind !== 'none' ? o.walls : null;
  const snapOK = o.snap && deckZ - 10.6 > R.F + 1, gz = [deckZ - 10.4, deckZ - 7.6];
  const zs = new Set([R.F, H]); if (o.port) zs.add(o.port.z); if (o.port2) zs.add(o.port2.z); if (snapOK) { zs.add(gz[0]); zs.add(gz[1]); }
  if (wt && wt.kind !== 'vstripe') { const bh = Math.max(1, wt.sp / 2); for (let z = R.F + bh; z < H - 0.3; z += bh) zs.add(+z.toFixed(2)); }
  wallM.forEach((m) => m.bands.forEach((q) => { zs.add(q.z0); zs.add(q.z1); }));
  // a mount on a curved wall: a flat land from the plane the part's back sits on into the wall (it overlaps the wall, so they are one solid), never into the inside
  const lands = wallM.filter((m) => m.land && m.land.d > 0).map((m) => { const L = m.land, z0 = Math.max(R.F, L.z0), z1 = Math.min(H, L.z1), t = L.t, d = L.d;
    const r = m.face === 'back' ? rect(L.s0, t - d, L.s1, t) : m.face === 'front' ? rect(L.s0, t, L.s1, t + d) : m.face === 'left' ? rect(t, L.s0, t + d, L.s1) : rect(t - d, L.s0, t, L.s1);
    const polys = diff([r], innerWall); return z1 - z0 > 0.2 && polys.length ? { z0: +z0.toFixed(3), z1: +z1.toFixed(3), polys } : null; }).filter(Boolean);
  lands.forEach((l) => { zs.add(l.z0); zs.add(l.z1); });
  const ports = (o.ports || []).map((p) => Object.assign({}, p, { rects: p.rects.map((q) => ({ s0: q.s0, s1: q.s1, z0: +Math.max(R.F, q.z0).toFixed(3), z1: +Math.min(H, q.z1).toFixed(3) })).filter((q) => q.z1 - q.z0 > 0.2) })); /* ports and vents: openings through a side wall */
  ports.forEach((p) => { p.rects.forEach((q) => { zs.add(q.z0); zs.add(q.z1); }); const e = portEnv(p); if (e) { p.env = e; [e.z0 - e.boot, e.z1 + e.boot, e.z0 - e.col, e.z1 + e.col].forEach((z) => { if (z > R.F && z < H) zs.add(+z.toFixed(3)); }); } });
  const art = o.art || []; art.forEach((a) => a.bands.forEach((q) => { zs.add(q.z0); zs.add(q.z1); })); /* logos on the side walls: one band per print layer */
  const Z = [...zs].filter((z) => z >= R.F && z <= H).sort((x, y) => x - y);
  const ringOut = wt ? diff(offset(out, wt.depth), out) : [];
  for (let i = 0; i < Z.length - 1; i++) {
    const z0 = Z[i], z1 = Z[i + 1], mid = (z0 + z1) / 2; if (z1 - z0 < 0.05) continue;
    let w = wallBase;
    if (wt) {
      const band = wt.kind === 'vstripe' ? 0 : Math.floor((mid - R.F) / Math.max(1, wt.sp / 2));
      if ((wt.kind === 'hstripe' || wt.kind === 'grid') && band % 2 === 0) w = union(w, ringOut);
      if (wt.kind === 'vstripe' || wt.kind === 'grid') w = union(w, ribs(out, wt.sp, wt.depth, wt.kind === 'grid' ? Math.max(0.8, wt.sp * 0.22) : wt.sp / 2, 0));
      if (wt.kind === 'checks') w = union(w, ribs(out, wt.sp, wt.depth, wt.sp / 2, band % 2 ? wt.sp / 2 : 0));
    }
    if (snapOK && mid > gz[0] && mid < gz[1]) w = diff(w, offset(out, -(R.T - 1.2)));
    if (o.port && mid > o.port.z) w = diff(w, [rect(o.port.x0, o.port.y0, o.port.x1, o.port.y1)]);
    if (o.port2 && mid > o.port2.z) w = diff(w, [rect(o.port2.x0, o.port2.y0, o.port2.x1, o.port2.y1)]);
    lands.forEach((l) => { if (mid > l.z0 && mid < l.z1) w = union(w, l.polys); });
    wallM.forEach((m) => { const q = m.bands.find((x) => mid > x.z0 && mid < x.z1); if (q) w = diff(w, [mountRect(m, q.hw, R.T + 8, 2 + (m.land ? m.land.out : 0))]); });
    art.forEach((a) => { const q = a.bands.find((x) => mid > x.z0 && mid < x.z1); if (!q) return; const v = a.face === 'back' || a.face === 'front';
      q.iv.forEach(([s0, s1]) => { const c = (s0 + s1) / 2, m = { face: a.face, x: v ? c : a.x, y: v ? a.y : c }, hw = (s1 - s0) / 2;
        if (a.how === 'raised') w = union(w, [mountRect(m, hw, 0.1, a.depth)]); else w = diff(w, [mountRect(m, hw, a.how === 'cut' ? R.T + 1 : a.depth, 2)]); }); });
    ports.forEach((p) => { const v = p.face === 'back' || p.face === 'front', at = (c) => ({ face: p.face, x: v ? c : p.x, y: v ? p.y : c }), e = p.env;
      if (e && mid > e.z0 - e.col && mid < e.z1 + e.col) w = union(w, [mountRect(at(e.c), e.hw + e.col, R.T + e.cd, -(R.T - 1))]); /* the backstop collar: a ring on the inside face the socket butts against */
      p.rects.forEach((q) => { if (mid > q.z0 && mid < q.z1) w = diff(w, [mountRect(at((q.s0 + q.s1) / 2), (q.s1 - q.s0) / 2, R.T + e2(e), 2)]); }); /* the plug bore, through the wall (and the collar) */
      if (e && mid > e.z0 - e.boot && mid < e.z1 + e.boot) w = diff(w, [mountRect(at(e.c), e.hw + e.boot, e.bd, 2)]); }); /* the cable-boot recess from the outside */
    tray.push({ polys: w, z0, z1, tag: 'wall' });
  }
  // screw posts: deck sits on top of them, flush with the wall
  const postPolys = posts.map(([x, y]) => circle(x, y, R.POSTR, 32)), pilots = posts.map(([x, y]) => circle(x, y, R.PILOT / 2, 20));
  const dm = o.deckMag && !snapOK, dmp = Math.min(R.MAGD, R.LT - 0.8), dmz = deckZ - (R.MAGD - dmp); /* deck magnets: a 6 x 3 mm magnet in the top of each post and one in a pocket under the deck */
  if (dm) { const pk = posts.map(([x, y]) => circle(x, y, R.MAG / 2, 32)); tray.push({ polys: union(postPolys), z0: R.F, z1: dmz - R.MAGD }); tray.push({ polys: diff(union(postPolys), pk), z0: dmz - R.MAGD, z1: dmz }); }
  else if (posts.length) tray.push({ polys: diff(union(postPolys), pilots), z0: R.F, z1: deckZ });
  if (o.noPosts) { const lg = diff(innerWall, offset(innerWall, -1.2)); if (lg.length) tray.push({ polys: lg, z0: Math.max(R.F, deckZ - 1.6), z1: deckZ }); } /* a 1.2 mm ledge round the inside the deck presses down onto */
  // mounted parts: a screw gets a 6 mm boss inside the wall (or on the floor), its pilot hole runs through wall and boss
  const plugs = wallM.filter((m) => m.type === 'screw').map((m) => ({ face: m.face, x: m.x, y: m.y, zc: m.zc }));
  wallM.filter((m) => m.type === 'screw').forEach((m) => { /* the boss under the plug, from the floor up to 0.1 mm inside it */
    const foot = inter([mountRect(m, PLUG, R.T + 6.5, 0)], offset(innerWall, 0.4)); if (foot.length) tray.push({ polys: foot, z0: R.F, z1: m.zc - PLUG + 0.1, tag: 'mount' });
  });
  botM.filter((m) => m.type === 'screw').forEach((m) => tray.push({ polys: diff([circle(m.x, m.y, R.POSTR + 0.4, 32)], [circle(m.x, m.y, R.PILOT / 2 + R.FIT, 20)]), z0: R.F, z1: R.F + 6, tag: 'mount' }));
  // magnet bosses at the front (clamshell closing), flush with the wall top, pocket on top
  if (o.magnets) {
    const bosses = magnetSpots(out, o.hinge && o.hinge.side);
    const bp = bosses.map(([x, y]) => circle(x, y, R.MAG / 2 + 1.6, 36)), pk = bosses.map(([x, y]) => circle(x, y, R.MAG / 2, 32));
    tray.push({ polys: union(bp), z0: R.F, z1: H - R.MAGD - R.LT * (o.deckOnTop ? 0 : 0) });
    tray.push({ polys: diff(union(bp), pk), z0: H - R.MAGD, z1: H });
    o._mag = bosses;
  }
  // inside parts (brains): standoffs with pilot holes
  (o.inside || []).forEach((q) => { // inside parts: standoffs at its screw holes, or a mounting slate (a flat plate on 4 corner posts) at the chosen riser height
    const P = q.P, rz = q.riser != null ? q.riser : 5, a = (q.r || 0) * Math.PI / 2;
    if (P.holes && P.holes.length) { if (rz < 0.5) return; P.holes.forEach(([hx, hy]) => { const p = rot([[q.x - P.w / 2 + hx, q.y - P.h / 2 + hy]], a, q.x, q.y)[0]; tray.push({ polys: diff([circle(p[0], p[1], 2.6, 24)], [circle(p[0], p[1], (P.hole || 2.1) * 0.8 / 2, 16)]), z0: R.F, z1: R.F + rz }); }); return; }
    if (q.riser == null || rz < 0.5) return; /* no holes and no riser asked for: it lies on the floor, as before */
    const w = P.w + 4, h = P.h + 4, pt = Math.min(1.6, rz), plate = [rot(rect(q.x - w / 2, q.y - h / 2, q.x + w / 2, q.y + h / 2), a, q.x, q.y)];
    tray.push({ polys: plate, z0: R.F + rz - pt, z1: R.F + rz, tag: 'slate' });
    if (rz - pt > 0.3) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { const c = rot([[q.x + sx * (w / 2 - 3), q.y + sy * (h / 2 - 3)]], a, q.x, q.y)[0]; tray.push({ polys: [circle(c[0], c[1], 2.6, 24)], z0: R.F, z1: R.F + rz - pt + 0.1, tag: 'slate' }); }); /* posts run 0.1 mm into the plate */
  });
  // a covered wire channel: a U-shaped duct inside the wall under the wire notch, so the wires run down hidden
  if (o.duct) { const m = o.duct, du = diff([mountRect(m, 6, R.T + 6, -(R.T - 0.1))], [mountRect(m, 4, R.T + 4, -(R.T - 0.3))]); tray.push({ polys: inter(du, offset(out, -0.2)), z0: R.F, z1: Math.max(R.F + 2, H - 6.5), tag: 'duct' }); }
  // the deck: outline minus every cut and the post screw holes
  const cuts = [], thin = [], nubs = [], rims = [], sunk = []; // how a part sits: flush, in a pocket, behind a raised rim, or on top of the deck
  o.parts.forEach((q) => {
    if (q.spring) { // printed spring button (a living hinge): a C shaped slot leaves the pad on one arm, a nub presses the switch
      const pad = circle(q.x, q.y, 6.2, 32), arm = rect(q.x - 2.2, q.y - 8.2, q.x + 2.2, q.y);
      cuts.push(...diff([circle(q.x, q.y, 7.4, 36)], union([pad, rect(q.x - 2.2, q.y - 9, q.x + 2.2, q.y)])));
      thin.push(pad, arm); nubs.push(circle(q.x, q.y, 1.6, 16)); return;
    }
    const cs = cutShape(q.P, q.x, q.y, q.r || 0, (q.fit || 0) / 2); /* fit: mm wider (or narrower) after a test print */
    if (q.mt === 'top') { cuts.push(circle(q.x, q.y, 3.2, 24)); return; } /* on top: the part sits on the deck, only its wires go through */
    cuts.push(...cs);
    if (q.mt === 'raised') rims.push(...offset(cs, 3)); else if (q.mt === 'sunk') sunk.push(...offset(cs, 3));
  });
  // a face and arms on the case: outlines pressed in or standing up, and screw spots where an arm swings
  const decoUp = [], armB = [];
  (o.deco || []).forEach((dq) => { if (dq.arm) { cuts.push(circle(dq.x, dq.y, 1.35, 20)); armB.push(circle(dq.x, dq.y, 4.6, 28)); } else if (dq.mt === 'raised') decoUp.push(...dq.polys); else sunk.push(...dq.polys); });
  if (!snapOK && !dm) posts.forEach(([x, y]) => cuts.push(circle(x, y, R.HOLE / 2, 24)));
  plateM.forEach((m) => { if (m.type === 'snap') { const s = mountSlot() / 2; cuts.push(rect(m.x - s, m.y - s, m.x + s, m.y + s)); } else { cuts.push(circle(m.x, m.y, R.PILOT / 2 + R.FIT, 20)); deck.push({ polys: inter(diff([circle(m.x, m.y, R.POSTR + 0.4, 32)], [circle(m.x, m.y, R.PILOT / 2 + R.FIT, 20)]), deckPoly), z0: deckZ - 6, z1: deckZ + 0.1, tag: 'frame' }); } }); /* a part on the deck: its hole, and a 6 mm boss under the deck for the screw */
  const tm = marks(o.top), deckFlat = diff(diff(deckPoly, union(cuts)), tm.cut), top = deckZ + R.LT;
  const thinU = thin.length ? inter(union(thin), deckFlat) : [];
  const deckUp = sunk.length ? diff(deckFlat, union(sunk)) : deckFlat; /* sunk: a 1.2 mm pocket around the opening */
  const dmk = dm ? posts.map(([x, y]) => circle(x, y, R.MAG / 2, 32)) : [];
  if (dm && dmp > 0.05) { deck.push({ polys: diff(diff(deckFlat, thinU), dmk), z0: deckZ, z1: deckZ + dmp, tag: 'deck' }); deck.push({ polys: diff(deckFlat, thinU), z0: deckZ + dmp, z1: top - 1.2, tag: 'deck' }); }
  else deck.push({ polys: diff(deckFlat, thinU), z0: deckZ, z1: top - 1.2, tag: 'deck' });
  if (tm.recess.length) { deck.push({ polys: deckUp, z0: top - 1.2, z1: top - D, tag: 'deck' }); deck.push({ polys: diff(deckUp, tm.recess), z0: top - D, z1: top, tag: 'deck' }); if (tm.fill.length) inlay.push({ polys: inter(tm.fill, deckUp), z0: top - D, z1: top, tag: 'inlayT' }); }
  else deck.push({ polys: deckUp, z0: top - 1.2, z1: top, tag: 'deck' });
  if (decoUp.length) { const up = inter(union(decoUp), deckFlat).filter((pl) => Math.abs(area([pl])) > 6); /* a sliver left over a hole is not worth printing */ if (up.length) stick.push({ layers: [{ polys: up, z0: top, z1: top + 1.6 }], face: 'top' }); }
  if (armB.length) { const boss = diff(inter(union(armB), deckPoly), union(cuts)); if (boss.length) deck.push({ polys: boss, z0: deckZ - 6, z1: deckZ, tag: 'frame' }); } /* 8 mm of plastic under an arm screw, so its thread holds */
  if (rims.length) { const ring = diff(inter(union(rims), deckPoly), union(cuts)); if (ring.length) stick.push({ layers: [{ polys: ring, z0: top, z1: top + 1.6 }], face: 'top' }); } /* raised rim: its own flat piece, glued on, so the deck still prints face down */
  tm.stick.forEach((sp) => { sp.layers.forEach((l) => { l.z0 += top - D; l.z1 += top - D; }); sp.face = 'top'; stick.push(sp); });
  if (nubs.length) deck.push({ polys: union(nubs), z0: deckZ - 1.5, z1: top - 1.2, tag: 'nub' });
  // snap clips (Slant 3D style cantilever): four arms hang from the deck edge, their lips catch a groove in the wall. No screws.
  if (snapOK) {
    const b = bbox(deckPoly), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, win = [rect(cx - 6, b.y0 - 5, cx + 6, b.y0 + 8), rect(cx - 6, b.y1 - 8, cx + 6, b.y1 + 5), rect(b.x0 - 5, cy - 6, b.x0 + 8, cy + 6), rect(b.x1 - 8, cy - 6, b.x1 + 5, cy + 6)];
    const armRing = diff(offset(out, -(R.T + R.CLR)), offset(out, -(R.T + R.CLR + 1.6))), lipRing = diff(offset(out, -(R.T - 0.8)), offset(out, -(R.T + R.CLR + 1.6)));
    deck.push({ polys: inter(armRing, win), z0: deckZ - 10, z1: deckZ, tag: 'clip' });
    deck.push({ polys: inter(lipRing, win), z0: deckZ - 10, z1: deckZ - 8, tag: 'clip' });
  }
  // screen frames hang under the deck so the board sits square behind its window
  o.parts.forEach((q) => {
    const P = q.P; if (!P.screen) return;
    const a = (q.r || 0) * Math.PI / 2, bw = P.w / 2 + 0.4, bh = P.h / 2 + 0.4;
    const ring = diff([rot(rect(q.x - bw - 1.6, q.y - bh - 1.6, q.x + bw + 1.6, q.y + bh + 1.6), a, q.x, q.y)], [rot(rect(q.x - bw, q.y - bh, q.x + bw, q.y + bh), a, q.x, q.y)]);
    const kept = inter(ring, offset(deckPoly, -0.2));
    if (kept.length) deck.push({ polys: kept, z0: deckZ - 4, z1: deckZ, tag: 'frame' });
  });
  // boards measured with the phone hang under the deck on posts at their back screw holes
  o.parts.forEach((q) => {
    const P = q.P; if (!P.mountHoles || !P.mountHoles.length) return;
    const a = (q.r || 0) * Math.PI / 2, hang = P.hang || 8;
    P.mountHoles.forEach((h) => { const p = rot([[q.x + h.x, q.y + h.y]], a, q.x, q.y)[0]; const ring = diff([circle(p[0], p[1], Math.max(2.6, h.d / 2 + 1.6), 24)], [circle(p[0], p[1], h.d * 0.4, 16)]); deck.push({ polys: inter(ring, deckPoly), z0: deckZ - hang, z1: deckZ, tag: 'post' }); });
  });
  // printed hinge knuckles on the hinge edge
  if (o.hinge && o.hinge.on) extra.push(...knuckles(out, o.hinge, H, o.hingeSet));
  return { out, tray, deck, extra, posts, H, deckZ, inlay, stick, snap: snapOK, plugs };
}
// marks on a face: [{ polys, how }] how = dip (second color or paint), cut (all the way through), glue (a pocket now, a separate piece to glue in)
function marks(list) {
  const r = { recess: [], fill: [], cut: [], stick: [] };
  (list || []).forEach((m) => {
    if (!m.polys || !m.polys.length) return;
    if (m.how === 'cut') r.cut.push(...m.polys);
    else if (m.how === 'glue') { r.recess.push(...offset(m.polys, 0.1)); r.stick.push({ name: m.name || 'piece', layers: [{ polys: offset(m.polys, -0.05), z0: 0, z1: 0.6 + (m.up || 1.0) }] }); }
    else { r.recess.push(...m.polys); if (m.fill !== false) r.fill.push(...m.polys); }
  });
  r.recess = r.recess.length ? union(r.recess) : []; r.fill = r.fill.length ? union(r.fill) : []; r.cut = r.cut.length ? union(r.cut) : [];
  return r;
}
// Battery / access hatch in the floor. kind: 'snap' (two flexing clips catch the lip) or 'screw' (two M3 screws into the lip frame).
// The door drops into a pocket from below (flush with the floor); the floor above it has a smaller opening, the ledge between is the recessed lip.
// Battery packs a hatch can be sized for: the pack (or its holder) footprint, mm
export const PACKS = { lipo: ['LiPo Pouch', 56, 40], c18650: ['18650', 81, 25], aa2: ['2xAA', 58, 32], aa3: ['3xAA', 58, 47], aa4: ['4xAA', 63, 58], photo: ['Photo 26 mm', 26, 26] }; /* photo: the Photo Frame keychain's back door, wide enough to pass the 26 mm photo */
export function hatchZone(out, kind, tol, pack) {
  const R = RULE, t = tol == null ? R.CLR : tol, inn = bbox(offset(out, -(R.T + (pack === 'photo' ? 2 : 6)))), cx = (inn.x0 + inn.x1) / 2, cy = (inn.y0 + inn.y1) / 2, scr = kind === 'screw', dT = 1.6, top = R.F + (scr ? 4 : 1.6);
  const pk = pack && PACKS[pack];
  if (pk) { /* sized for the pack: the opening lets the pack through, a 1.5 mm rabbet lip round it holds the door. Screw doors get two ears at the ends for the M3 screws. */
    const lw = 1.5, ear = scr ? 9 : 0, fit = (a, b) => inn.w >= 2 * (a / 2 + 0.5 + lw + ear + 1.5) && inn.h >= 2 * (b / 2 + 0.5 + lw + 1.5);
    let pw = pk[1], ph = pk[2]; if (!fit(pw, ph)) { if (fit(ph, pw)) { pw = pk[2]; ph = pk[1]; } else return null; }
    const sw = pw / 2 + 0.5, sh = ph / 2 + 0.5, hw = sw + lw, hh = sh + lw, ex = hw + ear / 2, ey = Math.min(5, hh - 1);
    const door = scr ? union([rect(-hw, -hh, hw, hh), rect(-hw - ear, -ey, hw + ear, ey)]) : [rect(-hw, -hh, hw, hh)];
    const mv = (polys, d) => offset(polys, d).map((q) => q.map(([x, y]) => [x + cx, y + cy]));
    const notch = rect(cx - 4, cy - hh - t - 2.2, cx + 4, cy - hh - t + 0.2); /* the pry notch: a coin or a nail lifts the door here */
    return { cx, cy, hw, hh, sw, sh, dT, top, tol: t, kind, pack, lw, ear, door, screws: scr ? [[cx - ex, cy], [cx + ex, cy]] : [],
      pocket: rect(cx - hw - t, cy - hh - t, cx + hw + t, cy + hh + t), pockets: union(mv(door, t), [notch]), open: rect(cx - sw, cy - sh, cx + sw, cy + sh),
      frame: rect(cx - hw - lw - ear - 1.5, cy - hh - lw - 1.5, cx + hw + lw + ear + 1.5, cy + hh + lw + 1.5), holes: scr ? [circle(cx - ex, cy, R.PILOT / 2 + R.FIT, 20), circle(cx + ex, cy, R.PILOT / 2 + R.FIT, 20)] : [] };
  }
  const lw = scr ? 5 : 3, hw = Math.max(14, Math.min(35, inn.w / 2 - lw - 2)), hh = Math.max(12, Math.min(25, inn.h / 2 - lw - 2));
  if (inn.w < 2 * (hw + lw) || inn.h < 2 * (hh + lw)) return null;
  const sw = hw - lw, sh = hh - lw, hx = hw - lw / 2;
  return { cx, cy, hw, hh, sw, sh, dT, top, tol: t, kind, screws: scr ? [[cx - hx, cy], [cx + hx, cy]] : [],
    pocket: rect(cx - hw - t, cy - hh - t, cx + hw + t, cy + hh + t), open: rect(cx - sw, cy - sh, cx + sw, cy + sh), frame: rect(cx - hw - lw, cy - hh - lw, cx + hw + lw, cy + hh + lw),
    holes: scr ? [circle(cx - hx, cy, R.PILOT / 2 + R.FIT, 20), circle(cx + hx, cy, R.PILOT / 2 + R.FIT, 20)] : [] };
}
// the removable door, printed outer face down: a plate that fills the pocket, and two snap clips or two M3 clearance holes
// ---------- pull-out tray for a deck base: a drawer that slides out of a slot in a side wall ----------
// Local frame: t runs in from the outside face of the wall (0) along the slide, y runs across (0 in the middle).
// The drawer prints floor down. Its bottom edges step in at 45 degrees (0.4 mm steps) and ride on two wedge rails printed into the base floor,
// so neither needs supports. The tail is taller than the slot: pulled out, the tail meets the wall above the slot (the stop lip); pushed in,
// it meets the stop block at the rails' end. The deck above keeps the tail from lifting when the drawer is out.
export const TRAY = { WALL: 1.0, FLOOR: 2.4, CH: 2.4, RIDE: 1.0, TAIL: 10, STOP: 3, LIP: 2, CABLE: 5 };
export function trayDims(o) { // o: { c: sliding clearance, pad: [w, h, depth] or null (mouse rest), wallT, floorZ, tailTop: the highest z the tail may reach }
  const T = TRAY, c = o.c, pw = o.pad ? o.pad[0] : 70, ph = o.pad ? o.pad[1] : 52, pocketL = pw + 2 * c, pocketW = ph + 2 * c, Wd = pocketW + 2 * T.WALL, tw = o.wallT;
  const L = tw + pocketL + T.TAIL, zb = o.floorZ + T.RIDE, rim = T.FLOOR + (o.pad ? o.pad[2] : T.LIP), tail = Math.max(rim + 3, o.tailTop - zb);
  return { c, pw, ph, pocketL, pocketW, Wd, tw, L, travel: pocketL, zb, floorZ: o.floorZ, rim, tail, pad: !!o.pad, half: Wd / 2 + c, tIn: tw + 0.65, tEnd: L + c + T.STOP,
    slot: { hw: Wd / 2 + c, z0: zb - c, z1: zb + rim + c } }; /* travel: the pocket clears the outside face of the wall when the tail meets its inside face */
}
export function trayDrawer(d) { // the drawer, in the local frame, z up from its own bottom
  const T = TRAY, hw = d.Wd / 2, p0 = d.tw, p1 = d.tw + d.pocketL, n = Math.round(T.CH / 0.4), out = [];
  const pocket = rect(p0, -d.pocketW / 2, p1, d.pocketW / 2), push = d.pad ? [circle(p0 + d.pocketL / 2, 0, 10, 40)] : []; /* push it up from below to lift the touchpad out */
  const cable = d.pad ? [rect(p1 - 0.1, -T.CABLE, d.L + 1, T.CABLE)] : []; /* the touchpad's USB cable runs out through the back wall and the tail */
  for (let i = 0; i < n; i++) { const e = T.CH - (i + 1) * 0.4; out.push({ polys: diff([rect(0, -hw + e, d.L, hw - e)], push), z0: +(i * 0.4).toFixed(2), z1: +Math.min((i + 1) * 0.4 + 0.1, T.FLOOR).toFixed(2) }); }
  const body = diff([rect(0, -hw, d.L, hw)], [pocket].concat(cable)), grip = d.pad ? [rect(-1, -12, p0 + 0.05, 12)] : []; /* a finger notch in the top of the front */
  if (d.pad) { out.push({ polys: body, z0: T.FLOOR, z1: d.rim - 3 }); out.push({ polys: diff(body, grip), z0: d.rim - 3.1, z1: d.rim }); }
  else out.push({ polys: body, z0: T.FLOOR, z1: d.rim });
  out.push({ polys: diff([rect(p1, -hw, d.L, hw)], cable), z0: d.rim - 0.1, z1: d.tail }); /* the tail: taller than the slot, so it is the stop */
  return out;
}
export function trayRails(d) { // the rails and the stop block, in the local frame, z from the case's own bottom (they print with the base floor)
  const T = TRAY, hw = d.Wd / 2, c = d.c, zf = d.floorZ, t0 = d.tw - 0.1, t1 = d.L + c, out = [], side = (y0, y1) => [rect(t0, y0, t1, y1), rect(t0, -y1, t1, -y0)];
  out.push({ polys: side(hw - T.CH - 3, hw + c), z0: zf - 0.1, z1: d.zb }); /* the feet the drawer rides on */
  for (let i = 0; i < Math.round(T.CH / 0.4); i++) { const inner = hw - (T.CH - (i + 1) * 0.4) + c; if (hw + c - inner < 0.8) break; out.push({ polys: side(inner, hw + c), z0: +(d.zb + i * 0.4 - (i ? 0.1 : 0)).toFixed(2), z1: +(d.zb + (i + 1) * 0.4).toFixed(2) }); } /* wedges that hold it straight, each step 0.4 mm in */
  const blk = [rect(t1, -hw - c, d.tEnd, hw + c)], top = d.zb + Math.min(d.rim + 2, d.tail - 1);
  out.push({ polys: blk, z0: zf - 0.1, z1: d.zb + T.FLOOR }); out.push({ polys: d.pad ? diff(blk, [rect(t1 - 1, -T.CABLE - 1, d.tEnd + 1, T.CABLE + 1)]) : blk, z0: d.zb + T.FLOOR - 0.1, z1: top }); /* the stop block the tail meets when it is pushed in; a gap for the cable */
  return out;
}
export function hatchDoor(z) {
  const R = RULE, t = z.tol, L = [], hw = z.hw, hh = z.hh, plate = z.door || [rect(-hw, -hh, hw, hh)], lt = z.top - z.dT; /* lt: how thick the lip is */
  if (z.kind === 'screw') { const hx = z.ear ? hw + z.ear / 2 : hw - (hw - z.sw) / 2, cs = (R.HOLE + R.FIT * 2) / 2; L.push({ polys: diff(plate, [circle(-hx, 0, cs, 24), circle(hx, 0, cs, 24)]), z0: 0, z1: z.dT }); return L; }
  L.push({ polys: plate, z0: 0, z1: z.dT });
  const ax = z.sw - t, aw = 1.2, ay = Math.min(6, z.sh - 2), za = z.dT + lt + t, zb = za + 1.2, lip = z.lw ? Math.min(0.9, z.lw - 0.3) : 0.9;
  L.push({ polys: [rect(-ax, -ay, -ax + aw, ay), rect(ax - aw, -ay, ax, ay)], z0: z.dT - 0.01, z1: za }); /* the arms overlap the plate 0.01 mm so they print as one */
  L.push({ polys: [rect(-ax - lip - t, -ay, -ax + aw, ay), rect(ax - aw, -ay, ax + lip + t, ay)], z0: za, z1: zb }); /* the latches catch the top of the ledge */
  return L;
}
// where the closing magnets sit: two bosses near the front wall
export function magnetSpots(out, hingeSide) {
  const R = RULE, innerWall = offset(out, -R.T), b = bbox(out), ins = R.T + R.MAG / 2 + 1.4;
  if (hingeSide === 'left' || hingeSide === 'right') {
    const x = hingeSide === 'left' ? b.x1 - ins : b.x0 + ins;
    return [b.y0 + b.h * 0.3, b.y0 + b.h * 0.7].map((y) => nearestInside(innerWall, [x, y])).filter(Boolean);
  }
  return [b.x0 + b.w * 0.3, b.x0 + b.w * 0.7].map((x) => nearestInside(innerWall, [x, b.y0 + ins])).filter(Boolean);
}
// ---------- mounting a printed part on the case ----------
// Screw: the same M3 fixing as the deck posts (a pilot hole the screw cuts its own thread in, R.PILOT, in a 6 mm boss), the part has a plate with a counterbored R.HOLE.
// Snap: a printed snap pin, the same idea as the deck snap clips: a split arrow goes through a square hole in the part's plate and the wall, its lips catch behind the wall.
export const MOUNT = { PT: 4, PIN: 5 };
export function mountSlot() { return MOUNT.PIN + 2 * (RULE.FIT + 0.2); } // the square hole for the pin: pin plus the clearance on each side
// the outside of the case at a mount: the wall point for back, left, right
export function wallAt(out, face, s) { const v = face === 'back' || face === 'front', b = bbox(out), q = inter(out, [v ? rect(s - 0.05, b.y0 - 1, s + 0.05, b.y1 + 1) : rect(b.x0 - 1, s - 0.05, b.x1 + 1, s + 0.05)]); if (!q.length) return null; const c = bbox(q); return face === 'back' ? [s, c.y1] : face === 'front' ? [s, c.y0] : face === 'left' ? [c.x0, s] : [c.x1, s]; }
// across the wall at a mount: from a mm inside the outer face to b mm outside it
export function mountRect(m, hw, a, b) { return m.face === 'back' ? rect(m.x - hw, m.y - a, m.x + hw, m.y + b) : m.face === 'front' ? rect(m.x - hw, m.y - b, m.x + hw, m.y + a) : m.face === 'left' ? rect(m.x - b, m.y - hw, m.x + a, m.y + hw) : rect(m.x - a, m.y - hw, m.x + b, m.y + hw); }
// the hole through a wall as height bands: a round hole is stacked from thin bands, the way it prints
export function mountBands(m) {
  if (m.type === 'snap') { const s = mountSlot(); return [{ z0: +(m.zc - s / 2).toFixed(3), z1: +(m.zc + s / 2).toFixed(3), hw: s / 2 }]; }
  const r = RULE.PILOT / 2 + RULE.FIT, n = Math.max(3, Math.ceil(2 * r / 0.4)), st = 2 * r / n, out = [];
  for (let i = 0; i < n; i++) { const z0 = m.zc - r + i * st, z1 = z0 + st, d = (z0 + z1) / 2 - m.zc; out.push({ z0: +z0.toFixed(3), z1: +z1.toFixed(3), hw: Math.sqrt(Math.max(0, r * r - d * d)) + 0.05 }); }
  return out;
}
// the part's side: a plate under the part (the part starts at x = 8), the counterbored M3 hole or the square pin hole at 0,0. wallT: how thick the case is where the pin goes through.
export function mountPlate(type, bw, bh, wallT, pitch, compact) { // pitch: a second hole that far along, for a part that needs two points so it cannot turn. compact: a small plate, 3.3 mm round the screw head
  const R = RULE, T = MOUNT.PT, hy = Math.max(7, bh / 2 + 2), plate = [rrect(compact ? -6.5 : -7, -hy, pitch ? pitch + 7 : compact ? 7 + bw : 9 + bw, hy, 3)], at = pitch ? [0, pitch] : [0];
  if (type === 'snap') {
    const s = mountSlot(), w = MOUNT.PIN / 2, y0 = 2, yb = y0 + T + wallT + 0.4, cw = w + 1.2;
    const pin = diff([[[-5, 0], [5, 0], [5, y0], [w, y0], [w, yb], [cw, yb + 0.6], [w * 0.6, yb + 4.5], [-w * 0.6, yb + 4.5], [-cw, yb + 0.6], [-w, yb], [-w, y0], [-5, y0]]], [rect(-0.7, yb - 3.5, 0.7, yb + 5)]);
    return { layers: [{ polys: diff(plate, at.map((x) => rect(x - s / 2, -s / 2, x + s / 2, s / 2))), z0: 0, z1: T }], pin: { polys: pin, h: MOUNT.PIN }, pins: at.length, hy };
  }
  if (type === 'wood') { /* a box you already have: a 3.4 mm hole for a #4 wood screw, countersunk to a 6 mm head on the outer face (90 degrees, in 4 steps) */
    const cs = 1.3, L = [{ polys: diff(plate, at.map((x) => circle(x, 0, 1.7 + R.FIT, 24))), z0: 0, z1: T - cs }];
    for (let i = 0; i < 4; i++) L.push({ polys: diff(plate, at.map((x) => circle(x, 0, 1.7 + R.FIT + (i + 1) * cs / 4, 32))), z0: T - cs + i * cs / 4, z1: T - cs + (i + 1) * cs / 4 });
    return { layers: L, pin: null, pins: 0, hy }; }
  return { layers: [{ polys: diff(plate, at.map((x) => circle(x, 0, R.HOLE / 2 + R.FIT, 24))), z0: 0, z1: T / 2 }, { polys: diff(plate, at.map((x) => circle(x, 0, 3.2 + R.FIT, 32))), z0: T / 2, z1: T }], pin: null, pins: 0, hy };
}
// An M3 screw into a wall: a square plug set into a window in the wall (0.1 mm into it on every side, so they merge), running through the wall into a 6.5 mm boss.
// The bore is an octagon, flat at the top so it bridges 1 mm, sized so its flats hold the pilot hole for an M3 plus the clearance.
const PLUG = 5;
export function boreOct(x, y) { const a = RULE.PILOT / 2 + RULE.FIT, cr = a / Math.cos(Math.PI / 8), o = []; for (let k = 0; k < 8; k++) { const t = Math.PI / 8 + k * Math.PI / 4; o.push([x + cr * Math.cos(t), y + cr * Math.sin(t)]); } return o; }
// The 15 minute fit swatch: a small plate as thick as the case wall with the case's own fits in it, cut with the same helpers and the same clearance:
// a magnet pocket in its boss (when the case has magnets), the octagonal M3 bore, the snap pin slot and one button opening from the build.
export function fitSwatch(o) {
  const R = RULE, T = R.T, items = [], gap = 3, cut = o.button ? cutShape(o.button, 0, 0, 0) : [], cb = cut.length ? bbox(cut) : null, mr = R.MAG / 2 + 1.6;
  if (o.magnets) items.push({ k: 'mag', w: 2 * mr }); items.push({ k: 'bore', w: 6 }, { k: 'slot', w: mountSlot() + 2 }); if (cb) items.push({ k: 'btn', w: cb.w });
  const W = Math.max(40, items.reduce((q, i) => q + i.w, 0) + gap * (items.length + 1)), H = Math.max(25, (cb ? cb.h : 0) + 10), cy = H / 2, holes = []; let x = gap, mag = null;
  items.forEach((i) => { const cx = x + i.w / 2; if (i.k === 'mag') mag = [cx, cy]; if (i.k === 'bore') holes.push(boreOct(cx, cy)); if (i.k === 'slot') { const s = mountSlot() / 2; holes.push(rect(cx - s, cy - s, cx + s, cy + s)); } if (i.k === 'btn') holes.push(...cutShape(o.button, cx - (cb.x0 + cb.x1) / 2, cy - (cb.y0 + cb.y1) / 2, 0)); x += i.w + gap; });
  const plate = diff([rrect(0, 0, W, H, 3)], holes.length ? union(holes) : []), layers = [];
  if (!mag) { layers.push({ polys: plate, z0: 0, z1: T }); return { layers, W, H }; }
  const top = Math.max(T, R.MAGD + 0.8), zp = top - R.MAGD, pocket = [circle(mag[0], mag[1], R.MAG / 2, 32)], boss = [circle(mag[0], mag[1], mr, 36)];
  layers.push({ polys: plate, z0: 0, z1: zp }, { polys: diff(plate, pocket), z0: zp, z1: T }, { polys: diff(boss, pocket), z0: T, z1: top }); /* the pocket is as deep as in the case: 0.8 mm floor under the magnet */
  return { layers, W, H };
}
export function plugGeos(p) {
  const R = RULE, geos = layerGeos([{ polys: diff([rect(-PLUG, -PLUG, PLUG, PLUG)], [boreOct(0, 0)]), z0: 0, z1: R.T + 6.5 }]);
  const n = p.face === 'back' ? [0, 1, 0] : p.face === 'front' ? [0, -1, 0] : p.face === 'left' ? [-1, 0, 0] : [1, 0, 0], Z = new THREE.Vector3(-n[0], -n[1], -n[2]), Y = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3().crossVectors(Y, Z);
  const M = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p.x, p.y, p.zc); geos.forEach((gg) => gg.applyMatrix4(M)); return geos;
}
function nearestInside(polys, p) { if (inside([circle(p[0], p[1], RULE.MAG / 2 + 1.6, 24)], offset(polys, 1.4))) return p; for (let s = 1; s < 30; s++) { const q = [p[0], p[1] + s]; if (inside([circle(q[0], q[1], RULE.MAG / 2 + 1.6, 24)], offset(polys, 1.4))) return q; } return null; }

// Knuckles: round barrels along the hinge edge that share one axis when the case is closed.
// set 'a' takes segments 1,3,5 and set 'b' takes 2,4. Pin = 1.75 mm filament through a 2.1 mm hole.
function knuckles(out, hinge, H, set) {
  const b = bbox(out), R = RULE, g = R.KR + 0.6, n = 5, gap = 0.4, list = [];
  const along = hinge.side === 'back' ? [b.x0 + 8, b.x1 - 8] : [b.y0 + 8, b.y1 - 8];
  const L = along[1] - along[0], seg = (L - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const mine = set === 'a' ? i % 2 === 0 : i % 2 === 1; if (!mine) continue;
    const s0 = along[0] + i * (seg + gap);
    list.push({ kind: 'knuckle', side: hinge.side, s0, s1: s0 + seg, edge: hinge.side === 'back' ? b.y1 : hinge.side === 'left' ? b.x0 : b.x1, g, r: R.KR, pin: R.PIN, zc: H });
  }
  return list;
}
// Knuckle cross section (in the plane across the hinge axis): barrel + bridge back to the wall, minus the pin hole.
function knuckleGeo(k) {
  const prof = union([circle(k.g, 0, k.r, 40), rect(-1.2, -k.r, k.g, k.r)]), sec = diff(prof, [circle(k.g, 0, k.pin / 2, 20)]);
  const geos = [];
  exPolys(sec).forEach((ex) => {
    const sh = toShape(ex);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: k.s1 - k.s0, bevelEnabled: false, curveSegments: 16 });
    // profile x = distance out from the hinge edge, profile y = height around the axis, extrude = along the edge
    const p = geo.getAttribute('position'), a = p.array;
    for (let i = 0; i < a.length; i += 3) {
      const u = a[i], v = a[i + 1], w = a[i + 2] + k.s0;
      if (k.side === 'back') { a[i] = w; a[i + 1] = k.edge + u; a[i + 2] = k.zc + v; }
      else if (k.side === 'left') { a[i] = k.edge - u; a[i + 1] = w; a[i + 2] = k.zc + v; }
      else { a[i] = k.edge + u; a[i + 1] = w; a[i + 2] = k.zc + v; }
    }
    // mirrored mapping flips the winding for 'left'
    if (k.side === 'right') flipWinding(geo); // that mapping mirrors, the other two only rotate
    p.needsUpdate = true; geos.push(geo);
  });
  return geos;
}
function flipWinding(geo) { const g = geo.index ? geo.toNonIndexed() : geo; const a = g.getAttribute('position').array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } if (g !== geo) { geo.setAttribute('position', g.getAttribute('position')); geo.setIndex(null); } }

// ---------- cutting into puzzle pieces ----------
// A seam is a straight line with dovetail tabs. dir: 'v' (up and down), 'h' (across), 'd' (diagonal).
export function seamHalf(origin, angle, L, style) {
  // left side of a seam running along local y through origin, as one polygon
  const BIG = 2000, line = [[0, -L]];
  if (style === 'dovetail') {
    const pitch = 34, a = 7, b = 11, d = 5; let k = 0;
    for (let c = -L + pitch / 2; c < L - pitch / 2; c += pitch) {
      const s = k++ % 2 ? 1 : -1;
      line.push([0, c - a / 2], [s * d, c - b / 2], [s * d, c + b / 2], [0, c + a / 2]);
    }
  }
  line.push([0, L]);
  const poly = [[-BIG, -L], ...line, [-BIG, L]];
  return rot(poly.map(([x, y]) => [x + origin[0], y + origin[1]]), angle, origin[0], origin[1]);
}
// Returns regions (polygon sets) that tile the footprint. n = seams.
export function pieceRegions(foot, dir, n, style) {
  const b = bbox(foot), BIG = [rect(b.x0 - 50, b.y0 - 50, b.x1 + 50, b.y1 + 50)], L = Math.hypot(b.w, b.h) + 60;
  let regions = [BIG];
  const cutAll = (origin, angle) => {
    const left = [seamHalf(origin, angle, L, style)], next = [];
    regions.forEach((r) => { const a = inter(r, left), c = diff(r, left); if (area(a) > 1) next.push(a); if (area(c) > 1) next.push(c); });
    regions = next;
  };
  if (dir === 'v' || dir === 'both') for (let i = 1; i <= n; i++) cutAll([b.x0 + b.w * i / (n + 1), (b.y0 + b.y1) / 2], 0);
  if (dir === 'h' || dir === 'both') for (let i = 1; i <= n; i++) cutAll([(b.x0 + b.x1) / 2, b.y0 + b.h * i / (n + 1)], Math.PI / 2);
  if (dir === 'd') { const c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], span = (b.w + b.h) / Math.SQRT2; for (let i = 1; i <= n; i++) { const t = -span / 2 + span * i / (n + 1); cutAll([c[0] + t / Math.SQRT2, c[1] - t / Math.SQRT2], Math.PI / 4); } }
  // a hair of room on every seam so the pieces slide together (0.15 mm total)
  return regions.map((r) => offset(r, -RULE.SEAM)).filter((r) => area(inter(r, foot)) > 4);
}
// Cut a half's layers into the regions. Knuckles go whole to the piece their middle sits in.
export function cutLayers(layers, extra, regions) {
  return regions.map((reg) => ({
    layers: layers.map((l) => ({ polys: inter(l.polys, reg), z0: l.z0, z1: l.z1, tag: l.tag })).filter((l) => l.polys.length),
    // a barrel that crosses a seam is cut there too, the filament pin still runs through both halves
    extra: (extra || []).map((k) => {
      // test along the barrel axis only, so two pieces never claim the same stretch
      const ax = k.side === 'back' ? k.edge + k.g : k.side === 'left' ? k.edge - k.g : k.edge + k.g, box = k.side === 'back' ? rect(k.s0, ax - 0.05, k.s1, ax + 0.05) : rect(ax - 0.05, k.s0, ax + 0.05, k.s1);
      const part = inter([box], reg); if (area(part) < 0.05) return null;
      const b = bbox(part), s0 = k.side === 'back' ? b.x0 : b.y0, s1 = k.side === 'back' ? b.x1 : b.y1;
      return s1 - s0 > 2 ? Object.assign({}, k, { s0, s1 }) : null;
    }).filter(Boolean),
    region: reg
  }));
}
export function pieceFoot(piece) { const all = []; piece.layers.forEach((l) => all.push(...l.polys)); return all.length ? bbox(all) : { w: 0, h: 0 }; }
export function fitsBed(f, bed) { const m = 4; return (f.w + m <= bed[0] && f.h + m <= bed[1]) || (f.h + m <= bed[0] && f.w + m <= bed[1]); }

// ---------- triangles ----------
function exPolys(polys) {
  const c = new CL.Clipper(), tree = new CL.PolyTree(); c.StrictlySimple = true; // no two rings may touch, or the triangles leave gaps
  c.AddPaths(CL.Clipper.CleanPolygons(polys.map(toC), 0.004 * SC), CL.PolyType.ptSubject, true);
  c.Execute(CL.ClipType.ctUnion, tree, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
  return CL.JS.PolyTreeToExPolygons(tree).map((e) => ({ outer: fromC(e.outer), holes: e.holes.map(fromC) }));
}
function toShape(ex) {
  const ccw = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s > 0; };
  const o = ccw(ex.outer) ? ex.outer : ex.outer.slice().reverse();
  const sh = new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)));
  ex.holes.forEach((h) => { const hh = ccw(h) ? h.slice().reverse() : h; sh.holes.push(new THREE.Path(hh.map(([x, y]) => new THREE.Vector2(x, y)))); });
  return sh;
}
// One closed shell from flat pieces that tile a face: the top and bottom from every piece's triangles, the walls only on edges no other
// triangle shares (the real outline and the real holes). Pieces side by side as separate shells slice wrong in slicers that nest outlines
// (Kiri:Moto reads some as holes); one shell with outward walls slices the same everywhere.
function shellOf(pieces, z0, z1) {
  const tris = [], K = (x, y) => x.toFixed(4) + ',' + y.toFixed(4), sn = (r) => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]);
  pieces = pieces.map((ex) => ({ outer: sn(ex.outer), holes: ex.holes.map(sn) }));
  { /* where one piece has a corner on another piece's edge, put that corner into the edge too: no T-junctions, so the pieces stitch into one shell */
    const C = 4, grid = new Map(), cell = (x, y) => Math.floor(x / C) + ':' + Math.floor(y / C), all = new Map();
    pieces.forEach((ex) => [ex.outer, ...ex.holes].forEach((r) => r.forEach((p) => { const k = K(p[0], p[1]); if (all.has(k)) return; all.set(k, p); const c = cell(p[0], p[1]); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(p); })));
    const fix = (r) => { const o = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; o.push(a); if (L2 < 1e-10) return; const on = [];
      for (let gx = Math.floor(Math.min(a[0], b[0]) / C); gx <= Math.floor(Math.max(a[0], b[0]) / C); gx++) for (let gy = Math.floor(Math.min(a[1], b[1]) / C); gy <= Math.floor(Math.max(a[1], b[1]) / C); gy++) (grid.get(gx + ':' + gy) || []).forEach((p) => {
        const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; if (t <= 1e-6 || t >= 1 - 1e-6) return; const ex = a[0] + t * dx - p[0], ey = a[1] + t * dy - p[1]; if (ex * ex + ey * ey < 4e-8) on.push([t, p]); });
      on.sort((u, w) => u[0] - w[0]).forEach(([, p]) => o.push(p)); }); return o; };
    pieces = pieces.map((ex) => ({ outer: fix(ex.outer), holes: ex.holes.map(fix) })); }
  pieces.forEach((ex) => { const o = ex.outer.map(([x, y]) => new THREE.Vector2(x, y)); if (THREE.ShapeUtils.isClockWise(o)) o.reverse();
    const hs = ex.holes.map((h) => { const v = h.map(([x, y]) => new THREE.Vector2(x, y)); if (!THREE.ShapeUtils.isClockWise(v)) v.reverse(); return v; }), pts = o.concat(...hs);
    THREE.ShapeUtils.triangulateShape(o, hs).forEach(([a, b, c]) => { const A = pts[a], B = pts[b], C = pts[c], s = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x); if (Math.abs(s) < 1e-9) return; tris.push(s > 0 ? [A, B, C] : [A, C, B]); }); });
  if (!tris.length) return null; const dir = new Set(); tris.forEach((t) => t.forEach((p, i) => { const q = t[(i + 1) % 3]; dir.add(K(p.x, p.y) + '>' + K(q.x, q.y)); }));
  const P = [], v = (p, z) => P.push(Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4, z); /* snapped, so pieces that meet share the very same corner */
  tris.forEach(([A, B, C]) => { v(A, z1); v(B, z1); v(C, z1); v(A, z0); v(C, z0); v(B, z0); /* top faces up, bottom faces down */
    [[A, B], [B, C], [C, A]].forEach(([a, b]) => { if (dir.has(K(b.x, b.y) + '>' + K(a.x, a.y))) return; /* inside the face: no wall */ v(a, z0); v(b, z0); v(b, z1); v(a, z0); v(b, z1); v(a, z1); }); }); /* a wall on the outline, facing out */
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return geo;
}
export function layerGeos(layers, extra) {
  const geos = [];
  layers.forEach((l) => {
    if (l.z1 - l.z0 < 0.01) return;
    const all = [];
    exPolys(l.polys).forEach((ex) => {
      // a face with lots of little holes (textures) is cut into 12 mm strips first: the triangulator gets every strip right
      if (ex.holes.length > 24) {
        // cut on a line through the middle of every hole, so no piece has a hole left: simple shapes always triangulate cleanly
        const b = bbox([ex.outer]), xs = [b.x0 - 1]; ex.holes.map((h) => { const hb = bbox([h]); return (hb.x0 + hb.x1) / 2; }).sort((p, q) => p - q).forEach((x) => { if (x - xs[xs.length - 1] > 0.4) xs.push(x); }); xs.push(b.x1 + 1);
        for (let i = 0; i < xs.length - 1; i++) exPolys(inter([ex.outer, ...ex.holes], [rect(xs[i], b.y0 - 1, xs[i + 1], b.y1 + 1)])).forEach((e) => { if (!e.holes.length) all.push(e); else { const bb = bbox([e.outer]), m = (bb.y0 + bb.y1) / 2; [[bb.y0 - 1, m], [m, bb.y1 + 1]].forEach(([y0, y1]) => all.push(...exPolys(inter([e.outer, ...e.holes], [rect(bb.x0 - 1, y0, bb.x1 + 1, y1)])))); } });
      }
      else all.push(ex);
    });
    if (l.tag === 'skel') { const sh = shellOf(all.filter((ex) => Math.abs(CL.Clipper.Area(toC(ex.outer))) >= 50), l.z0, l.z1); if (sh) geos.push(sh); return; } /* a frame: one closed shell, not strips side by side */
    all.forEach((ex) => {
      if (Math.abs(CL.Clipper.Area(toC(ex.outer))) < 50) return; // skip crumbs under 0.05 mm2
      const g = new THREE.ExtrudeGeometry(toShape(ex), { depth: l.z1 - l.z0, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, l.z0); geos.push(g);
    });
  });
  (extra || []).forEach((k) => { if (k.kind === 'knuckle') geos.push(...knuckleGeo(k)); });
  return geos;
}
export function trisOf(geos) {
  let n = 0; const parts = geos.map((g) => { const ng = g.index ? g.toNonIndexed() : g; const a = ng.getAttribute('position').array; n += a.length; return a; });
  const out = new Float32Array(n); let o = 0; parts.forEach((a) => { out.set(a, o); o += a.length; }); return out;
}
// Flip a half upside down (for the deck, which prints face down) and drop it to z = 0.
export function flipZ(tris, zTop) { let zmax = -1e9; for (let i = 2; i < tris.length; i += 3) zmax = Math.max(zmax, tris[i]); if (zTop != null) zmax = zTop; const o = new Float32Array(tris.length); for (let i = 0; i < tris.length; i += 3) { o[i] = tris[i]; o[i + 1] = -tris[i + 1]; o[i + 2] = zmax - tris[i + 2]; } return o; } // a half turn about x, so faces keep pointing out
export function dropZ(tris) { let z0 = 1e9; for (let i = 2; i < tris.length; i += 3) z0 = Math.min(z0, tris[i]); const o = new Float32Array(tris); for (let i = 2; i < o.length; i += 3) o[i] -= z0; return o; }
export function stl(tris, name) {
  const n = tris.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf), head = ('NOCIV Case Zero ' + name).slice(0, 80);
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true); let o = 84;
  for (let t = 0; t < n; t++) {
    const b = t * 9, a = [tris[b], tris[b + 1], tris[b + 2]], c = [tris[b + 3], tris[b + 4], tris[b + 5]], d = [tris[b + 6], tris[b + 7], tris[b + 8]];
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0]; const l = Math.hypot(nx, ny, nz) || 1;
    [nx / l, ny / l, nz / l, ...a, ...c, ...d].forEach((f) => { dv.setFloat32(o, f, true); o += 4; }); dv.setUint16(o, 0, true); o += 2;
  }
  return new Blob([buf], { type: 'model/stl' });
}
// printed extras
export function knobGeo() {
  const sh = new THREE.Shape(), n = 36, ro = 9, ri = 8.2;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = i === 0 || i === n ? ri - 1.2 : (i % 2 ? ri : ro); const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y); }
  const bore = new THREE.Path(); bore.absarc(0, 0, 3, 0, Math.PI * 2, true); sh.holes.push(bore);
  return new THREE.ExtrudeGeometry(sh, { depth: 12, bevelEnabled: false, curveSegments: 24 });
}
// a thumb stick as it really looks: a rubber gimbal dome on the deck, a narrow shaft, and a wide mushroom cap with a concave thumb dish (mm, revolved about +y, 0 = the deck)
export function thumbStickGeo() {
  const P = [[0, 0], [10.5, 0], [10.2, 1.4], [9, 2.8], [6.5, 3.8], [3.2, 4.4], [2.4, 4.8], [2.4, 10.4], [3.4, 11.2], [6.5, 11.9], [8.9, 12.6], [9.6, 13.6], [9.7, 15.4], [9.2, 16.4], [8.2, 16.7],
    [6.5, 16.2], [4.5, 15.7], [2.2, 15.4], [0, 15.3]].map(([r, h]) => new THREE.Vector2(r, h));
  return new THREE.LatheGeometry(P, 40);
}
export function dpadGeos() {
  // cross 32 mm, 9 mm tall, with a 1.2 mm lip under the deck so it cannot fall out, and a pivot nub in the middle
  const cross = union([rect(-16, -5.5, 16, 5.5), rect(-5.5, -16, 5.5, 16)]), lip = offset(cross, 1.6);
  return layerGeos([{ polys: lip, z0: 0, z1: 1.2 }, { polys: cross, z0: 1.2, z1: 9 }, { polys: [circle(0, 0, 1.5)], z0: -1.5, z1: 0 }]);
}
// 1:1 SVG of flat layers (wood templates, laser cutters)
export function svgOf(polys, title) {
  const b = bbox(polys), pad = 5, W = b.w + pad * 2, H = b.h + pad * 2;
  const d = polys.map((p) => 'M' + p.map(([x, y]) => (x - b.x0 + pad).toFixed(2) + ' ' + (b.y1 - y + pad).toFixed(2)).join('L') + 'Z').join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W.toFixed(2) + 'mm" height="' + H.toFixed(2) + 'mm" viewBox="0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2) + '">\n<!-- NOCIV Case Zero ' + title + '. Real size in mm. Print at 100 percent, or send to a laser cutter. Red = cut. -->\n<path d="' + d + '" fill="none" stroke="#ff0000" stroke-width="0.2" fill-rule="evenodd"/>\n<path d="M' + pad + ' ' + (H - 2) + 'h10" stroke="#000" stroke-width="0.4"/><text x="' + pad + '" y="' + (H - 2.6) + '" font-size="2.4" font-family="Arial">10 mm</text>\n</svg>';
}

// ---------- looks: logos, labels, textures (all flat layers, so they cut and split like the rest) ----------
// Trace a picture into polygons: every dark or solid pixel row becomes a strip, strips are joined, edges smoothed.
export function traceCanvas(cv, mmWide, invert) {
  // What counts as the logo: with a clear background, every solid pixel. Without one, every pixel that differs
  // from the background color (read from the picture's edges), so white on black, colored and photo logos all work.
  const max = 260, k = Math.min(1, max / Math.max(cv.width, cv.height)), w = Math.max(1, Math.round(cv.width * k)), h = Math.max(1, Math.round(cv.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, s = mmWide / w, strips = [], n = w * h, ink = new Uint8Array(n);
  let solid = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 128) solid++;
  if (solid > n * 0.02 && solid < n * 0.9) { for (let i = 0; i < n; i++) ink[i] = d[i * 4 + 3] > 128 ? 1 : 0; }
  else {
    const px = (i) => { const a = d[i * 4 + 3] / 255; return [d[i * 4] * a + 255 * (1 - a), d[i * 4 + 1] * a + 255 * (1 - a), d[i * 4 + 2] * a + 255 * (1 - a)]; };
    const edge = []; for (let x = 0; x < w; x++) { edge.push(px(x), px((h - 1) * w + x)); } for (let y = 0; y < h; y++) { edge.push(px(y * w), px(y * w + w - 1)); }
    const med = (j) => { const v = edge.map((e) => e[j]).sort((a, b) => a - b); return v[v.length >> 1]; }, bg = [med(0), med(1), med(2)];
    const dist = new Float32Array(n), hist = new Array(256).fill(0);
    for (let i = 0; i < n; i++) { const p = px(i); dist[i] = Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]); hist[Math.min(255, dist[i] * 255 / 442 | 0)]++; }
    // Otsu: the cut that best splits background from ink
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, thr = 40;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = t; } }
    const cut = Math.max(40, (thr + 0.5) * 442 / 255);
    for (let i = 0; i < n; i++) ink[i] = dist[i] > cut ? 1 : 0;
  }
  for (let y = 0; y < h; y++) {
    let run = -1;
    for (let x = 0; x <= w; x++) {
      let on = false;
      if (x < w) { const i = y * w + x; on = !!ink[i]; if (invert) on = !on && d[i * 4 + 3] > 20; }
      if (on && run < 0) run = x; if (!on && run >= 0) { strips.push(rect(run * s, (h - y - 1) * s, x * s, (h - y) * s)); run = -1; }
    }
  }
  if (!strips.length) return [];
  const u = union(strips), sm = offset(offset(u, -s * 0.35), s * 0.35);
  return sm.map((p) => p.map(([x, y]) => [x - mmWide / 2, y - h * s / 2])).filter((p) => Math.abs(CL.Clipper.Area(toC(p))) / SC / SC > 0.2);
}
export function textCanvas(txt, font) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 120; g.font = '900 ' + fs + 'px ' + (font || '-apple-system,Arial');
  c.width = Math.max(10, Math.ceil(g.measureText(txt).width) + 20); c.height = Math.round(fs * 1.25);
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = '900 ' + fs + 'px ' + (font || '-apple-system,Arial'); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(txt, c.width / 2, c.height / 2 + 4);
  // trim to the ink
  const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4] < 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return c; const t = document.createElement('canvas'); t.width = x1 - x0 + 3; t.height = y1 - y0 + 3; t.getContext('2d').fillStyle = '#fff'; t.getContext('2d').fillRect(0, 0, t.width, t.height); t.getContext('2d').drawImage(c, -x0 + 1, -y0 + 1); return t;
}
export function place(polys, x, y, scale, rotq) { const a = (rotq || 0) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return polys.map((p) => p.map(([u, v]) => [x + (u * c - v * s) * (scale || 1), y + (u * s + v * c) * (scale || 1)])); }
// Flat textures for a face. kind: grid, checks, diamond, hstripe, vstripe, dots, wood. sp = spacing in mm.
export function texture(kind, b, sp, seed) {
  const out = [], x0 = b.x0 - sp, x1 = b.x1 + sp, y0 = b.y0 - sp, y1 = b.y1 + sp, lw = Math.max(0.8, sp * 0.22);
  if (kind === 'grid' || kind === 'vstripe') for (let x = x0; x < x1; x += sp) out.push(rect(x, y0, x + (kind === 'grid' ? lw : sp / 2), y1));
  if (kind === 'grid' || kind === 'hstripe') for (let y = y0; y < y1; y += sp) out.push(rect(x0, y, x1, y + (kind === 'grid' ? lw : sp / 2)));
  if (kind === 'checks') { let j = 0; for (let y = y0; y < y1; y += sp, j++) { let i = 0; for (let x = x0; x < x1; x += sp, i++) if ((i + j) % 2 === 0) out.push(rect(x, y, x + sp, y + sp)); } }
  if (kind === 'dots') for (let y = y0; y < y1; y += sp) for (let x = x0 + (Math.round((y - y0) / sp) % 2) * sp / 2; x < x1; x += sp) out.push(circle(x, y, sp * 0.22, 14));
  if (kind === 'diamond') { // tread plate: long thin diamonds that alternate direction, like the metal sheet
    let j = 0; for (let y = y0; y < y1; y += sp, j++) { let i = 0; for (let x = x0; x < x1; x += sp, i++) { const cx = x + sp / 2, cy = y + sp / 2, L = sp * 0.42, W = sp * 0.11, a = ((i + j) % 2 ? 1 : -1) * Math.PI / 4; out.push(rot([[cx - L, cy], [cx, cy - W], [cx + L, cy], [cx, cy + W]], a, cx, cy)); } }
  }
  if (kind === 'wood') { // grain: wavy lines that drift and bunch, plus a couple of knots
    const r = (() => { let s = seed || 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    for (let y = y0; y < y1; y += sp * (0.6 + r() * 0.8)) {
      const amp = sp * (0.2 + r() * 0.5), f = (0.02 + r() * 0.03), ph = r() * 6, line = [];
      for (let x = x0; x <= x1; x += 1.5) line.push({ X: Math.round(x * SC), Y: Math.round((y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.25) * SC) });
      const co = new CL.ClipperOffset(2, 0.05 * SC), o = new CL.Paths(); co.AddPath(line, CL.JoinType.jtRound, CL.EndType.etOpenRound); co.Execute(o, (lw * 0.45) * SC); out.push(...o.map(fromC));
    }
  }
  return union(out);
}
// Ribs on the outside of a wall, walked along the outline. Returns polygons that sit on the outer face.
export function ribs(out, sp, depth, width, phase) {
  const ring = out.reduce((a, p) => (p.length > a.length ? p : a), out[0]), pts = [], segs = [];
  let L = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a, b, l, L]); L += l; }
  const ccw = CL.Clipper.Area(toC(ring)) > 0, res = [];
  for (let t = (phase || 0) + sp / 2; t < L; t += sp) {
    const s = segs.find((q) => t >= q[3] && t <= q[3] + q[2]); if (!s || s[2] < 0.01) continue;
    const u = (t - s[3]) / s[2], px = s[0][0] + (s[1][0] - s[0][0]) * u, py = s[0][1] + (s[1][1] - s[0][1]) * u;
    let tx = (s[1][0] - s[0][0]) / s[2], ty = (s[1][1] - s[0][1]) / s[2], nx = ccw ? ty : -ty, ny = ccw ? -tx : tx;
    const hw = width / 2, a = [px - tx * hw - nx * 0.4, py - ty * hw - ny * 0.4], b = [px + tx * hw - nx * 0.4, py + ty * hw - ny * 0.4];
    res.push([a, b, [b[0] + nx * (depth + 0.4), b[1] + ny * (depth + 0.4)], [a[0] + nx * (depth + 0.4), a[1] + ny * (depth + 0.4)]]);
    void pts;
  }
  return union(res);
}

// ---------- G-code for flat pieces (panels, skeleton tests): Marlin, PLA, 0.2 mm layers ----------
// The pieces are stacks of flat layers, so each print layer is just the outline at that height: no overhangs, no supports.
// 2 perimeters, a 5 line brim on the first layer, 3 solid layers top and bottom, 20 percent lines between (or solid all through).
function hatch(polys, sp, deg) { // straight lines across the polygons, every sp mm, at deg degrees: the even-odd rule, so holes stay empty
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), R = ([x, y]) => [x * c + y * s, -x * s + y * c], B = ([x, y]) => [x * c - y * s, x * s + y * c];
  const E = []; polys.forEach((p) => p.forEach((q, i) => { E.push([R(q), R(p[(i + 1) % p.length])]); }));
  let y0 = 1e9, y1 = -1e9; E.forEach(([p, q]) => { y0 = Math.min(y0, p[1], q[1]); y1 = Math.max(y1, p[1], q[1]); });
  const out = []; let k = 0;
  for (let y = y0 + sp / 2; y < y1; y += sp, k++) {
    const xs = []; E.forEach(([p, q]) => { if ((p[1] <= y && q[1] > y) || (q[1] <= y && p[1] > y)) xs.push(p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); });
    xs.sort((u, v) => u - v); const row = [];
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.3) row.push([B([xs[i], y]), B([xs[i + 1], y])]);
    if (k % 2) row.reverse().forEach((sg) => out.push([sg[1], sg[0]])); else row.forEach((sg) => out.push(sg)); /* back and forth: short moves between lines */
  }
  return out;
}
export function gcodeOf(piece, o) {
  const w = 0.45, fil = Math.PI * 0.875 * 0.875, L = piece.layers.filter((l) => l.polys && l.polys.length);
  if (!L.length) return null; const top = Math.max(...L.map((l) => l.z1)), lh = o.lh || 0.28, n = Math.max(1, Math.round(top / lh)), brimN = 5; /* every Z step is exactly lh (0.28 mm), the same number the header prints */
  const b = bbox([].concat(...L.map((l) => l.polys))), BW = o.bed[0], BD = o.bed[1], need = brimN * w + w;
  if (b.w + 2 * need > BW - 2 || b.h + 2 * need > BD - 2) return { error: 'bigger than the ' + BW + ' x ' + BD + ' mm bed' };
  const dx = BW / 2 - (b.x0 + b.x1) / 2, dy = BD / 2 - (b.y0 + b.y1) / 2, G = [], f = (v) => (Math.round(v * 1000) / 1000).toString();
  let cx = null, cy = null, fil_mm = 0, sec = 0; /* sec: the print time, move by move */
  const travel = (x, y) => { const X = x + dx, Y = y + dy, far = cx != null && Math.hypot(X - cx, Y - cy) > 2; if (far) G.push('G1 E-5 F2400'); G.push('G0 X' + f(X) + ' Y' + f(Y) + ' F7200'); if (far) G.push('G1 E5 F2400'); if (cx != null) sec += Math.hypot(X - cx, Y - cy) / 120 + (far ? 0.25 : 0); cx = X; cy = Y; };
  const ext = (x, y, F) => { const X = x + dx, Y = y + dy, e = Math.hypot(X - cx, Y - cy) * w * lh / fil; if (e < 1e-5) return; fil_mm += e; sec += Math.hypot(X - cx, Y - cy) / (F / 60); G.push('G1 X' + f(X) + ' Y' + f(Y) + ' E' + e.toFixed(5) + ' F' + F); cx = X; cy = Y; };
  const loop = (p, F) => { if (p.length < 3) return; travel(p[0][0], p[0][1]); for (let i = 1; i <= p.length; i++) ext(p[i % p.length][0], p[i % p.length][1], F); };
  const left = b.x0 + dx - need, primeOk = left > 6; /* the prime line runs up the left edge, only when the piece leaves room for it */
  G.push('; NOCIV Case Zero: ' + (o.name || 'piece') + '. ' + (o.printer || 'Marlin printer') + ', ' + BW + ' x ' + BD + ' mm bed, PLA, ' + lh.toFixed(2) + ' mm layers, 2 perimeters, brim, ' + (o.solid ? 'solid' : '20% lines') + '.',
    '; Check the first layer: the brim should stick flat. Made in the browser, no slicer needed for flat pieces.',
    'M140 S60', 'M104 S200', 'G90', 'M83', 'G28', 'M190 S60', 'M109 S200', 'M106 S0', 'G92 E0'); const head = G.length;
  if (primeOk) G.push('G0 X2 Y20 Z0.3 F5000', 'G1 X2 Y' + f(Math.min(BD - 20, 200)) + ' E' + (Math.min(BD - 40, 180) * 0.05).toFixed(3) + ' F1500', 'G0 X2.5 Y' + f(Math.min(BD - 20, 200)) + ' F5000', 'G1 X2.5 Y20 E' + (Math.min(BD - 40, 180) * 0.05).toFixed(3) + ' F1500', 'G1 E-2 F2400', 'G0 Z1 F600');
  for (let i = 0; i < n; i++) {
    const zm = Math.min((i + 0.5) * lh, top - 1e-6), cut = union([].concat(...L.filter((l) => l.z0 <= zm && zm < l.z1).map((l) => l.polys)));
    if (!cut.length) continue;
    G.push(';LAYER:' + i, 'G0 Z' + f((i + 1) * lh) + ' F600'); if (i === 1) G.push('M106 S255'); if (i === 0 && primeOk) G.push('G1 E2 F2400');
    const Fp = i === 0 ? 1800 : 3600, Fi = Fp; /* 60 mm/s, the first layer at 30 */
    if (i === 0) { const shell = union(exPolys(cut).map((e) => e.outer)); for (let k = brimN; k >= 1; k--) offset(shell, w / 2 + k * w).forEach((p) => loop(p, Fp)); } /* the brim: round the outside only, never inside a hole, from the outside in, ending against the piece */
    offset(cut, -1.5 * w).forEach((p) => loop(p, Fp)); offset(cut, -w / 2).forEach((p) => loop(p, Fp)); /* a 1.6 mm rib is just these two lines: no infill */ /* inner perimeter, then the outer one */
    const solid = o.solid || i < 3 || i >= n - 3, fill = offset(cut, -1.85 * w);
    if (fill.length) { const parts = exPolys(fill), used = parts.map(() => false); /* one region at a time, nearest first: short travel, few retracts */
      for (let r = 0; r < parts.length; r++) { let bi = -1, bd = 1e18; parts.forEach((e, j) => { if (used[j]) return; const q = e.outer[0], d = cx == null ? 0 : (q[0] + dx - cx) ** 2 + (q[1] + dy - cy) ** 2; if (d < bd) { bd = d; bi = j; } }); used[bi] = true;
        hatch([parts[bi].outer, ...parts[bi].holes], solid ? w : w / 0.2, i % 2 ? -45 : 45).forEach(([p, q]) => { travel(p[0], p[1]); ext(q[0], q[1], Fi); }); } }
  }
  G.push(';END', 'M104 S0', 'M140 S0', 'G91', 'G1 E-2 F2700', 'G1 Z10 F600', 'G90', 'G28 X0', 'M106 S0', 'M84');
  sec += n * 0.6 + 20; /* layer changes, prime and park */
  G.splice(2, 0, ';FLAVOR:Marlin', ';TIME:' + Math.round(sec), ';LAYER_COUNT:' + n, ';Filament used: ' + (fil_mm / 1000).toFixed(3) + 'm', ';Layer height: ' + lh.toFixed(2)); void head; /* the printer screen reads these for its time and progress */
  return { text: G.join('\n') + '\n', layers: n, filament: fil_mm, grams: fil_mm * fil / 1000 * 1.24, sec };
}

// ---------- Printable Caps for 6x6 mm tactile switches (3.1 x 3.1 mm + tol stem socket) ----------
export function calcKeycapLayers(tol) {
  const c = tol > 0 ? +tol : 0.2, s = (3.1 + c) / 2, st = 3.1;
  const top = [rrect(0, 0, 12, 12, 1.8)], skirt = diff(top, [rrect(1.4, 1.4, 10.6, 10.6, 1)]);
  const stem = diff([rrect(6 - st, 6 - st, 6 + st, 6 + st, 0.8)], [rect(6 - s, 6 - s, 6 + s, 6 + s)]);
  return [{ polys: top, z0: 0, z1: 1.4 }, { polys: union(skirt.concat(stem)), z0: 1.4, z1: 6.5 }];
}
export function arcadePlungerSets(d, tol) {
  const c = tol > 0 ? +tol : 0.2, D = d === 24 ? 23.4 : 15.4, r = D / 2, s = (3.1 + c) / 2, st = 3.1;
  const cap = [circle(0, 0, r, 48)], rim = diff(cap, [circle(0, 0, r - 1.5, 48)]);
  const stem = diff([rrect(-st, -st, st, st, 0.8)], [rect(-s, -s, s, s)]);
  const bezel = diff([circle(0, 0, r + 2.2, 48)], [circle(0, 0, r + c * 0.75, 48)]);
  return [
    { layers: [{ polys: cap, z0: 0, z1: 1.6 }, { polys: union(rim.concat(stem)), z0: 1.6, z1: 7.0 }] },
    { layers: [{ polys: bezel, z0: 0, z1: 3.0 }] }
  ];
}