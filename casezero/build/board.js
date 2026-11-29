// Case Zero carrier board ("Clean it"). One flat two-layer board the Pico solders onto, with labelled pads under every part.
// Input: where the brain and the parts sit, and the pin plan. Output: routed copper, a self-check, and factory files (Gerber + drill) in a zip.
// No outside libraries. Everything is in mm, x right, y up, seen from above (the same frame as the builder).
//
// Rules this file keeps, so a board factory can make it without questions:
//   pads and tracks sit on a 1.27 mm grid (half of the 2.54 mm pin pitch). Tracks only run along the grid, never diagonally.
//   pad 1.6 mm with a 1.0 mm hole, track 0.4 mm, via 1.2 mm with a 0.6 mm hole. Smallest gap anywhere: 0.27 mm (factories ask for 0.13 to 0.2).
//   check() measures every piece of copper against every other one again, without the grid, and follows every connection end to end.
//   If one connection cannot be made or one check fails, no files are written.

export const BR = { P: 1.27, PAD: 1.6, DRILL: 1.0, TRACK: 0.4, VIA: 1.2, VDRILL: 0.6, MOUNT: 2.2, CLR: 0.2, EDGE: 1.1, SILK: 0.15, TH: 1.6 };
const PICO_L = ['GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND', 'GP6', 'GP7', 'GP8', 'GP9', 'GND', 'GP10', 'GP11', 'GP12', 'GP13', 'GND', 'GP14', 'GP15'];
const PICO_R = ['VBUS', 'VSYS', 'GND', '3V3_EN', '3V3', 'ADC_VREF', 'GP28', 'AGND', 'GP27', 'GP26', 'RUN', 'GP22', 'GND', 'GP21', 'GP20', 'GP19', 'GP18', 'GND', 'GP17', 'GP16'];
// a brain on two rows of 2.54 mm pins. L[i] sits across from R[i]; half = half the row spacing (0.6 in rows: 7.62); hw, hh = half the board outline. All land on the 1.27 mm grid.
const PICO_DIP = { L: PICO_L, R: PICO_R, half: 8.89, hw: 25.5, hh: 10.5, tag: 'PICO' };
export function dipOf(B, key, w, h) { if (!B || key === 'pico') return PICO_DIP; const n = Math.max(B.left.length, B.right.length), half = 7.62;
  return { L: B.left, R: B.right, half, hw: Math.max((w || n * 2.54 + 2) / 2, (n - 1) * 1.27 + 1.6), hh: Math.max((h || 18) / 2, half + 1.6), tag: ({ nano: 'NANO', promicro: 'PROMICRO', c3: 'ESP32C3' })[key] || 'BRAIN' }; }

// ---------- small geometry ----------
const rotv = (x, y, r) => { r = ((r % 4) + 4) % 4; return r === 0 ? [x, y] : r === 1 ? [-y, x] : r === 2 ? [-x, -y] : [y, -x]; }; // quarter turns, counter clockwise
function pip(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function dPS(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function edgeDist(poly, x, y) { let m = 1e9; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) m = Math.min(m, dPS(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1])); return m; }
function dSS(a, b) { // shortest distance between two segments [x1,y1,x2,y2]
  const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = cross(b[0], b[1], b[2], b[3], a[0], a[1]), d2 = cross(b[0], b[1], b[2], b[3], a[2], a[3]), d3 = cross(a[0], a[1], a[2], a[3], b[0], b[1]), d4 = cross(a[0], a[1], a[2], a[3], b[2], b[3]);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(dPS(a[0], a[1], b[0], b[1], b[2], b[3]), dPS(a[2], a[3], b[0], b[1], b[2], b[3]), dPS(b[0], b[1], a[0], a[1], a[2], a[3]), dPS(b[2], b[3], a[0], a[1], a[2], a[3]));
}

// ---------- stroke letters for the print on the board (4 wide, 6 tall) ----------
const O_ = [[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]], P_ = [[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]];
const FONT = {
  A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 2], [4, 2]]], B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], D: [[[0, 0], [0, 6], [2, 6], [4, 4], [4, 2], [2, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]], F: [[[0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 3], [2, 3]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]], J: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]], K: [[[0, 0], [0, 6]], [[4, 6], [0, 3], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]], M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]], O: [O_], P: [P_],
  Q: [O_, [[2, 2], [4, 0]]], R: [P_, [[2, 3], [4, 0]]], S: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1, 0], [2, 3], [3, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]], Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  0: [O_, [[0, 1], [4, 5]]], 1: [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]], 2: [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]]],
  3: [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]], 4: [[[3, 0], [3, 6], [0, 2], [4, 2]]],
  5: [[[4, 6], [0, 6], [0, 3], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]], 6: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]]],
  7: [[[0, 6], [4, 6], [1, 0]]], 8: [[[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
  9: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3], [4, 3]]],
  '+': [[[2, 1], [2, 5]], [[0, 3], [4, 3]]], '-': [[[0, 3], [4, 3]]], '.': [[[2, 0], [2, 0.6]]], '/': [[[0, 0], [4, 6]]], ' ': []
};
// text as line pieces. (x, y) = bottom left of the first letter. up: 0 reads left to right, 1 reads bottom to top. mirror: for the back of the board.
export function textStrokes(str, x, y, h, up, mirror) {
  const u = h / 6, out = []; let pen = 0;
  String(str).toUpperCase().split('').forEach((ch) => {
    (FONT[ch] || []).forEach((line) => { for (let i = 1; i < line.length; i++) {
      const p = (q) => { let lx = pen + q[0] * u; const ly = q[1] * u; if (mirror) lx = -lx; return up ? [x - ly, y + lx] : [x + lx, y + ly]; };
      const a = p(line[i - 1]), b = p(line[i]); out.push([a[0], a[1], b[0], b[1]]);
    } });
    pen += 5.6 * u;
  });
  return out;
}
export const textLen = (str, h) => Math.max(0, String(str).length * 5.6 - 1.6) * h / 6;

// ---------- Production (Slim All-in-One): the brain is built into the board ----------
// ESP32-S3-WROOM-1-N8 module (flash and crystal inside) + USB-C receptacle + AMS1117-3.3 LDO + decoupling + BOOT / RESET buttons, all surface mount.
// Pad sizes and spots copy the KiCad library footprints: RF_Module:ESP32-S3-WROOM-1, Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12,
// Package_TO_SOT_SMD:SOT-223-3_TabPin2, Button_Switch_SMD:SW_SPST_TL3342, Capacitor_SMD / Resistor_SMD 0805. KiCad numbers are y-down; kc() turns them y-up.
// Every pad gets a short 0.2 mm stub to a free point on the 1.27 mm grid (its anchor); the grid router joins the anchors. check() then measures the real pads and stubs.
export const S3_PIN = ['GND', '3V3', 'EN', 'IO4', 'IO5', 'IO6', 'IO7', 'IO15', 'IO16', 'IO17', 'IO18', 'IO8', 'IO19', 'IO20', 'IO3', 'IO46', 'IO9', 'IO10', 'IO11', 'IO12', 'IO13', 'IO14', 'IO21', 'IO47', 'IO48', 'IO45', 'IO0', 'IO35', 'IO36', 'IO37', 'IO38', 'IO39', 'IO40', 'IO41', 'IO42', 'RXD0', 'TXD0', 'IO2', 'IO1', 'GND'];
export const S3_ADC = ['IO1', 'IO2', 'IO4', 'IO5', 'IO6', 'IO7', 'IO8', 'IO9', 'IO10']; /* ADC1: works with Wi-Fi on */
export const S3_FREE = S3_ADC.concat(['IO11', 'IO12', 'IO13', 'IO14', 'IO15', 'IO16', 'IO17', 'IO18', 'IO21', 'IO38', 'IO39', 'IO40', 'IO41', 'IO42', 'IO47', 'IO48', 'IO35', 'IO36', 'IO37']); /* no strapping (0 3 45 46), USB (19 20) or UART0 pins */
const STUB = 0.2, ANCH = 0.5, MV = 0.6, MVD = 0.3, USB_EDGE = 24.9; /* the board edge sits 0.5 mm behind the USB-C mouth */
export const CORE_PARTS = { /* BOM rows: comment, footprint, MPN, LCSC (only where the number is the well known one), note */
  U1: ['ESP32-S3-WROOM-1-N8', 'RF_Module:ESP32-S3-WROOM-1', 'ESP32-S3-WROOM-1-N8', '', 'MCU module, Wi-Fi + BLE, 8 MB flash. Antenna end at the board edge'],
  J1: ['USB-C receptacle 16P', 'Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12', 'TYPE-C-31-M-12', 'C165948', 'Power + USB data (D+ IO20, D- IO19)'],
  U2: ['AMS1117-3.3', 'Package_TO_SOT_SMD:SOT-223-3_TabPin2', 'AMS1117-3.3', 'C6186', '3.3 V LDO, 1 A'],
  C1: ['10uF', 'Capacitor_SMD:C_0805_2012Metric', 'CL21A106KAYNNNE', '', 'LDO input'], C2: ['10uF', 'Capacitor_SMD:C_0805_2012Metric', 'CL21A106KAYNNNE', '', 'LDO output'],
  C3: ['100nF', 'Capacitor_SMD:C_0805_2012Metric', 'CL21B104KBCNNNC', '', 'Module decoupling'], C4: ['1uF', 'Capacitor_SMD:C_0805_2012Metric', 'CL21B105KBFNNNE', '', 'EN delay'],
  R1: ['5.1k', 'Resistor_SMD:R_0805_2012Metric', '0805W8F5101T5E', '', 'USB-C CC1 to GND'], R2: ['5.1k', 'Resistor_SMD:R_0805_2012Metric', '0805W8F5101T5E', '', 'USB-C CC2 to GND'],
  R3: ['10k', 'Resistor_SMD:R_0805_2012Metric', '0805W8F1002T5E', '', 'EN pull-up'],
  SW1: ['BOOT', 'Button_Switch_SMD:SW_SPST_TL3342', 'TL3342F160QG', '', 'Hold while plugging in USB to flash'], SW2: ['RESET', 'Button_Switch_SMD:SW_SPST_TL3342', 'TL3342F160QG', '', 'Restarts the board']
};
const R0805 = (n1, n2) => [[-0.9125, 0, 1.025, 1.4, n1, [-1, 0]], [0.9125, 0, 1.025, 1.4, n2, [1, 0]]];
const TACT = (n1, n2) => [[-3.15, -1.9, 1.7, 1, n1, [-1, 0]], [3.15, -1.9, 1.7, 1, n1, [1, 0]], [-3.15, 1.9, 1.7, 1, n2, [-1, 0]], [3.15, 1.9, 1.7, 1, n2, [1, 0]]];
// the core, in its own frame: USB mouth at -x (like a Pico's USB end), antenna at +x. at: centre, q: quarter turns of the KiCad footprint. pad: [x, y, w, h, net, outward (KiCad frame), drill slot [w, h]]
function coreList(pin) {
  const U1 = []; for (let n = 1; n <= 40; n++) { const k = n <= 14 ? [-8.75, -5.26 + (n - 1) * 1.27, 1.5, 0.9, [-1, 0]] : n <= 26 ? [-6.985 + (n - 15) * 1.27, 12.5, 0.9, 1.5, [0, 1]] : [8.75, 11.25 - (n - 27) * 1.27, 1.5, 0.9, [1, 0]];
    const nm = S3_PIN[n - 1], net = nm === 'GND' ? 'GND' : nm === '3V3' ? 'V3' : nm === 'EN' ? 'EN' : nm === 'IO0' ? 'BOOT' : nm === 'IO19' ? 'USB_DM' : nm === 'IO20' ? 'USB_DP' : pin[nm] || null; U1.push([k[0], k[1], k[2], k[3], net, k[4], null, nm]); }
  /* USB-C: a hand-made fan. Each signal pad runs straight back, then out to its own grid point 1.27 mm apart (x -13.97 in the core frame). Rear shell legs join the GND pads. */
  const J1 = [[-3.25, 'GND', .6, 6.35], [-2.45, 'V5', .6, 5.08], [-1.75, null, .3], [-1.25, 'CC1', .3, 3.81], [-0.75, 'USB_DM', .3, 2.54], [-0.25, 'USB_DP', .3, 1.27], [0.25, 'USB_DM', .3, null], [0.75, 'USB_DP', .3, -1.27], [1.25, null, .3], [1.75, 'CC2', .3, -2.54], [2.45, 'V5', .6, -3.81], [3.25, 'GND', .6, -5.08]]
    .map(([x, n, w, a], i) => [x, -4.045, w, 1.45, n, [0, -1], null, ['GND', 'VBUS', 'SBU2', 'CC1', 'D-', 'D+', 'D-', 'D+', 'SBU1', 'CC2', 'VBUS', 'GND'][i], a == null ? null : [-13.97, a]]);
  J1[6][10] = [[-15.9, -0.18], [-15.0, 1.86]]; /* D- A7 dives under D+ through two 0.3 mm vias and joins D- B7's stub: the pair never crosses on top */
  [-4.32, 4.32].forEach((x) => { J1.push([x, -3.13, 1, 2.1, 'GND', [Math.sign(x), 0], [0.6, 1.7], 'SH', null, x < 0 ? 0 : 11], [x, 1.05, 1, 1.6, null, [Math.sign(x), 0], [0.6, 1.2], 'SH']); });
  return [
    { ref: 'U1', at: [12.7, 0], q: 3, pads: U1, body: [-9.9, -12.75, 9.9, 13.6], label: 'ESP32-S3' },
    { ref: 'J1', at: [-21.75, 0], q: 3, pads: J1, npth: [[-2.89, -2.6, 0.65], [2.89, -2.6, 0.65]], body: [-4.47, -3.65, 4.47, 3.65], label: 'USB-C' },
    { ref: 'U2', at: [-6.5, -10], q: 0, pads: [[-3.15, -2.3, 2, 1.5, 'GND', [-1, 0]], [-3.15, 0, 2, 1.5, 'V3', [-1, 0]], [-3.15, 2.3, 2, 1.5, 'V5', [-1, 0]], [3.15, 0, 2, 3.8, 'V3', [1, 0]]], body: [-1.75, -3.25, 1.75, 3.25], label: '3V3' },
    { ref: 'C1', at: [-10.8, 6.35], q: 0, pads: R0805('V5', 'GND') }, { ref: 'C2', at: [-6.5, -14.5], q: 0, pads: R0805('V3', 'GND') }, { ref: 'C3', at: [16.5, 15.3], q: 0, pads: R0805('V3', 'GND') },
    { ref: 'R1', at: [-10.8, 3.81], q: 0, pads: R0805('CC1', 'GND') }, { ref: 'R2', at: [-10.8, -2.54], q: 0, pads: R0805('CC2', 'GND') },
    { ref: 'R3', at: [8, 15.3], q: 0, pads: R0805('V3', 'EN') }, { ref: 'C4', at: [11.5, 15.3], q: 0, pads: R0805('EN', 'GND') },
    { ref: 'SW1', at: [-5.5, 0.5], q: 1, pads: TACT('BOOT', 'GND'), body: [-2.6, -2.6, 2.6, 2.6], label: 'BOOT' }, { ref: 'SW2', at: [1.5, 16.9], q: 0, pads: TACT('EN', 'GND'), body: [-2.6, -2.6, 2.6, 2.6], label: 'RST' }
  ];
}
// which module pin each of your signals gets: ADC signals on ADC1 pins, then the free pin nearest the part
export function corePins(core, want, bad, spread) { // want: [{ net, x, y, adc }]; bad: pins that boxed a signal in last time
  const pin = {}, taken = {}, errs = [], cs = coreList({}), U = cs[0], at = (nm) => { const n = S3_PIN.indexOf(nm) + 1, p = U.pads[n - 1], q = rotv(p[0], -p[1], U.q), w = rotv(U.at[0] + q[0], U.at[1] + q[1], core.r || 0); return [core.x + w[0], core.y + w[1]]; };
  want.slice().sort((a, b) => (b.adc ? 1 : 0) - (a.adc ? 1 : 0)).forEach((s) => { let best = null, bd = 1e9; (s.adc ? S3_ADC : S3_FREE).forEach((nm) => { if (taken[nm]) return; const p = at(nm), d = Math.hypot(p[0] - s.x, p[1] - s.y) + 30 * ((bad || {})[nm] || 0) + (nm === 'IO4' || nm === 'IO5' ? 12 : 0) + (spread || 0) * ((taken[S3_PIN[S3_PIN.indexOf(nm) - 1]] ? 1 : 0) + (taken[S3_PIN[S3_PIN.indexOf(nm) + 1]] ? 1 : 0)); /* spread: keep busy pins apart */ /* IO4 / IO5 sit beside EN and 3V3: use them last */ if (d < bd) { bd = d; best = nm; } });
    if (!best) errs.push('The module has no free ' + (s.adc ? 'analog (ADC1) ' : '') + 'pin left for ' + s.net + '.'); else { taken[best] = 1; pin[best] = s.net; } });
  return { pin, errs, map: Object.keys(pin).map((k) => [pin[k], k]) };
}
// make a Production board, moving a signal to another module pin when its first pick gets boxed in
// boxed in at the normal settings: route again with the antenna keep-out stopped 15 mm past the module (Espressif's clearance), signals spread over every other module pin, and a congestion cost
export const RELAX = [null, { tail: 15, spread: 10, hk: 2 }, { tail: 15, spread: 10, hk: 1 }, { tail: 6, spread: 20, hk: 2 }];
export function coreBoard(spec, want) {
  let first = null;
  for (const rx of RELAX) { const b = coreTry(Object.assign({}, spec, { relax: rx }), want, rx ? rx.spread : 0); if (b.ok) { if (rx) b.relaxed = rx; return b; } if (!first) first = b; if (!/Could not connect/.test(b.errors && b.errors[0] || '')) return b; }
  return first;
}
function coreTry(spec, want, spread) {
  const bad = {}; let b = null; spec.core = Object.assign({}, spec.core);
  for (let t = 0; t < 5; t++) { const cp = corePins(spec.core, want, bad, spread); if (cp.errs.length) return { ok: false, errors: cp.errs };
    spec.core.pin = cp.pin; b = makeBoard(spec); if (b.ok) return b;
    const m = /Could not connect (\S+) to/.exec(b.errors[0] || ''), pn = m && (Object.keys(cp.pin).find((k) => cp.pin[k] === m[1]) || /* a net of the brain itself got boxed in: move a signal off the busy EN / 3V3 side */
      ['IO4', 'IO5', 'IO6', 'IO7', 'IO15', 'IO16', 'IO17', 'IO18', 'IO8'].find((k) => cp.pin[k] && !bad[k])); if (!pn) return b; bad[pn] = (bad[pn] || 0) + 1; }
  return b;
}
// the core in board millimetres: pads (with outward direction), plain holes, keep-out boxes, silk, part centres
function coreGeom(core, pin) {
  const r = core.r || 0, B = (x, y) => { const q = rotv(x, y, r); return [core.x + q[0], core.y + q[1]]; }, sw = (w, h, t) => (t % 2 ? [h, w] : [w, h]);
  const out = { pads: [], holes: [], parts: [], silk: [] };
  coreList(pin).forEach((c) => {
    const L = (x, y) => { const q = rotv(x, -y, c.q); return B(c.at[0] + q[0], c.at[1] + q[1]); }, ctr = B(c.at[0], c.at[1]);
    out.parts.push({ ref: c.ref, x: ctr[0], y: ctr[1], rot: ((c.q + r) % 4) * 90 });
    const mine = c.pads.map((p) => { const [x, y] = L(p[0], p[1]), [w, h] = sw(p[2], p[3], c.q + r), o0 = rotv(p[5][0], -p[5][1], c.q), o = rotv(o0[0], o0[1], r);
      return { x, y, w, h, net: p[4], o, ref: c.ref, label: p[7] || '', slot: p[6] ? sw(p[6][0], p[6][1], c.q + r) : null, an: p[8] ? B(p[8][0], p[8][1]) : null, link: p[9], bridge: p[10] ? p[10].map((q) => B(q[0], q[1])) : null }; });
    mine.forEach((p) => { if (p.link != null) p.link = mine[p.link]; out.pads.push(p); });
    (c.npth || []).forEach((h) => { const [x, y] = L(h[0], h[1]); out.holes.push({ x, y, d: h[2] }); });
    if (c.body) { const b = c.body, cs = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => L(x, y)); for (let i = 0; i < 4; i++) out.silk.push([cs[i][0], cs[i][1], cs[(i + 1) % 4][0], cs[(i + 1) % 4][1]]); }
  });
  return out;
}
// a pad as a capsule (the Gerber pads are obround, so this is exact): [x1, y1, x2, y2], radius
const capsule = (p) => { const r = Math.min(p.w, p.h) / 2, a = (Math.max(p.w, p.h) - 2 * r) / 2; return p.w >= p.h ? [[p.x - a, p.y, p.x + a, p.y], r] : [[p.x, p.y - a, p.x, p.y + a], r]; };

// ---------- the board ----------
// spec: { keepin: [[x,y],...] one polygon the board must stay inside, posts: [{x,y,r}] round keep-outs (case screw posts),
//   pico: {x,y,r}  (r = quarter turns; r 0 means the USB plug points to -x),
//   zones: [{x0,y0,x1,y1}] no pads here (battery and charger lie on the board), groups: [{ title, x, y, pads: [{ label, net }] }],
//   diode: true to add BAT+ / GND pads and a diode D1 into VSYS, finalize(rect) -> list of closed outlines (outer first), name,
//   core: { x, y, r, v3, v5, pin: { IO4: 'GP2', ... } } builds the brain into the board (Production) instead of a plug-in brain on two rows of pins, mountD: screw hole size }
export function makeBoard(spec) {
  const RX = Object.assign({ tail: 1e9, hk: 0 }, spec.relax || {}); /* relax: tail = how far past the module the antenna keep-out runs (mm), hk = congestion cost added where the last failed pass laid copper */
  const P = BR.P, keep = spec.keepin, errors = [], warnings = [];
  if (!keep || keep.length < 3) return { ok: false, errors: ['No room for a board in this body.'] };
  // grid lined up with the Pico pins
  const pp = spec.pico, picoPads = [], BD = spec.brd || PICO_DIP, nL = BD.L.length, nT = nL + BD.R.length, x0p = -(nL - 1) * 1.27;
  const fl = pp.flip ? -1 : 1; /* flip: the brain sits on the back of the board, so its two rows trade places */
  if (!spec.core) BD.L.forEach((n, i) => { const [dx, dy] = rotv(x0p + i * 2.54, -BD.half * fl, pp.r || 0); picoPads.push({ name: n, pin: i + 1, x: pp.x + dx, y: pp.y + dy }); });
  if (!spec.core) BD.R.forEach((n, j) => { const [dx, dy] = rotv(x0p + j * 2.54, BD.half * fl, pp.r || 0); picoPads.push({ name: n, pin: nT - j, x: pp.x + dx, y: pp.y + dy }); });
  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; keep.forEach(([x, y]) => { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); });
  const g0 = picoPads[0] || pp, ox = g0.x - Math.floor((g0.x - bx0) / P) * P, oy = g0.y - Math.floor((g0.y - by0) / P) * P; /* the grid lines up with the brain's pins, or the built-in brain's centre */
  const nx = Math.floor((bx1 - ox) / P) + 1, ny = Math.floor((by1 - oy) / P) + 1, N = nx * ny;
  if (nx < 8 || ny < 8) return { ok: false, errors: ['This body is too small for a board.'] };
  const X = (i) => ox + i * P, Y = (j) => oy + j * P, I = (x) => Math.round((x - ox) / P), J = (y) => Math.round((y - oy) / P), id = (i, j) => j * nx + i;
  const posts = spec.posts || [];
  const okCell = new Uint8Array(N); // copper may sit here
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = X(i), y = Y(j); if (!pip(keep, x, y) || edgeDist(keep, x, y) < BR.EDGE) continue; if (posts.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + BR.EDGE)) continue; okCell[id(i, j)] = 1; }
  // owner of every cell on both layers: 0 free, -1 closed, n = net number. kind: 1 track, 2 pad, 3 via.
  const own = [new Int16Array(N), new Int16Array(N)], kind = [new Uint8Array(N), new Uint8Array(N)];
  const C = spec.core, loc = (x, y) => rotv(x - pp.x, y - pp.y, -(pp.r || 0)); /* a point in the built-in brain's own frame: USB mouth at -x */
  if (C) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (loc(X(i), Y(j))[0] < -(USB_EDGE - BR.EDGE)) okCell[id(i, j)] = 0; /* nothing past the USB-C mouth: that side of the board ends there */
  for (let k = 0; k < N; k++) if (!okCell[k]) { own[0][k] = -1; own[1][k] = -1; }
  const nets = [null], netId = {}, net = (name) => { if (!netId[name]) { netId[name] = nets.length; nets.push({ name, pads: [], pre: [] }); } return netId[name]; };
  const pads = []; // { x, y, i, j, net, label, group }
  const padAt = new Int32Array(N).fill(-1);
  const addPad = (i, j, netName, label, group) => { const k = id(i, j), n = netName ? net(netName) : 0; pads.push({ x: X(i), y: Y(j), i, j, net: n, label: label || '', group }); padAt[k] = pads.length - 1; own[0][k] = own[1][k] = n || -1; kind[0][k] = kind[1][k] = 2; if (n) nets[n].pads.push(k); return k; };
  // which nets the parts use
  const used = {}; (spec.groups || []).forEach((g) => g.pads.forEach((p) => { used[p.net] = 1; })); (spec.fixed || []).forEach((f) => { if (f.net) used[f.net] = 1; }); if (spec.diode) { used[spec.diodeNet || 'VSYS'] = 1; used.GND = 1; }
  // 1. the Pico
  for (const q of picoPads) { const i = I(q.x), j = J(q.y); if (i < 0 || j < 0 || i >= nx || j >= ny || !okCell[id(i, j)]) return { ok: false, errors: ['The brain sits too close to a wall or a corner post for the board to reach all its pins. Move it in a little in DESIGN -> 2. Parts.'] }; }
  const gndSeeds = [];
  picoPads.forEach((q) => { const nm = q.name === 'GND' ? 'GND' : used[q.name] ? q.name : null; const k = addPad(I(q.x), J(q.y), nm, q.name, 'pico'); if (q.name === 'GND') gndSeeds.push(k); });
  if (netId.GND) nets[netId.GND].pre = gndSeeds; // the Pico joins all its GND pins inside itself
  const [phx, phy] = C ? rotv(25.9, 19.8, pp.r || 0) : rotv(BD.hw, BD.hh, pp.r || 0), prx = Math.abs(phx) + (C ? 0 : 3.6), pry = Math.abs(phy) + (C ? 0 : 3.6); /* pad rows keep clear of the Pico, with room for their names */
  const inPico = (x, y) => Math.abs(x - pp.x) < prx && Math.abs(y - pp.y) < pry, inZone = (x, y) => (spec.zones || []).some((z) => x > z.x0 - 1 && x < z.x1 + 1 && y > z.y0 - 1 && y < z.y1 + 1);
  // 1b. pads that must sit at an exact spot (a keyboard switch, its diode). They have to land on the grid.
  const noVia = new Uint8Array(N), holes = (spec.holes || []).slice(), CG = C ? coreGeom(C, C.pin || {}) : null;
  if (CG) CG.holes.forEach((h) => holes.push(h)); /* the USB-C's two locating pegs */
  for (const f of (spec.fixed || [])) {
    const i = I(f.x), j = J(f.y);
    if (i < 0 || j < 0 || i >= nx || j >= ny || Math.abs(X(i) - f.x) > 0.01 || Math.abs(Y(j) - f.y) > 0.01 || !okCell[id(i, j)] || kind[0][id(i, j)] === 2) return { ok: false, errors: ['A part does not line up with the board grid at ' + f.x.toFixed(2) + ', ' + f.y.toFixed(2) + '.'] };
    const k = addPad(i, j, f.net, f.label, 'fixed'), pd = pads[pads.length - 1]; pd.d = f.d || BR.PAD; pd.drill = f.drill || BR.DRILL; void k;
    if (pd.d > 1.7) { // a wide pad: the four cells beside it may only carry its own net, and no via may sit on its corners
      const n = pd.net || -1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return; const q = id(ii, jj); if (kind[0][q] === 2) return; if (own[0][q] === 0) { own[0][q] = own[1][q] = n; } else if (own[0][q] !== n) { own[0][q] = own[1][q] = -1; } });
      [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b]) => { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) noVia[id(ii, jj)] = 1; });
    }
  }
  // plain holes with no copper (the peg under a switch, a screw): copper keeps away
  holes.forEach((h) => { const rr = h.d / 2 + 0.9; for (let j = Math.max(0, J(h.y - rr) - 1); j <= Math.min(ny - 1, J(h.y + rr) + 1); j++) for (let i = Math.max(0, I(h.x - rr) - 1); i <= Math.min(nx - 1, I(h.x + rr) + 1); i++) if (Math.hypot(X(i) - h.x, Y(j) - h.y) < rr) { const k = id(i, j); if (kind[0][k] !== 2) { own[0][k] = own[1][k] = -1; } } });
  // 1c. the built-in brain: its real pads, then a short stub from each to a free grid point (its anchor) that the router joins up
  const stubs = [], corePads = [], isAnch = new Uint8Array(N), mvias = [];
  if (CG) {
    const nm = (n) => (n === 'V3' ? C.v3 : n === 'V5' ? C.v5 : n), feats = [], anchors = [];
    CG.pads.forEach((q) => { const n = q.net ? net(nm(q.net)) : 0, pd = { x: q.x, y: q.y, i: -1, j: -1, net: n, label: q.label, group: 'core', ref: q.ref, w: q.w, h: q.h, o: q.o, smd: !q.slot, sh: !!q.slot, slot: q.slot, an: q.an, link: q.link, bridge: q.bridge }; pads.push(pd); corePads.push(pd); feats.push({ cap: capsule(pd), net: n, both: pd.sh }); });
    const mark = (cap, n, both, lay) => { const [s, rr] = cap, R = rr + BR.VIA / 2 + BR.CLR + 0.05;
      for (let j = Math.max(0, J(Math.min(s[1], s[3]) - R) - 1); j <= Math.min(ny - 1, J(Math.max(s[1], s[3]) + R) + 1); j++) for (let i = Math.max(0, I(Math.min(s[0], s[2]) - R) - 1); i <= Math.min(nx - 1, I(Math.max(s[0], s[2]) + R) + 1); i++) {
        const k = id(i, j), d = dPS(X(i), Y(j), s[0], s[1], s[2], s[3]) - rr;
        if (d < BR.TRACK / 2 + BR.CLR + 0.03) (lay || (both ? [0, 1] : [0])).forEach((l) => { if (kind[l][k] === 2) return; own[l][k] = n && (own[l][k] === 0 || own[l][k] === n) ? n : -1; });
        if (d < BR.VIA / 2 + BR.CLR + 0.03) noVia[k] = 1; } };
    feats.forEach((f) => mark(f.cap, f.net, f.both));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = id(i, j), [lx, ly] = loc(X(i), Y(j));
      if (lx > -0.3 && lx < 25.7 && Math.abs(ly) < 8.1 && kind[0][k] !== 2) own[0][k] = -1; /* no top copper under the module */
      if (lx > 18.2 && lx < 25.7 + RX.tail && Math.abs(ly) < 14.5) { own[0][k] = own[1][k] = -1; noVia[k] = 1; } } /* the antenna keeps clear of copper on both sides */
    const clear = (sg, w, n) => feats.every((f) => (f.net && f.net === n) || dSS(sg, f.cap[0]) - f.cap[1] - w >= BR.CLR + 0.01) && stubs.every((t) => t.net === n || dSS(sg, [t.x1, t.y1, t.x2, t.y2]) - STUB / 2 - w >= BR.CLR + 0.01) &&
      anchors.every((a) => a.net === n || dPS(a.x, a.y, sg[0], sg[1], sg[2], sg[3]) - ANCH / 2 - w >= BR.CLR + 0.01) && holes.every((h) => dPS(h.x, h.y, sg[0], sg[1], sg[2], sg[3]) - h.d / 2 - w >= 0.3) &&
      mvias.every((v) => v.net === n || dPS(v.x, v.y, sg[0], sg[1], sg[2], sg[3]) - MV / 2 - w >= BR.CLR + 0.01);
    const order = corePads.filter((p) => p.net).sort((a, b) => (a.ref === 'J1' ? 0 : 1) - (b.ref === 'J1' ? 0 : 1));
    for (const p of order) {
      if (p.link) { const t = p.link; stubs.push({ x1: p.x, y1: p.y, x2: t.x, y2: t.y, net: p.net }); mark([[p.x, p.y, t.x, t.y], STUB / 2], p.net, false); continue; } /* a shell leg joins its GND pad */
      const hl = (p.o[0] ? p.w : p.h) / 2, ex = p.x + p.o[0] * (hl + 0.3), ey = p.y + p.o[1] * (hl + 0.3), cand = [];
      if (p.bridge) { const [v1, v2] = p.bridge, tops = [[p.x, p.y, ex, ey], [ex, ey, v1[0], v1[1]]];
        if (!tops.every((sg) => clear(sg, STUB / 2, p.net)) || ![v1, v2].every((v) => clear([v[0], v[1], v[0], v[1]], MV / 2, p.net))) { errors.push('The USB-C data pair does not fit. Not built.'); break; }
        tops.forEach((sg) => { stubs.push({ x1: sg[0], y1: sg[1], x2: sg[2], y2: sg[3], net: p.net, l: 0 }); mark([sg, STUB / 2], p.net, false); });
        stubs.push({ x1: v1[0], y1: v1[1], x2: v2[0], y2: v2[1], net: p.net, l: 1 }); mark([[v1[0], v1[1], v2[0], v2[1]], STUB / 2], p.net, false, [1]);
        [v1, v2].forEach((v) => { mvias.push({ x: v[0], y: v[1], net: p.net }); mark([[v[0], v[1], v[0], v[1]], MV / 2], p.net, true); }); continue; }
      for (let j = Math.max(0, J(ey - 3.3)); j <= Math.min(ny - 1, J(ey + 3.3)); j++) for (let i = Math.max(0, I(ex - 3.3)); i <= Math.min(nx - 1, I(ex + 3.3)); i++) {
        const k = id(i, j), ax = X(i), ay = Y(j); if (!okCell[k] || kind[0][k] === 2 || !(own[0][k] === 0 || own[0][k] === p.net)) continue;
        if (p.an ? Math.hypot(ax - p.an[0], ay - p.an[1]) > 0.01 : (ax - ex) * p.o[0] + (ay - ey) * p.o[1] < -0.2) continue; cand.push([Math.hypot(ax - ex, ay - ey), i, j]); }
      cand.sort((a, b) => a[0] - b[0]); let done = false;
      for (const [, i, j] of cand) { const ax = X(i), ay = Y(j), s1 = [p.x, p.y, ex, ey], s2 = [ex, ey, ax, ay];
        if (!clear(s1, STUB / 2, p.net) || !clear(s2, STUB / 2, p.net) || !clear([ax, ay, ax, ay], ANCH / 2, p.net)) continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return false; const q = id(ii, jj); return kind[0][q] !== 2 && (own[0][q] === 0 || own[0][q] === p.net); })) continue;
        [s1, s2].forEach((sg) => { stubs.push({ x1: sg[0], y1: sg[1], x2: sg[2], y2: sg[3], net: p.net }); mark([sg, STUB / 2], p.net, false); });
        anchors.push({ x: ax, y: ay, net: p.net }); const ob = own[1][id(i, j)], k = addPad(i, j, null, p.ref, 'anchor'), a = pads[pads.length - 1];
        a.net = p.net; own[0][k] = p.net; nets[p.net].pads.push(k); own[1][k] = ob; kind[1][k] = 0; isAnch[k] = 1; /* top only: the bottom layer may pass under it */ a.anchor = true; a.d = ANCH; mark([[ax, ay, ax, ay], ANCH / 2], p.net, false); done = true; break; }
      if (!done) { errors.push('The built-in brain could not reach pad ' + p.ref + ' ' + (p.label || '') + '. Give it a little more room in DESIGN -> 2. Parts.'); break; }
    }
    if (errors.length) return { ok: false, errors };
  }
  // 2. pad rows under the parts
  const nearPad = (i, j) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; if (kind[0][id(ii, jj)] === 2) return true; } return false; };
  const freeForPad = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && okCell[id(i, j)] && own[0][id(i, j)] === 0 && !nearPad(i, j) && !inPico(X(i), Y(j)) && !inZone(X(i), Y(j));
  const rows = []; // placed rows, for the print
  const placeRow = (g, cellsOf) => { // cellsOf(i, j, vertical) -> [[i, j], ...] for a row that starts at i, j
    const ci = I(g.x), cj = J(g.y), n = g.pads.length; let best = null;
    for (let rad = 0; rad < Math.max(nx, ny) && !best; rad++) for (let b = -rad; b <= rad && !best; b++) for (let a = -rad; a <= rad && !best; a++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== rad) continue;
      for (const v of [0, 1]) { const span = cellsOf(0, 0, v), last = span[span.length - 1], i0 = ci + a - Math.round(last[0] / 2), j0 = cj + b - Math.round(last[1] / 2), cells = cellsOf(i0, j0, v); if (cells.every(([i, j]) => freeForPad(i, j))) { best = { cells, v }; break; } }
    }
    if (!best) { errors.push('No room on the board for the pads of ' + g.title + '.'); return; }
    best.cells.forEach(([i, j], m) => addPad(i, j, g.pads[m].net, g.pads[m].label, g));
    rows.push({ g, cells: best.cells, v: best.v }); void n;
  };
  (spec.groups || []).slice().sort((a, b) => b.pads.length - a.pads.length).forEach((g) => placeRow(g, (i, j, v) => g.pads.map((_, m) => (v ? [i, j + m * 2] : [i + m * 2, j]))));
  let diode = null;
  if (spec.diode) { // BAT+ and GND pads, then D1 (pads 10.16 mm apart) into VSYS. The stripe end of the diode goes to VSYS.
    const vs = picoPads.find((q) => q.name === 'VSYS') || pp, g = { title: 'BATTERY IN', x: vs.x, y: vs.y, pads: [{ label: 'BAT+', net: 'BAT' }, { label: 'GND', net: 'GND' }, { label: 'D1', net: 'BAT' }, { label: 'D1K', net: spec.diodeNet || 'VSYS' }], isDiode: true };
    const off = [0, 2, 4, 12]; placeRow(g, (i, j, v) => off.map((o) => (v ? [i, j + o] : [i + o, j])));
    diode = rows.find((r) => r.g === g) || null;
  }
  if (errors.length) return { ok: false, errors };
  // 3. four screw holes (M2) near the corners of what is on the board
  let cx0 = 1e9, cy0 = 1e9, cx1 = -1e9, cy1 = -1e9; pads.filter((p) => p.group !== 'core' && !p.anchor || !C).forEach((p) => { cx0 = Math.min(cx0, p.x); cy0 = Math.min(cy0, p.y); cx1 = Math.max(cx1, p.x); cy1 = Math.max(cy1, p.y); });
  (spec.zones || []).forEach((z) => { cx0 = Math.min(cx0, z.x0); cy0 = Math.min(cy0, z.y0); cx1 = Math.max(cx1, z.x1); cy1 = Math.max(cy1, z.y1); });
  if (C) { const L = [[-23.4, -16], [25.4, 19.8]].map(([a, b]) => { const q = rotv(a, b, pp.r || 0); return [pp.x + q[0], pp.y + q[1]]; }); cx0 = Math.min(cx0, L[0][0], L[1][0]); cx1 = Math.max(cx1, L[0][0], L[1][0]); cy0 = Math.min(cy0, L[0][1], L[1][1]); cy1 = Math.max(cy1, L[0][1], L[1][1]); }
  const mountD = spec.mountD || BR.MOUNT, mounts = [], MK = 3.4; // keep copper this far from a screw
  const mountOk = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= ny) return false; const x = X(i), y = Y(j); if (!pip(keep, x, y) || edgeDist(keep, x, y) < 3 || posts.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 4.5) /* a mounting hole keeps 3.4 mm of board from a case-post notch */ || inPico(x, y) || inZone(x, y)) return false; if (C) { const [lx, ly] = loc(x, y); if (lx < -(USB_EDGE - 4.2) || (lx > 17 && Math.abs(ly) < 17)) return false; } if (pads.some((p) => Math.hypot(p.x - x, p.y - y) < MK + 0.9)) return false; return !mounts.some((m) => Math.hypot(m.x - x, m.y - y) < 20); };
  [[cx0 - 4, cy0 - 4], [cx1 + 4, cy1 + 4], [cx1 + 4, cy0 - 4], [cx0 - 4, cy1 + 4]].forEach(([tx, ty]) => { let best = null, bd = 1e9; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const d = Math.hypot(X(i) - tx, Y(j) - ty); if (d < bd && mountOk(i, j)) { bd = d; best = [i, j]; } } if (best) mounts.push({ x: X(best[0]), y: Y(best[1]) }); });
  if (spec.noMounts) mounts.length = 0;
  if (!spec.noMounts && mounts.length < 3) return { ok: false, errors: ['No room for the screws that hold the board. Make the body a little bigger.'] };
  mounts.forEach((m) => { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (Math.hypot(X(i) - m.x, Y(j) - m.y) < MK) { const k = id(i, j); if (kind[0][k] !== 2) { own[0][k] = own[1][k] = -1; } } });

  // 4. route. Dijkstra on the grid, two layers. Top likes to run left-right, bottom up-down, so they stay out of each other's way.
  const snapOwn = () => [own[0].slice(), own[1].slice(), kind[0].slice(), kind[1].slice()], restore = (s) => { own[0].set(s[0]); own[1].set(s[1]); kind[0].set(s[2]); kind[1].set(s[3]); };
  const base = snapOwn(), padNear = new Uint8Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (kind[0][id(i, j)] === 2) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) padNear[id(ii, jj)] = 1; });
  const viaOk = (k, n) => { if (noVia[k]) return false; const i = k % nx, j = (k / nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const q = id(ii, jj); for (let l = 0; l < 2; l++) if ((kind[l][q] === 2 || kind[l][q] === 3) && own[l][q] !== n && !isAnch[q]) return false; /* a 0.5 mm anchor leaves room for a via beside it */ } return true; };
  const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
  function routeNet(n, segs, vias) {
    const T = nets[n].pads.slice(); if (!T.length) return true;
    const conn = [new Uint8Array(N), new Uint8Array(N)], pre = nets[n].pre || [];
    const seed = pre.length ? pre : [T[0]]; seed.forEach((k) => { conn[0][k] = 1; if (kind[1][k] >= 2) conn[1][k] = 1; }); /* an anchor is on top only */
    const first = seed[0], todo = T.filter((k) => !conn[0][k]).sort((a, b) => (Math.abs(a % nx - first % nx) + Math.abs(((a / nx) | 0) - ((first / nx) | 0))) - (Math.abs(b % nx - first % nx) + Math.abs(((b / nx) | 0) - ((first / nx) | 0))));
    const dist = new Float64Array(2 * N), prev = new Int32Array(2 * N); /* Float64: a rounded Float32 cost can look cheaper than itself and loop the walk back */
    for (const t of todo) {
      dist.fill(1e9); prev.fill(-1); const heap = []; // small binary heap of [cost, node]
      const push = (c, v) => { heap.push([c, v]); let q = heap.length - 1; while (q > 0) { const p = (q - 1) >> 1; if (heap[p][0] <= heap[q][0]) break; const s = heap[p]; heap[p] = heap[q]; heap[q] = s; q = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let q = 0; for (;;) { const a = 2 * q + 1, b = a + 1; let m = q; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === q) break; const s = heap[m]; heap[m] = heap[q]; heap[q] = s; q = m; } } return top; };
      dist[t] = 0; push(0, t); if (kind[1][t] >= 2) { dist[N + t] = 0; push(0, N + t); } /* an anchor starts on top only */ let hit = -1;
      while (heap.length) {
        const [c, v] = pop(); if (c > dist[v]) continue; const l = v >= N ? 1 : 0, k = v - l * N;
        if (conn[l][k]) { hit = v; break; }
        const i = k % nx, j = (k / nx) | 0;
        for (let d = 0; d < 4; d++) { const ii = i + DX[d], jj = j + DY[d]; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const q = id(ii, jj), o = own[l][q]; if (o !== 0 && o !== n) continue;
          const w = c + 1 + ((l === 0) === (d < 2) ? 0 : 0.35) + (padNear[q] && o === 0 ? 0.4 : 0) + hist[l * N + q]; if (w < dist[l * N + q]) { dist[l * N + q] = w; prev[l * N + q] = v; push(w, l * N + q); } }
        const ol = 1 - l, oo = own[ol][k]; // change layer: free at our own pads and vias, a new via anywhere else it fits
        if (oo === 0 || oo === n) { const mine = (kind[l][k] === 2 || kind[l][k] === 3) && own[l][k] === n && kind[ol][k] >= 2; /* through-hole pads and vias join both layers; an anchor needs a via */ if (mine || (own[l][k] === 0 || own[l][k] === n) && kind[ol][k] !== 2 && viaOk(k, n)) { const w = c + (mine ? 0 : 12); if (w < dist[ol * N + k]) { dist[ol * N + k] = w; prev[ol * N + k] = v; push(w, ol * N + k); } } }
      }
      if (hit < 0) return false;
      for (let v = hit; v !== -1; v = prev[v]) { // walk back to the pad, laying copper
        const l = v >= N ? 1 : 0, k = v - l * N, p = prev[v]; conn[l][k] = 1;
        if (own[l][k] === 0) { own[l][k] = n; kind[l][k] = 1; }
        if (p !== -1) { const pl = p >= N ? 1 : 0, pk = p - pl * N;
          if (pk === k) { if (!(kind[0][k] >= 2 && kind[1][k] >= 2)) { kind[0][k] = kind[1][k] = 3; own[0][k] = own[1][k] = n; vias.push({ k, net: n }); } conn[0][k] = conn[1][k] = 1; }
          else segs.push({ l, a: k, b: pk, net: n }); }
      }
      if (kind[0][t] === 2) { conn[0][t] = 1; if (kind[1][t] >= 2) conn[1][t] = 1; }
    }
    return true;
  }
  const span = (n) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; nets[n].pads.concat(nets[n].pre || []).forEach((k) => { a = Math.min(a, k % nx); c = Math.max(c, k % nx); b = Math.min(b, (k / nx) | 0); d = Math.max(d, (k / nx) | 0); }); return c - a + d - b; };
  let order = []; for (let n = 1; n < nets.length; n++) order.push(n);
  const rank = (n) => (nets[n].name === 'GND' ? 2e6 : nets[n].name === '3V3' || nets[n].name === 'VBUS' ? 1e6 : 0) + span(n);
  order.sort((a, b) => rank(a) - rank(b));
  let segs = [], vias = [], failed = null; const hist = new Float32Array(2 * N);
  for (let attempt = 0; attempt < 30; attempt++) {
    restore(base); segs = []; vias = []; failed = null;
    for (const n of order) if (!routeNet(n, segs, vias)) { failed = n; break; }
    if (failed == null) break;
    order = [failed].concat(order.filter((n) => n !== failed)); // the one that got boxed in goes first next time
    if (RX.hk) for (let l = 0; l < 2; l++) for (let k = 0; k < N; k++) if (kind[l][k] === 1 || kind[l][k] === 3) hist[l * N + k] += RX.hk; /* spread the next pass away from crowded copper */
  }
  if (failed != null) return { ok: false, errors: ['Could not connect ' + (nets[failed].name === 'GND' ? 'ground' : nets[failed].name) + ' to every part. Spread the parts out a little, or make the body bigger, and try again.'] };

  // 5. real geometry
  const cellXY = (k) => [X(k % nx), Y((k / nx) | 0)];
  const tracks = segs.map((s) => { const a = cellXY(s.a), b = cellXY(s.b); return { l: s.l, net: s.net, x1: a[0], y1: a[1], x2: b[0], y2: b[1] }; });
  const viaList = vias.map((v) => { const p = cellXY(v.k); return { x: p[0], y: p[1], net: v.net }; });
  // board edge: only as big as what is on it
  let ex0 = 1e9, ey0 = 1e9, ex1 = -1e9, ey1 = -1e9; const grow = (x, y, r) => { ex0 = Math.min(ex0, x - r); ey0 = Math.min(ey0, y - r); ex1 = Math.max(ex1, x + r); ey1 = Math.max(ey1, y + r); };
  const MG = C ? 3.5 : 5; /* Production packs the edge in tighter: 3.5 mm round everything */
  pads.forEach((p) => grow(p.x, p.y, p.group === 'core' ? Math.max(p.w, p.h) / 2 + 1 : MG)); viaList.forEach((v) => grow(v.x, v.y, MG)); tracks.forEach((t) => { grow(t.x1, t.y1, MG); grow(t.x2, t.y2, MG); }); mounts.forEach((m) => grow(m.x, m.y, MG));
  if (C) { const d = rotv(-1, 0, pp.r || 0); if (d[0] < -0.5) ex0 = pp.x - USB_EDGE; else if (d[0] > 0.5) ex1 = pp.x + USB_EDGE; else if (d[1] < -0.5) ey0 = pp.y - USB_EDGE; else ey1 = pp.y + USB_EDGE; } /* the USB-C side ends at its mouth */ /* 5 mm of board round everything on it */ (spec.zones || []).forEach((z) => { grow(z.x0, z.y0, 1); grow(z.x1, z.y1, 1); });
  const edges = spec.finalize ? spec.finalize({ x0: ex0, y0: ey0, x1: ex1, y1: ey1 }) : [[[ex0, ey0], [ex1, ey0], [ex1, ey1], [ex0, ey1]]];
  if (!edges || !edges.length) return { ok: false, errors: ['The board outline came out empty.'] };
  let ax0 = 1e9, ay0 = 1e9, ax1 = -1e9, ay1 = -1e9; edges[0].forEach(([x, y]) => { ax0 = Math.min(ax0, x); ay0 = Math.min(ay0, y); ax1 = Math.max(ax1, x); ay1 = Math.max(ay1, y); });

  // the print: labels, the Pico outline, the diode
  const silk = [], silkB = [];
  const line = (a, b, c, d) => silk.push([a, b, c, d]), box = (x0, y0, x1, y1) => { line(x0, y0, x1, y0); line(x1, y0, x1, y1); line(x1, y1, x0, y1); line(x0, y1, x0, y0); };
  rows.forEach(({ g, cells, v }) => {
    const pts = cells.map(([i, j]) => [X(i), Y(j)]), a = pts[0], b = pts[pts.length - 1];
    if (v) { box(a[0] - 1.25, a[1] - 1.25, a[0] + 1.25, b[1] + 1.25); pts.forEach((p, m) => { const t = g.pads[m].label; if (t && !(g.isDiode && m > 1)) textStrokes(t, p[0] + 1.75, p[1] - 0.5, 1.0, 0).forEach((s) => silk.push(s)); }); textStrokes(g.title.slice(0, 14), a[0] - 1.75, a[1] - 1.2, 1.1, 1).forEach((s) => silk.push(s)); }
    else { box(a[0] - 1.25, a[1] - 1.25, b[0] + 1.25, a[1] + 1.25); pts.forEach((p, m) => { const t = g.pads[m].label; if (t && !(g.isDiode && m > 1)) textStrokes(t, p[0] + 0.5, p[1] + 1.75, 1.0, 1).forEach((s) => silk.push(s)); }); textStrokes(g.title.slice(0, 14), a[0] - 1.2, a[1] - 2.9, 1.1, 0).forEach((s) => silk.push(s)); }
    if (g.isDiode) { const A = pts[2], K = pts[3], mx = (A[0] + K[0]) / 2, my = (A[1] + K[1]) / 2, ux = v ? 0 : 1, uy = v ? 1 : 0, wx = -uy, wy = ux; // triangle pointing at K, bar on the K side
      const p1 = [mx - ux * 1.6 + wx * 1.3, my - uy * 1.6 + wy * 1.3], p2 = [mx - ux * 1.6 - wx * 1.3, my - uy * 1.6 - wy * 1.3], p3 = [mx + ux * 1.2, my + uy * 1.2];
      line(p1[0], p1[1], p2[0], p2[1]); line(p2[0], p2[1], p3[0], p3[1]); line(p3[0], p3[1], p1[0], p1[1]); line(p3[0] + wx * 1.3, p3[1] + wy * 1.3, p3[0] - wx * 1.3, p3[1] - wy * 1.3);
      line(A[0] + ux * 1.3, A[1] + uy * 1.3, mx - ux * 1.6, my - uy * 1.6); line(p3[0], p3[1], K[0] - ux * 1.3, K[1] - uy * 1.3);
      if (v) textStrokes('1N5817', mx + 2.9, my - textLen('1N5817', 1) / 2, 1.0, 1).forEach((s) => silk.push(s)); else textStrokes('1N5817', mx - textLen('1N5817', 1) / 2, my + 1.9, 1.0, 0).forEach((s) => silk.push(s)); }
  });
  (spec.silk || []).forEach((q) => silk.push(q));
  if (CG) { CG.silk.forEach((q) => silk.push(q)); const odd = (pp.r || 0) % 2; CG.parts.forEach((q) => { const t = { U1: 'ESP32-S3', J1: 'USB-C', U2: '3V3', SW1: 'BOOT', SW2: 'RST' }[q.ref]; if (!t) return; const h = q.ref === 'U1' ? 1.8 : 1.0, L = textLen(t, h);
      textStrokes(t, odd ? q.x + h / 2 : q.x - L / 2, odd ? q.y - L / 2 : q.y - h / 2, h, odd).forEach((s) => silk.push(s)); }); }
  else if (pp.flip) { const c = [[-BD.hw, -BD.hh], [BD.hw, -BD.hh], [BD.hw, BD.hh], [-BD.hw, BD.hh]].map(([x, y]) => { const q = rotv(x, y, pp.r || 0); return [pp.x + q[0], pp.y + q[1]]; }); for (let i = 0; i < 4; i++) silkB.push([c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1]]);
    const u = rotv(-1, 0, pp.r || 0), e = [pp.x + u[0] * BD.hw, pp.y + u[1] * BD.hw]; silkB.push([e[0], e[1] - 4, e[0] - u[0] * 4.5, e[1] - 4], [e[0] - u[0] * 4.5, e[1] - 4, e[0] - u[0] * 4.5, e[1] + 4], [e[0] - u[0] * 4.5, e[1] + 4, e[0], e[1] + 4]); /* the USB end */
    const HT = BD.tag + ' HERE'; textStrokes(HT, pp.x + textLen(HT, 1.6) / 2, pp.y - 0.8, 1.6, 0, true).forEach((q) => silkB.push(q));
    const p1 = picoPads[0]; silkB.push([p1.x - 1.2, p1.y - 1.2, p1.x + 1.2, p1.y - 1.2], [p1.x + 1.2, p1.y - 1.2, p1.x + 1.2, p1.y + 1.2], [p1.x + 1.2, p1.y + 1.2, p1.x - 1.2, p1.y + 1.2], [p1.x - 1.2, p1.y + 1.2, p1.x - 1.2, p1.y - 1.2]); }
  else { const r = pp.r || 0, c = [[-BD.hw, -BD.hh], [BD.hw, -BD.hh], [BD.hw, BD.hh], [-BD.hw, BD.hh]].map(([x, y]) => { const q = rotv(x, y, r); return [pp.x + q[0], pp.y + q[1]]; });
    for (let i = 0; i < 4; i++) line(c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1]);
    const u = rotv(-1, 0, r), w = rotv(0, 1, r), m = (a, b) => [pp.x + u[0] * a + w[0] * b, pp.y + u[1] * a + w[1] * b]; // a = toward the USB end, b = across
    const q1 = m(BD.hw, -4), q2 = m(BD.hw - 4.5, -4), q3 = m(BD.hw - 4.5, 4), q4 = m(BD.hw, 4); line(q1[0], q1[1], q2[0], q2[1]); line(q2[0], q2[1], q3[0], q3[1]); line(q3[0], q3[1], q4[0], q4[1]); // the USB plug end
    const UT = BD.tag + ' USB', horiz = r % 2 === 0, tx = pp.x - (horiz ? textLen(UT, 1.6) / 2 : -0.8), ty = pp.y - (horiz ? 0.8 : textLen(UT, 1.6) / 2);
    textStrokes(r < 2 ? 'USB ' + BD.tag : UT, tx, ty, 1.6, horiz ? 0 : 1).forEach((s) => silk.push(s));
    const p1 = picoPads[0], d1 = m(0, -1); line(p1.x - 1.1 + d1[0] * 0 , p1.y - 1.1, p1.x + 1.1, p1.y - 1.1); line(p1.x + 1.1, p1.y - 1.1, p1.x + 1.1, p1.y + 1.1); line(p1.x + 1.1, p1.y + 1.1, p1.x - 1.1, p1.y + 1.1); line(p1.x - 1.1, p1.y + 1.1, p1.x - 1.1, p1.y - 1.1); // a square around pin 1
  }
  (spec.legend || []).forEach((t, i) => { const h = 1.2; textStrokes(t.slice(0, 30), ax0 + 4 + textLen(t.slice(0, 30), h), ay1 - 4 - i * 2.2, h, 0, true).forEach((s) => silkB.push(s)); }); /* the key to the short labels, on the back */
  { const t = spec.name || 'NOCIV CASE ZERO', h = Math.min(2.2, (ax1 - ax0 - 8) * 6 / (t.length * 5.6)); if (h >= 1) textStrokes(t, (ax0 + ax1) / 2 + textLen(t, h) / 2, ay0 + 4, h, 0, true).forEach((s) => silkB.push(s)); }

  const res = { ok: true, errors, warnings, pads, vias: viaList, tracks, stubs, mvias, mountD, core: CG ? { parts: CG.parts, pin: C.pin || {} } : null, mounts, holes, edges, silk, silkB, rows, diode: !!diode, nets: nets.slice(1).map((n) => n.name), netIds: netId, gndSeeds: gndSeeds.map(cellXY),
    box: { x0: ax0, y0: ay0, x1: ax1, y1: ay1, w: ax1 - ax0, h: ay1 - ay0 }, grid: { ox, oy, nx, ny } };
  res.check = check(res);
  if (!res.check.ok) { res.ok = false; res.errors = res.check.errors.slice(0, 4); }
  res.length = tracks.reduce((a, t) => a + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0);
  return res;
}

// ---------- the second look: measure everything again without the grid ----------
export function check(b) {
  const errors = [], F = []; // every piece of copper: { l: 0 top, 1 bottom, 2 both, net, c: [x, y, r] circle or s: [x1, y1, x2, y2] with half width w }
  b.pads.forEach((p, n) => { if (p.smd || p.sh) { const [sg, r] = capsule(p); F.push({ l: p.sh ? 2 : p.bot ? 1 : 0, net: p.net, s: sg, w: r, pad: n }); } else F.push({ l: p.anchor ? 0 : 2, net: p.net, c: [p.x, p.y, (p.d || BR.PAD) / 2], pad: n }); });
  (b.stubs || []).forEach((t) => F.push({ l: t.l || 0, net: t.net, s: [t.x1, t.y1, t.x2, t.y2], w: STUB / 2 }));
  (b.mvias || []).forEach((v) => F.push({ l: 2, net: v.net, c: [v.x, v.y, MV / 2] }));
  b.vias.forEach((v) => F.push({ l: 2, net: v.net, c: [v.x, v.y, BR.VIA / 2] }));
  b.tracks.forEach((t) => F.push({ l: t.l, net: t.net, s: [t.x1, t.y1, t.x2, t.y2], w: BR.TRACK / 2 }));
  const gap = (a, c) => a.c && c.c ? Math.hypot(a.c[0] - c.c[0], a.c[1] - c.c[1]) - a.c[2] - c.c[2] : a.c ? dPS(a.c[0], a.c[1], c.s[0], c.s[1], c.s[2], c.s[3]) - a.c[2] - c.w : c.c ? dPS(c.c[0], c.c[1], a.s[0], a.s[1], a.s[2], a.s[3]) - c.c[2] - a.w : dSS(a.s, c.s) - a.w - c.w;
  const par = F.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, join = (i, j) => { par[find(i)] = find(j); };
  // buckets so we only compare neighbours
  const B = 4, map = new Map(), key = (x, y) => Math.floor(x / B) + ':' + Math.floor(y / B);
  F.forEach((f, n) => { const m = 1.5, x0 = f.c ? f.c[0] - m : Math.min(f.s[0], f.s[2]) - m, x1 = f.c ? f.c[0] + m : Math.max(f.s[0], f.s[2]) + m, y0 = f.c ? f.c[1] - m : Math.min(f.s[1], f.s[3]) - m, y1 = f.c ? f.c[1] + m : Math.max(f.s[1], f.s[3]) + m;
    for (let gx = Math.floor(x0 / B); gx <= Math.floor(x1 / B); gx++) for (let gy = Math.floor(y0 / B); gy <= Math.floor(y1 / B); gy++) { const k = gx + ':' + gy; if (!map.has(k)) map.set(k, []); map.get(k).push(n); } });
  void key; let minGap = 1e9; const seen = new Set();
  map.forEach((list) => { for (let a = 0; a < list.length; a++) for (let c = a + 1; c < list.length; c++) { const i = list[a], j = list[c], pk = i < j ? i * 100000 + j : j * 100000 + i; if (seen.has(pk)) continue; seen.add(pk);
    const fa = F[i], fb = F[j]; if (fa.l !== 2 && fb.l !== 2 && fa.l !== fb.l) continue; const g = gap(fa, fb);
    if (fa.net && fa.net === fb.net) { if (g <= 1e-6) join(i, j); continue; }
    if (g < minGap) minGap = g; if (g < BR.CLR - 1e-6) errors.push('Two pieces of copper are ' + g.toFixed(2) + ' mm apart near ' + (fa.c || fa.s)[0].toFixed(1) + ', ' + (fa.c || fa.s)[1].toFixed(1) + '. Not built.'); } });
  // the Pico's own ground pins count as joined
  const gid = b.netIds.GND, seeds = F.map((f, i) => (f.pad != null && f.net === gid && b.gndSeeds.some((s) => Math.abs(s[0] - f.c[0]) < 1e-6 && Math.abs(s[1] - f.c[1]) < 1e-6) ? i : -1)).filter((i) => i >= 0);
  for (let i = 1; i < seeds.length; i++) join(seeds[0], seeds[i]);
  const roots = {}; let open = 0;
  F.forEach((f, i) => { if (f.pad == null || !f.net) return; const r = find(i); if (roots[f.net] == null) roots[f.net] = r; else if (roots[f.net] !== r) open++; });
  if (open) errors.push(open + ' pad' + (open > 1 ? 's are' : ' is') + ' not connected. Not built.');
  // copper stays inside the edge, away from screws
  const outer = b.edges[0]; let minEdge = 1e9;
  F.forEach((f) => { const pts = f.c ? [[f.c[0], f.c[1], f.c[2]]] : [[f.s[0], f.s[1], f.w], [f.s[2], f.s[3], f.w]]; pts.forEach(([x, y, r]) => { if (!pip(outer, x, y)) { errors.push('Copper outside the board edge.'); return; } let d = edgeDist(outer, x, y) - r; for (let h = 1; h < b.edges.length; h++) d = Math.min(d, edgeDist(b.edges[h], x, y) - r); b.mounts.forEach((m) => { d = Math.min(d, Math.hypot(m.x - x, m.y - y) - (b.mountD || BR.MOUNT) / 2 - r); }); (b.holes || []).forEach((h) => { d = Math.min(d, Math.hypot(h.x - x, h.y - y) - h.d / 2 - r); }); if (d < minEdge) minEdge = d; }); });
  if (minEdge < 0.25) errors.push('Copper is ' + minEdge.toFixed(2) + ' mm from an edge or screw hole. Not built.');
  const connected = b.pads.filter((p) => p.net).length;
  return { ok: !errors.length, errors: Array.from(new Set(errors)), minGap: minGap > 1e8 ? null : minGap, minEdge, connected, features: F.length };
}

// ---------- factory files ----------
const fx = (v) => String(Math.round(v * 1e6));
function gerber(fn, body, b) {
  const L = ['%TF.GenerationSoftware,NOCIV,CaseZero,1*%', '%TF.FileFunction,' + fn + '*%', '%TF.FilePolarity,' + (/Mask/.test(fn) ? 'Negative' : 'Positive') + '*%', '%FSLAX46Y46*%', '%MOMM*%', '%LPD*%', 'G01*'];
  const aps = {}, cmds = []; let cur = null, n = 10;
  const use = (k, def) => { if (!aps[k]) { aps[k] = 'D' + (n++); L.push('%AD' + aps[k] + def + '*%'); } if (cur !== aps[k]) { cmds.push(aps[k] + '*'); cur = aps[k]; } };
  const ap = (d) => use(d.toFixed(3), 'C,' + d.toFixed(3));
  const tx = (x) => fx(x - b.box.x0), ty = (y) => fx(y - b.box.y0);
  body({ flash: (x, y, d) => { ap(d); cmds.push('X' + tx(x) + 'Y' + ty(y) + 'D03*'); }, /* obround pad w x h: the shape check() measures */
    oval: (x, y, w, h) => { const k = 'O' + w.toFixed(3) + 'X' + h.toFixed(3); use(k, 'O,' + w.toFixed(3) + 'X' + h.toFixed(3)); cmds.push('X' + tx(x) + 'Y' + ty(y) + 'D03*'); }, draw: (x1, y1, x2, y2, w) => { ap(w); cmds.push('X' + tx(x1) + 'Y' + ty(y1) + 'D02*', 'X' + tx(x2) + 'Y' + ty(y2) + 'D01*'); } });
  return L.concat(cmds, ['M02*']).join('\n') + '\n';
}
function mergeTracks(tracks, l) { // unit steps into long straight lines, so the files stay small
  const H = {}, V = {}, r = (v) => Math.round(v * 1000);
  tracks.filter((t) => t.l === l).forEach((t) => { if (r(t.y1) === r(t.y2)) (H[r(t.y1)] = H[r(t.y1)] || []).push([Math.min(t.x1, t.x2), Math.max(t.x1, t.x2), t.net]); else (V[r(t.x1)] = V[r(t.x1)] || []).push([Math.min(t.y1, t.y2), Math.max(t.y1, t.y2), t.net]); });
  const out = [], run = (M, horiz) => Object.keys(M).forEach((k) => { const c = +k / 1000, list = M[k].sort((a, b) => a[0] - b[0]); let cur = null; list.forEach((s) => { if (cur && cur[2] === s[2] && s[0] <= cur[1] + 1e-6) cur[1] = Math.max(cur[1], s[1]); else { if (cur) out.push(horiz ? [cur[0], c, cur[1], c] : [c, cur[0], c, cur[1]]); cur = s.slice(); } }); if (cur) out.push(horiz ? [cur[0], c, cur[1], c] : [c, cur[0], c, cur[1]]); });
  run(H, true); run(V, false); return out;
}
export function boardFiles(b, name) {
  const base = name || 'casezero-board', files = [];
  const top = (p) => p.smd || p.anchor; /* copper on the top side only */
  const copper = (l) => gerber('Copper,L' + (l + 1) + ',' + (l ? 'Bot' : 'Top'), (g) => { mergeTracks(b.tracks, l).forEach((t) => g.draw(t[0], t[1], t[2], t[3], BR.TRACK)); (b.stubs || []).forEach((t) => { if ((t.l || 0) === l) g.draw(t.x1, t.y1, t.x2, t.y2, STUB); }); (b.mvias || []).forEach((v) => g.flash(v.x, v.y, MV));
    b.pads.forEach((p) => { if (l ? top(p) && !p.bot : p.bot) return; if (p.smd || p.sh) g.oval(p.x, p.y, p.w, p.h); else g.flash(p.x, p.y, p.d || BR.PAD); }); b.vias.forEach((v) => g.flash(v.x, v.y, BR.VIA)); }, b);
  const mask = (l) => gerber('Soldermask,' + (l ? 'Bot' : 'Top'), (g) => { b.pads.forEach((p) => { if (p.anchor || (l ? p.smd && !p.bot : p.bot)) return; if (p.smd || p.sh) g.oval(p.x, p.y, p.w + 0.1, p.h + 0.1); else g.flash(p.x, p.y, (p.d || BR.PAD) + 0.1); }); b.mounts.forEach((m) => g.flash(m.x, m.y, (b.mountD || BR.MOUNT) + 0.4)); (b.holes || []).forEach((h) => g.flash(h.x, h.y, h.d + 0.3)); }, b);
  files.push({ name: base + '-F_Cu.gtl', text: copper(0) }, { name: base + '-B_Cu.gbl', text: copper(1) }, { name: base + '-F_Mask.gts', text: mask(0) }, { name: base + '-B_Mask.gbs', text: mask(1) });
  if (b.pads.some((p) => p.smd && !p.bot)) files.push({ name: base + '-F_Paste.gtp', text: gerber('Paste,Top', (g) => b.pads.forEach((p) => { if (p.smd && !p.bot) g.oval(p.x, p.y, p.w, p.h); }), b) }); /* the stencil, for factory assembly */
  if (b.pads.some((p) => p.bot)) files.push({ name: base + '-B_Paste.gbp', text: gerber('Paste,Bot', (g) => b.pads.forEach((p) => { if (p.bot) g.oval(p.x, p.y, p.w, p.h); }), b) }); /* parts on the back (the Holo-Fan blade) */
  files.push({ name: base + '-F_Silkscreen.gto', text: gerber('Legend,Top', (g) => b.silk.forEach((s) => g.draw(s[0], s[1], s[2], s[3], BR.SILK)), b) });
  files.push({ name: base + '-B_Silkscreen.gbo', text: gerber('Legend,Bot', (g) => b.silkB.forEach((s) => g.draw(s[0], s[1], s[2], s[3], BR.SILK)), b) });
  files.push({ name: base + '-Edge_Cuts.gm1', text: gerber('Profile,NP', (g) => b.edges.forEach((poly) => poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; g.draw(p[0], p[1], q[0], q[1], 0.1); })), b) });
  const pt = (x, y) => 'X' + (x - b.box.x0).toFixed(3) + 'Y' + (y - b.box.y0).toFixed(3);
  const tools = [], tool = (d) => { let t = tools.find((q) => Math.abs(q.d - d) < 1e-6); if (!t) { t = { d, pts: [] }; tools.push(t); } return t; };
  const tv = tool(BR.VDRILL), tp = tool(BR.DRILL), tm = tool(b.mountD || BR.MOUNT); /* T1 vias, T2 pin and wire pads, T3 screws (M2, or M3 in Production): the same three as always, then any other pad size */
  b.vias.forEach((v) => tv.pts.push(pt(v.x, v.y))); (b.mvias || []).forEach((v) => tool(MVD).pts.push(pt(v.x, v.y))); /* the small tented vias of the USB-C pair */ b.pads.forEach((p) => { if (p.smd || p.anchor) return; if (p.sh) { const sw = Math.min(p.slot[0], p.slot[1]), a = (Math.max(p.slot[0], p.slot[1]) - sw) / 2, hz = p.slot[0] > p.slot[1]; /* a plated slot (USB-C shell legs): G85 */
    tool(sw).pts.push(pt(p.x - (hz ? a : 0), p.y - (hz ? 0 : a)) + 'G85' + pt(p.x + (hz ? a : 0), p.y + (hz ? 0 : a))); return; } tool(p.drill || BR.DRILL).pts.push(pt(p.x, p.y)); }); b.mounts.forEach((m) => tm.pts.push(pt(m.x, m.y))); void tp;
  const drill = (list, note) => { const dr = ['M48', '; DRILL file NOCIV Case Zero board. ' + note, '; FORMAT={-:-/ absolute / metric / decimal}', 'FMAT,2', 'METRIC']; list.forEach((t, i) => dr.push('T' + (i + 1) + 'C' + t.d.toFixed(3))); dr.push('%', 'G90', 'G05'); list.forEach((t, i) => { if (!t.pts.length && i !== 1) return; dr.push('T' + (i + 1)); t.pts.forEach((q) => dr.push(q)); }); dr.push('M30'); return dr.join('\n') + '\n'; };
  const dr = { join: () => drill(tools, 'Plated holes. T1 vias, T2 pin and wire pads, T3 ' + (b.mountD > 3 ? 'M3' : 'M2') + ' screws').trimEnd() };
  if ((b.holes || []).length) { const nt = []; b.holes.forEach((h) => { let t = nt.find((q) => Math.abs(q.d - h.d) < 1e-6); if (!t) { t = { d: h.d, pts: [] }; nt.push(t); } t.pts.push(pt(h.x, h.y)); }); nt.forEach((t) => { if (!t.pts.length) t.pts.push(''); });
    const L = ['M48', '; DRILL file NOCIV Case Zero board. Holes with NO copper plating (NPTH): switch pegs and screws', '; FORMAT={-:-/ absolute / metric / decimal}', 'FMAT,2', 'METRIC']; nt.forEach((t, i) => L.push('T' + (i + 1) + 'C' + t.d.toFixed(3))); L.push('%', 'G90', 'G05'); nt.forEach((t, i) => { L.push('T' + (i + 1)); t.pts.forEach((q) => L.push(q)); }); L.push('M30');
    files.push({ name: base + '-NPTH.drl', text: L.join('\n') + '\n' }); }
  files.push({ name: base + '.drl', text: dr.join('\n') + '\n' });
  return files;
}

// ---------- Mini Holo-Fan: the spinning POV blade, 110 x 14 mm, 2 layers ----------
// Top: 16 APA102-5050 in one straight chain across both arms (data and clock cross under each LED body and jog in the gaps), VBAT rail along the top edge, GND along the bottom.
// Back: ESP32-C3-MINI-1, XC6206 3.3 V regulator, DRV5032 Hall switch at the left tip, EN pull-up, JST-PH battery plug on the right arm (the LiPo there balances the module), USB test pads.
// Centre: a 2.0 mm press-fit hole for a 130-size motor shaft. Laid out by hand on a 0.1 mm grid; check() measures every gap and connection like any other board.
export const HOLO_LEDS = 16;
export function holoBlade(name) {
  const NETS = ['', 'GND', 'VBAT', '3V3', 'LED_DI', 'LED_CI', 'HALL', 'EN', 'USB_DN', 'USB_DP'], N = {}; NETS.forEach((n, i) => { if (n) N[n] = i; });
  for (let k = 0; k < 16; k++) { N['D' + k] = NETS.length; NETS.push('D' + k); N['C' + k] = NETS.length; NETS.push('C' + k); } /* the chain between LED k and k+1 */
  const pads = [], tracks = [], vias = [], silk = [], silkB = [], parts = [], P = 6.3, HL = 55, HW = 7;
  const pad = (ref, x, y, w, h, net, bot, label) => pads.push({ ref, x, y, w, h, net: N[net] || 0, smd: true, bot: !!bot, label: label || '' });
  const T = (l, net, pts) => { for (let i = 0; i < pts.length - 1; i++) tracks.push({ l, net: N[net], x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] }); };
  const via = (x, y, net) => vias.push({ x, y, net: N[net] });
  const cxs = []; for (let i = 7; i >= 0; i--) cxs.push(-(6.5 + P * i)); for (let i = 0; i < 8; i++) cxs.push(6.5 + P * i); /* LED 0 at the left tip ... LED 15 at the right tip */
  cxs.forEach((cx, k) => { const ref = 'D' + (k + 1), inD = k ? 'D' + (k - 1) : 'LED_DI', inC = k ? 'C' + (k - 1) : 'LED_CI', oD = 'D' + k, oC = 'C' + k;
    /* APA102-5050, pin 1 bottom left: 1 SDO 2 CKO 3 GND along y = -2.45, 6 SDI 5 CKI 4 VCC along y = +2.45 */
    pad(ref, cx - 1.6, -2.45, 0.9, 1.2, k < 15 ? oD : '', 0, 'SDO'); pad(ref, cx, -2.45, 0.9, 1.2, k < 15 ? oC : '', 0, 'CKO'); pad(ref, cx + 1.6, -2.45, 0.9, 1.2, 'GND', 0, 'GND');
    pad(ref, cx - 1.6, 2.45, 0.9, 1.2, inD, 0, 'SDI'); pad(ref, cx, 2.45, 0.9, 1.2, inC, 0, 'CKI'); pad(ref, cx + 1.6, 2.45, 0.9, 1.2, 'VBAT', 0, 'VCC');
    parts.push({ ref, x: cx, y: 0, rot: 0, side: 'Top', k: 'led' });
    T(0, 'GND', [[cx + 1.6, -2.45], [cx + 1.6, -5.5]]); T(0, 'VBAT', [[cx + 1.6, 2.45], [cx + 1.6, 5.5]]); /* to the rails */
    T(0, inD, [[cx - 1.6, 1.2], [cx - 1.6, 2.45]]); T(0, inC, [[cx, 0.4], [cx, 2.45]]); /* in: data lane y 1.2, clock lane y 0.4 */
    if (k < 15) { const nx = cxs[k + 1];
      if (k === 7) { T(0, oD, [[cx - 1.6, -2.45], [cx - 1.6, -0.4], [-3.6, -0.4], [-3.6, 2.8], [3.6, 2.8], [3.6, 1.2], [nx - 1.6, 1.2]]); T(0, oC, [[cx, -2.45], [cx, -1.2], [-2.8, -1.2], [-2.8, 2.0], [2.8, 2.0], [2.8, 0.4], [nx, 0.4]]); } /* round the shaft hole */
      else { const g1 = cx + 2.6, g2 = cx + 3.7; T(0, oD, [[cx - 1.6, -2.45], [cx - 1.6, -0.4], [g1, -0.4], [g1, 1.2], [nx - 1.6, 1.2]]); T(0, oC, [[cx, -2.45], [cx, -1.2], [g2, -1.2], [g2, 0.4], [nx, 0.4]]); } } });
  T(0, 'GND', [[-53.4, -5.5], [53.4, -5.5]]); T(0, 'VBAT', [[-53.4, 5.5], [53.4, 5.5]]); /* the two rails */
  const x0 = cxs[0]; via(-53.6, 1.6, 'LED_DI'); via(-53.6, -0.2, 'LED_CI'); T(0, 'LED_DI', [[-53.6, 1.6], [-53.6, 1.2], [x0 - 1.6, 1.2]]); T(0, 'LED_CI', [[-53.6, -0.2], [-53.6, 0.4], [x0, 0.4]]); /* the chain's input comes up from the back */
  T(1, 'GND', [[-53.4, -6.0], [53.4, -6.0]]); [-44, -10, 10, 44].forEach((x) => { via(x, -5.75, 'GND'); }); /* back GND rail, stitched to the front one */
  // ---- the back ----
  const U = (x, y, net, w) => pad('U1', x, y, w || 0.9, w || 0.9, net, 1); /* ESP32-C3-MINI-1 (13.2 x 16.6 mm), the pads this board uses */
  parts.push({ ref: 'U1', x: -30, y: 0, rot: 90, side: 'Bottom', k: 'mcu' });
  U(-37.0, 5.0, 'LED_DI'); U(-35.4, 5.0, 'LED_CI'); U(-25.4, 5.0, 'USB_DN'); U(-23.8, 5.0, 'USB_DP'); U(-29, 1.0, '3V3'); U(-37.0, -4.6, 'HALL'); U(-23.8, -4.6, 'EN'); [-35, -31, -27].forEach((x) => U(x, -4.6, 'GND', 1.0));
  T(1, 'LED_DI', [[-37.0, 5.0], [-53.6, 5.0], [-53.6, 1.6]]); T(1, 'LED_CI', [[-35.4, 5.0], [-35.4, 3.6], [-52.0, 3.6], [-52.0, -0.2], [-53.6, -0.2]]);
  [-35, -31, -27].forEach((x) => T(1, 'GND', [[x, -4.6], [x, -6.0]]));
  pad('U3', -47.45, -1.6, 0.8, 0.9, '3V3', 1); pad('U3', -45.55, -1.6, 0.8, 0.9, 'HALL', 1); pad('U3', -46.5, -3.6, 0.8, 0.9, 'GND', 1); parts.push({ ref: 'U3', x: -46.5, y: -2.6, rot: 180, side: 'Bottom', k: 'hall' }); /* DRV5032 SOT-23: 1 VCC 2 OUT 3 GND, over the ring's magnet */
  T(1, 'GND', [[-46.5, -3.6], [-46.5, -6.0]]); T(1, 'HALL', [[-45.55, -1.6], [-40, -1.6], [-40, -4.6], [-37.0, -4.6]]);
  T(1, '3V3', [[-47.45, -1.6], [-47.45, 1.0], [-9.95, 1.0], [-9.95, 2.4]]); /* the 3.3 V lane under the module, hall to regulator */
  pad('U2', -9.95, 2.4, 0.8, 0.9, '3V3', 1); pad('U2', -8.05, 2.4, 0.8, 0.9, 'GND', 1); pad('U2', -9, 4.4, 0.8, 0.9, 'VBAT', 1); parts.push({ ref: 'U2', x: -9, y: 3.4, rot: 0, side: 'Bottom', k: 'ldo' }); /* XC6206P332MR SOT-23: 1 VSS 2 VOUT 3 VIN (seen from the front, mirrored) */
  via(-9, 5.5, 'VBAT'); T(1, 'VBAT', [[-9, 4.4], [-9, 5.5]]); T(1, 'GND', [[-8.05, 2.4], [-4.5, 2.4]]); T(1, 'GND', [[-6.5, 2.4], [-6.5, -6.0]]);
  const R0 = (ref, x, y, n1, n2, vert, k) => { if (vert) { pad(ref, x, y + 0.9125, 1.4, 1.025, n1, 1); pad(ref, x, y - 0.9125, 1.4, 1.025, n2, 1); } else { pad(ref, x - 0.9125, y, 1.025, 1.4, n1, 1); pad(ref, x + 0.9125, y, 1.025, 1.4, n2, 1); } parts.push({ ref, x, y, rot: vert ? 90 : 0, side: 'Bottom', k }); };
  R0('C1', -4.5, 3.6, 'VBAT', 'GND', true, 'c1u'); via(-4.5, 5.5, 'VBAT'); T(1, 'VBAT', [[-4.5, 4.5125], [-4.5, 5.5]]); /* regulator input */
  R0('C2', -12.0, 0, '3V3', 'GND', true, 'c1u'); T(1, 'GND', [[-12.0, -0.9125], [-12.0, -6.0]]); /* regulator output */
  R0('R1', -17, -1.8, '3V3', 'EN', false, 'r10k'); T(1, '3V3', [[-17.9125, 1.0], [-17.9125, -1.8]]); T(1, 'EN', [[-23.8, -4.6], [-23.8, -3.4], [-14.5, -3.4], [-14.5, -3.3875]]); T(1, 'EN', [[-16.0875, -3.4], [-16.0875, -1.8]]);
  R0('C4', -14.5, -4.3, 'EN', 'GND', true, 'c1u'); T(1, 'GND', [[-14.5, -5.2125], [-14.5, -6.0]]); /* EN: 10k up, 1 uF down, a clean reset at power on */
  const TP = (ref, x, y, net, lab) => { pads.push({ ref, x, y, w: 1.5, h: 1.5, net: N[net], smd: true, bot: true, label: lab }); parts.push({ ref, x, y, rot: 0, side: 'Bottom', k: 'tp' }); };
  TP('TP1', -19.0, 5.0, 'USB_DP', 'D+'); TP('TP2', -19.0, 3.0, 'USB_DN', 'D-'); TP('TP3', -19.0, -5.2, 'GND', 'GND'); T(1, 'USB_DP', [[-23.8, 5.0], [-19.0, 5.0]]); T(1, 'USB_DN', [[-25.4, 5.0], [-25.4, 3.0], [-19.0, 3.0]]); T(1, 'GND', [[-19.0, -5.2], [-19.0, -6.0]]); /* USB to flash it: D+, D-, GND */
  pad('J1', 29, -1.0, 1.0, 3.0, 'GND', 1); pad('J1', 31, -1.0, 1.0, 3.0, 'VBAT', 1); pad('J1', 26.6, 3.4, 1.6, 3.0, '', 1); pad('J1', 33.4, 3.4, 1.6, 3.0, '', 1); parts.push({ ref: 'J1', x: 30, y: 1.2, rot: 180, side: 'Bottom', k: 'jst' }); /* JST-PH 2 pin SMD, right angle */
  T(1, 'GND', [[29, -1.0], [29, -6.0]]); via(31, 5.5, 'VBAT'); T(1, 'VBAT', [[31, -1.0], [31, 5.5]]);
  R0('C3', 36.5, 0, 'VBAT', 'GND', true, 'c10u'); via(36.5, 5.5, 'VBAT'); T(1, 'VBAT', [[36.5, 0.9125], [36.5, 5.5]]); T(1, 'GND', [[36.5, -0.9125], [36.5, -6.0]]); /* bulk cap for the 16 LEDs */
  // ---- outline, hole, words ----
  const edge = []; { const r = 3; [[HL - r, HW - r, 0], [-HL + r, HW - r, Math.PI / 2], [-HL + r, -HW + r, Math.PI], [HL - r, -HW + r, -Math.PI / 2]].forEach(([cx, cy, a0]) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * Math.PI / 2; edge.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }); }
  const holes = [{ x: 0, y: 0, d: 2.0 }];
  const t1 = (name || 'NOCIV HOLO-FAN').toUpperCase().slice(0, 20), h1 = 1.4; textStrokes(t1, 46, -4.2, h1, 0, true).forEach((q) => silkB.push(q));
  textStrokes('+', 31.6, -3.6, 1.2, 0, true).forEach((q) => silkB.push(q)); textStrokes('HALL', -44.2, 2.8, 1.0, 0, true).forEach((q) => silkB.push(q)); textStrokes('D+ D- GND', -16.6, 6.2, 0.8, 0, true).forEach((q) => silkB.push(q));
  for (let i = 0; i < 16; i += 5) textStrokes(String(i + 1), cxs[i] - 0.6, 3.6, 1.0, 0).forEach((q) => silk.push(q));
  [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]].forEach(([dx, dy]) => silk.push([dx * 1.5, dy * 1.5, dx * 2, dy * 2])); /* centre mark round the shaft */
  const res = { ok: true, errors: [], warnings: [], pads, vias, tracks, stubs: [], mvias: [], mountD: BR.MOUNT, core: null, mounts: [], holes, edges: [edge], silk, silkB, rows: [], diode: false, nets: NETS.slice(1), netIds: N, gndSeeds: [],
    box: { x0: -HL, y0: -HW, x1: HL, y1: HW, w: 2 * HL, h: 2 * HW }, grid: null, holo: true, parts };
  res.check = check(res); if (!res.check.ok) { res.ok = false; res.errors = res.check.errors.slice(0, 4); }
  res.length = tracks.reduce((a, t) => a + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0);
  return res; }
// BOM.csv + CPL.csv for the blade, JLCPCB columns. LCSC numbers only where they are the well known ones; the rest are blank to fill in at the factory.
export function holoBomCpl(b) { const q = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v)), mm = (v) => v.toFixed(2) + 'mm';
  const K = { led: ['APA102C 5050 RGB LED (SPI)', 'LED_SMD:LED_APA102-5050', '', 'APA102C'], mcu: ['ESP32-C3-MINI-1-N4', 'RF_Module:ESP32-C3-MINI-1', 'C2838502', 'ESP32-C3-MINI-1-N4'], hall: ['Hall switch, omnipolar', 'Package_TO_SOT_SMD:SOT-23', '', 'DRV5032FBDBZR'],
    ldo: ['3.3V LDO 200 mA', 'Package_TO_SOT_SMD:SOT-23', 'C5446', 'XC6206P332MR'], c1u: ['1uF', 'Capacitor_SMD:C_0805_2012Metric', 'C28323', ''], c10u: ['10uF', 'Capacitor_SMD:C_0805_2012Metric', 'C15850', ''], r10k: ['10k', 'Resistor_SMD:R_0805_2012Metric', 'C17414', ''],
    jst: ['JST PH 2 pin, SMD right angle', 'Connector_JST:JST_PH_S2B-PH-SM4-TB_1x02-1MP_P2.00mm_Horizontal', 'C295747', 'S2B-PH-SM4-TB'], tp: ['Test pad 1.5 mm', 'TestPoint:TestPoint_Pad_D1.5mm', '', ''] };
  const rows = {}, bom = [['Comment', 'Designator', 'Footprint', 'LCSC Part #', 'MPN', 'Qty']], cpl = [['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation']];
  b.parts.forEach((p) => { const k = K[p.k]; if (!rows[p.k]) { rows[p.k] = [k[0], [], k[1], k[2], k[3], 0]; bom.push(rows[p.k]); } rows[p.k][1].push(p.ref); rows[p.k][5]++; cpl.push([p.ref, mm(p.x - b.box.x0), mm(p.y - b.box.y0), p.side, p.rot]); });
  Object.values(rows).forEach((r) => { r[1] = r[1].join(','); });
  const csv = (L) => L.map((row) => row.map(q).join(',')).join('\r\n') + '\r\n';
  return [{ name: 'BOM.csv', text: csv(bom) }, { name: 'CPL.csv', text: csv(cpl) }]; }

// a plain zip (no compression): what board factories ask you to upload
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  files.forEach((f) => { const nm = enc.encode(f.name), data = f.data || enc.encode(f.text), crc = crc32(data); /* f.data: bytes as they are (a 3D print file), f.text: plain text */
    const head = [].concat(u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nm.length), u16(0));
    parts.push(new Uint8Array(head), nm, data);
    cen.push({ nm, bytes: [].concat(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)) });
    off += head.length + nm.length + data.length; });
  let csize = 0; cen.forEach((c) => { parts.push(new Uint8Array(c.bytes), c.nm); csize += c.bytes.length + c.nm.length; });
  parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(csize), u32(off), u16(0))));
  let total = 0; parts.forEach((p) => { total += p.length; }); const out = new Uint8Array(total); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; }); return out;
}

// ---------- the picture ----------
export const MASKS = { green: ['#1f5a3a', '#0e2f1e', '#f4f1e8'], black: ['#1c1c1e', '#000', '#f4f1e8'], red: ['#a3202a', '#5c0f15', '#f4f1e8'], white: ['#eeece6', '#a9a69c', '#1a1a1a'], blue: ['#1d4a8f', '#0d2550', '#f4f1e8'] }; /* solder mask, its edge, the silkscreen ink */
export function boardSvg(b, show, mask) {
  const MC = MASKS[mask] || MASKS.green, m = 2, bx = b.box, W = bx.w + 2 * m, H = bx.h + 2 * m, Xs = (x) => (x - bx.x0 + m).toFixed(2), Ys = (y) => (bx.y1 - y + m).toFixed(2);
  const path = (poly) => 'M' + poly.map((p) => Xs(p[0]) + ' ' + Ys(p[1])).join('L') + 'Z';
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W.toFixed(1) + ' ' + H.toFixed(1) + '" style="width:100%;display:block;border-radius:12px;background:#e6e1d6">';
  s += '<path d="' + b.edges.map(path).join('') + '" fill="' + MC[0] + '" fill-rule="evenodd" stroke="' + MC[1] + '" stroke-width=".3"/>';
  const lay = (l, col) => '<g stroke="' + col + '" stroke-width="' + BR.TRACK + '" stroke-linecap="round" fill="none">' + mergeTracks(b.tracks, l).map((t) => '<path d="M' + Xs(t[0]) + ' ' + Ys(t[1]) + 'L' + Xs(t[2]) + ' ' + Ys(t[3]) + '"/>').join('') + '</g>';
  if (show !== 'top') s += lay(1, '#5aa0e6'); if (show !== 'bottom') s += lay(0, '#e9b84a');
  s += '<g stroke="#e9b84a" stroke-width="' + STUB + '" stroke-linecap="round" fill="none">' + (b.stubs || []).filter((t) => !t.l).map((t) => '<path d="M' + Xs(t.x1) + ' ' + Ys(t.y1) + 'L' + Xs(t.x2) + ' ' + Ys(t.y2) + '"/>').join('') + '</g>';
  (b.stubs || []).filter((t) => t.l).forEach((t) => { s += '<path d="M' + Xs(t.x1) + ' ' + Ys(t.y1) + 'L' + Xs(t.x2) + ' ' + Ys(t.y2) + '" stroke="#5aa0e6" stroke-width="' + STUB + '" stroke-linecap="round"/>'; });
  (b.mvias || []).forEach((v) => { s += '<circle cx="' + Xs(v.x) + '" cy="' + Ys(v.y) + '" r="' + MV / 2 + '" fill="#c9cfd4"/>'; });
  b.pads.filter((p) => p.smd || p.sh).forEach((p) => { const [g, r] = capsule(p); s += '<path d="M' + Xs(g[0]) + ' ' + Ys(g[1]) + 'L' + Xs(g[2]) + ' ' + Ys(g[3]) + '" stroke="' + (p.net ? '#f0cf6b' : '#b9b49f') + '" stroke-width="' + (2 * r).toFixed(3) + '" stroke-linecap="round"/>'; });
  s += '<g stroke="' + MC[2] + '" stroke-width="' + BR.SILK + '" stroke-linecap="round" fill="none"><path d="' + b.silk.map((t) => 'M' + Xs(t[0]) + ' ' + Ys(t[1]) + 'L' + Xs(t[2]) + ' ' + Ys(t[3])).join('') + '"/></g>';
  if (b.art && b.art.side === 'back') s += '<g stroke="' + MC[2] + '" stroke-width="' + BR.SILK + '" stroke-linecap="round" fill="none" opacity=".45"><path d="' + b.silkB.map((t) => 'M' + Xs(t[0]) + ' ' + Ys(t[1]) + 'L' + Xs(t[2]) + ' ' + Ys(t[3])).join('') + '"/></g>'; /* print on the back, seen through */
  b.vias.forEach((v) => { s += '<circle cx="' + Xs(v.x) + '" cy="' + Ys(v.y) + '" r="' + BR.VIA / 2 + '" fill="#c9cfd4"/><circle cx="' + Xs(v.x) + '" cy="' + Ys(v.y) + '" r="' + BR.VDRILL / 2 + '" fill="' + MC[0] + '"/>'; });
  b.pads.forEach((p) => { if (p.smd || p.sh) return; if (p.anchor) { s += '<circle cx="' + Xs(p.x) + '" cy="' + Ys(p.y) + '" r="' + ANCH / 2 + '" fill="#e9b84a"/>'; return; } s += '<circle cx="' + Xs(p.x) + '" cy="' + Ys(p.y) + '" r="' + (p.d || BR.PAD) / 2 + '" fill="' + (p.net ? '#f0cf6b' : '#b9b49f') + '"/><circle cx="' + Xs(p.x) + '" cy="' + Ys(p.y) + '" r="' + (p.drill || BR.DRILL) / 2 + '" fill="#e6e1d6"/>'; });
  (b.holes || []).forEach((h) => { s += '<circle cx="' + Xs(h.x) + '" cy="' + Ys(h.y) + '" r="' + h.d / 2 + '" fill="#e6e1d6" stroke="' + MC[1] + '" stroke-width=".3"/>'; });
  b.mounts.forEach((q) => { s += '<circle cx="' + Xs(q.x) + '" cy="' + Ys(q.y) + '" r="' + (b.mountD || BR.MOUNT) / 2 + '" fill="#e6e1d6" stroke="' + MC[1] + '" stroke-width=".3"/>'; });
  return s + '</svg>';
}

// ---------- your words or logo on the board ----------
// segs: line pieces in mm, lower left at 0, 0. Finds the biggest clear spot (no pads, holes, screws, other print) on the front, else the back, and prints it there.
export function placeArt(b, segs) {
  if (!b || !b.ok || !segs || !segs.length) return null;
  let w = 0, h = 0; segs.forEach((q) => { w = Math.max(w, q[0], q[2]); h = Math.max(h, q[1], q[3]); }); if (!(w > 0 && h > 0)) return null;
  const bx = b.box, outer = b.edges[0], C = 0.5, gw = Math.ceil(bx.w / C) + 2, gh = Math.ceil(bx.h / C) + 2;
  const occ = (silk) => { // what is already there, on a 0.5 mm grid with 0.4 mm to spare, as a summed table so any box is one look-up
    const g = new Uint8Array(gw * gh), dot = (x, y, r) => { r += 0.4; for (let j = Math.max(0, Math.floor((y - r - bx.y0) / C)); j <= Math.min(gh - 1, Math.floor((y + r - bx.y0) / C)); j++) for (let i = Math.max(0, Math.floor((x - r - bx.x0) / C)); i <= Math.min(gw - 1, Math.floor((x + r - bx.x0) / C)); i++) g[j * gw + i] = 1; };
    b.pads.forEach((p) => dot(p.x, p.y, p.smd || p.sh ? Math.max(p.w, p.h) / 2 : (p.d || BR.PAD) / 2)); b.vias.forEach((v) => dot(v.x, v.y, BR.VIA / 2));
    b.mounts.forEach((m) => dot(m.x, m.y, (b.mountD || BR.MOUNT) / 2 + 2.8)); (b.holes || []).forEach((q) => dot(q.x, q.y, q.d / 2)); for (let k = 1; k < b.edges.length; k++) b.edges[k].forEach(([x, y]) => dot(x, y, 1));
    silk.forEach((q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 0.3)); for (let t = 0; t <= n; t++) dot(q[0] + (q[2] - q[0]) * t / n, q[1] + (q[3] - q[1]) * t / n, 0.1); });
    const S = new Int32Array((gw + 1) * (gh + 1)); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) S[(j + 1) * (gw + 1) + i + 1] = g[j * gw + i] + S[j * (gw + 1) + i + 1] + S[(j + 1) * (gw + 1) + i] - S[j * (gw + 1) + i];
    return (x0, y0, x1, y1) => { const i0 = Math.max(0, Math.floor((x0 - bx.x0) / C)), j0 = Math.max(0, Math.floor((y0 - bx.y0) / C)), i1 = Math.min(gw, Math.ceil((x1 - bx.x0) / C)), j1 = Math.min(gh, Math.ceil((y1 - bx.y0) / C)); return S[j1 * (gw + 1) + i1] - S[j0 * (gw + 1) + i1] - S[j1 * (gw + 1) + i0] + S[j0 * (gw + 1) + i0]; }; };
  const cx = (bx.x0 + bx.x1) / 2, cy = (bx.y0 + bx.y1) / 2;
  for (const side of ['top', 'back']) { const silk = side === 'top' ? b.silk : b.silkB, busy = occ(silk);
    for (let H = Math.min(8, bx.h * 0.3, (bx.w - 4) * h / w); H >= 2.4; H *= 0.85) { const k = H / h, W = w * k, spots = [];
      for (let y = bx.y0 + 1; y + H < bx.y1 - 1; y += 1) for (let x = bx.x0 + 1; x + W < bx.x1 - 1; x += 1) if (!busy(x, y, x + W, y + H)) spots.push([Math.hypot(x + W / 2 - cx, y + H / 2 - cy), x, y]);
      spots.sort((a, c) => a[0] - c[0]);
      for (const [, x, y] of spots) { const c = [[x, y], [x + W, y], [x + W, y + H], [x, y + H]]; if (!c.every(([px, py]) => pip(outer, px, py) && edgeDist(outer, px, py) > 1) || b.edges.slice(1).some((e) => c.some(([px, py]) => pip(e, px, py)))) continue;
        segs.forEach((q) => silk.push(side === 'top' ? [x + q[0] * k, y + q[1] * k, x + q[2] * k, y + q[3] * k] : [x + W - q[0] * k, y + q[1] * k, x + W - q[2] * k, y + q[3] * k])); /* the back reads right way round from behind */
        return (b.art = { side, w: W, h: H }); } } }
  return (b.art = { side: null });
}
