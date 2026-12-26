// Detailed procedural phone interiors, laid out after the iFixit teardown photos
// (the photos are only a reference for where things sit; everything here is modelled).
//
// Everything is built in "viewer space": looking at the opened side, top of the phone up,
// +x to the viewer's right, +z towards the viewer. u runs 0→1 left→right, v 0→1 bottom→top,
// both across the usable interior. The whole group is turned round when the phone opens
// from the back.
//
// The file goes: materials, canvas textures, `makeTools` (the parts every phone is made of),
// then one layout function per `look.backLayout`.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MM, rng, canvasTexture, slab, lens, logoMesh, mats } from './kit.js';

const PX = 14; // canvas pixels per millimetre for decals
const Z0 = 0.3 * MM; // top of the mid-plate
const BOARD = 0.8; // thickness of a logic board, mm

const plain = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** Interior metals catch much less light than the outside of the phone. */
const metal = (color, roughness) => {
  const m = plain(color, roughness, 1);
  m.userData.envScale = 0.5;
  return m;
};

const M = {
  shield: metal('#8E9297', 0.66),
  shieldDark: metal('#6F7378', 0.45),
  chassis: metal('#A9ADB2', 0.5),
  screw: metal('#5E6268', 0.3),
  screwLight: metal('#C4C7CC', 0.25),
  plastic: plain('#151618', 0.55, 0.05),
  pouch: plain('#101113', 0.62, 0.05),
  pcbEdge: plain('#0E1411', 0.7),
  chip: plain('#232427', 0.35, 0.3),
  gold: metal('#D2A64E', 0.25),
  flexOrange: plain('#C9731C', 0.35, 0.1),
  flexBlack: plain('#141416', 0.4, 0.05),
  coax: plain('#0B0B0C', 0.5),
  adhesive: plain('#BDBBB4', 0.85),
  connector: plain('#202124', 0.5, 0.2),
};

// ---------- procedural textures ----------

/** A canvas texture for a part `wmm` × `hmm` in size; `scale` raises the resolution for small print. */
const mmCanvas = (wmm, hmm, draw, scale = 1) => canvasTexture(Math.round(wmm * PX * scale), Math.round(hmm * PX * scale), draw);

function pcbTexture(wmm, hmm, seed) {
  const r = rng(seed);
  return mmCanvas(wmm, hmm, (g, W, H) => {
    g.fillStyle = '#0F1512'; g.fillRect(0, 0, W, H);
    // copper traces under solder mask
    g.strokeStyle = 'rgba(46,72,58,0.55)'; g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      let x = r() * W, y = r() * H;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        if (r() < 0.5) x += (r() - 0.5) * W * 0.25; else y += (r() - 0.5) * H * 0.25;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // passive parts and pads
    const cols = ['#20211F', '#8E7E5E', '#6E7174', '#2A2A28', '#4A3E2C', '#1A1A19'];
    for (let i = 0; i < (W * H) / 260; i++) {
      const x = r() * W, y = r() * H;
      const big = r() < 0.08;
      const w = big ? 10 + r() * 22 : 2 + r() * 6, h = big ? 8 + r() * 18 : 1.5 + r() * 3;
      const rot = r() < 0.5;
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      g.fillRect(x, y, rot ? h : w, rot ? w : h);
      if (!big && r() < 0.6) {
        g.fillStyle = 'rgba(190,160,90,0.7)';
        rot ? (g.fillRect(x, y - 1, h, 1.2), g.fillRect(x, y + w, h, 1.2)) : (g.fillRect(x - 1, y, 1.2, h), g.fillRect(x + w, y, 1.2, h));
      }
    }
    // gold test points and via rings
    for (let i = 0; i < (W * H) / 16000; i++) {
      g.fillStyle = '#B8964E';
      g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 1.6, 0, Math.PI * 2); g.fill();
    }
    // a few square gold grounding pads
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#A88A48';
      g.fillRect(r() * W, r() * H, 10 + r() * 14, 8 + r() * 10);
    }
  });
}

/** Transparent decal for a shield can: vent holes, dimples, an optional printed marking. */
function shieldDecal(wmm, hmm, { holes = 0, seed = 1, mark = null }) {
  const r = rng(seed);
  return mmCanvas(wmm, hmm, (g, W, H) => {
    // soft stamping marks
    g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 2;
    g.strokeRect(6, 6, W - 12, H - 12);
    for (let i = 0; i < holes; i++) {
      const x = W * (0.12 + r() * 0.76), y = H * (0.12 + r() * 0.76);
      g.fillStyle = 'rgba(12,12,14,0.95)';
      g.beginPath(); g.arc(x, y, 0.55 * PX, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, 0.62 * PX, Math.PI * 0.9, Math.PI * 1.7); g.stroke();
    }
    if (mark) {
      g.fillStyle = 'rgba(40,42,46,0.55)';
      g.font = `600 ${Math.round(PX * 1.1)}px ui-monospace, monospace`;
      g.fillText(mark, W * 0.12, H * 0.85);
    }
  });
}

const barcodeTexture = (seed, lines) => (wmm, hmm) => mmCanvas(wmm, hmm, (g, W, H) => {
  const r = rng(seed);
  g.fillStyle = '#F2F2EE'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#111';
  const rowH = 0.84 / lines.length;
  lines.forEach((line, k) => {
    const y0 = H * (0.08 + k * rowH), bh = H * rowH * 0.55;
    let x = W * 0.06;
    while (x < W * 0.94) {
      const bw = 1 + Math.floor(r() * 4);
      if (r() < 0.55) g.fillRect(x, y0, bw, bh);
      x += bw + 1;
    }
    g.font = `${Math.round(bh * 0.42)}px ui-monospace, monospace`;
    g.fillText(line, W * 0.06, y0 + bh + bh * 0.42);
  });
}, 1.5);

const grilleTexture = (wmm, hmm) => mmCanvas(wmm, hmm, (g, W, H) => {
  g.fillStyle = '#2C2D30'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#060607';
  const s = 0.7 * PX;
  for (let y = s; y < H - s / 2; y += s) for (let x = s + ((y / s) % 2) * s / 2; x < W - s / 2; x += s) {
    g.beginPath(); g.arc(x, y, s * 0.28, 0, Math.PI * 2); g.fill();
  }
});

function write(g, text, x, y, px, weight = 500) {
  g.font = `${weight} ${px}px system-ui, sans-serif`;
  g.fillText(text, x, y);
}

/** Fine print is drawn as grey hairlines — reads as small text without inventing any. */
function finePrint(g, x, y, w, rows, lh, color, seed) {
  const r = rng(seed);
  g.fillStyle = color;
  for (let i = 0; i < rows; i++) {
    let cx = x;
    const end = x + w * (0.55 + r() * 0.45);
    while (cx < end) {
      const ww = 6 + r() * 26;
      g.fillRect(cx, y + i * lh, Math.min(ww, end - cx), lh * 0.42);
      cx += ww + 4 + r() * 5;
    }
  }
}

// Battery and chip labels: each returns a `draw(ctx, W, H)`. Battery text is sized in hundredths of
// the label's width (`u`). The wording is our own, not the makers' artwork.

/** Two lines of text low on an iPhone's battery, fine print under them; `y` is a fraction of the height. */
const iphoneBatteryLabel = ({ lines, x, y, size, step, printGap, printRows, printStep, seed, bg = '#131416', print = 'rgba(220,220,216,0.32)' }) => (c, W, H) => {
  const u = W / 100;
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.fillStyle = '#DCDCD9';
  lines.forEach((line, i) => write(c, line, x * u, H * y + i * step * u, size * u));
  finePrint(c, x * u, H * y + (step + printGap) * u, (100 - 2 * x) * u, printRows, printStep * u, print, seed);
};

/** A phone maker's replaceable pack: big code, details, optional name and coloured band. */
const packLabel = ({ code, lines, logo, bg = '#131416', ink = '#E4E4E1', band }) => (c, W, H) => {
  const u = W / 100, y = H * 0.3;
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  if (band) { c.fillStyle = band; c.fillRect(0, H * 0.1, W, H * 0.08); }
  c.fillStyle = ink;
  if (logo) write(c, logo, 8 * u, y, 7 * u, 800);
  write(c, code, 8 * u, y + 14 * u, 11 * u, 800);
  lines.forEach((line, i) => write(c, line, 8 * u, y + 23 * u + i * 6.5 * u, 4.6 * u));
  finePrint(c, 8 * u, y + 26 * u + lines.length * 6.5 * u, 84 * u, 6, 4.4 * u, 'rgba(220,220,216,0.3)', code.length * 13);
};

function redmiBatteryLabel(c, W, H) {
  const u = W / 100;
  c.fillStyle = '#131416'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#E9E9E6';
  write(c, 'mi', 6 * u, 13 * u, 7 * u, 700);
  write(c, 'BM46', 6 * u, 29 * u, 9 * u, 700);
  write(c, 'Li-ion Polymer Battery · 3.85 V', 6 * u, 35 * u, 3.2 * u);
  write(c, '4050 mAh · 15.6 Wh', 6 * u, 40 * u, 3.2 * u);
  finePrint(c, 6 * u, 46 * u, 86 * u, 12, 4.2 * u, 'rgba(225,225,222,0.32)', 21);
  c.strokeStyle = 'rgba(230,230,226,0.8)'; c.lineWidth = 0.5 * u;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc((9 + i * 8) * u, H - 12 * u, 2.6 * u, 0, Math.PI * 2); c.stroke(); }
  c.strokeRect(72 * u, 8 * u, 20 * u, 20 * u);
}

/** "A15 Bionic" on two lines, fine print below. Positions and sizes are fractions of the package. */
const chipLabel = (name, { x, size2, y2, printW, seed }) => (c, W, H) => {
  const [line1, line2 = ''] = name.split(' ');
  c.fillStyle = '#E4E4E1';
  write(c, line1, W * x, H * 0.45, W * 0.2, 600);
  write(c, line2.toUpperCase(), W * (x + 0.02), H * y2, W * size2);
  finePrint(c, W * x, H * (y2 + 0.12), W * printW, 2, H * 0.06, 'rgba(210,210,206,0.45)', seed);
};

// ---------- parts ----------

/**
 * The parts all layouts are built from, bound to one phone's size. Each adds itself to `g`.
 * Part sizes are in mm and heights (`z`) in mm above the mid-plate, except the points of
 * `flex` and `coax`, whose heights are mm above the plate's centre. Rectangles from `R` are in metres.
 */
function makeTools(phone, g, W, H, D, cornerR) {
  const IW = W - 3.2 * MM, IH = H - 3.2 * MM;
  const room = D / 2 - 1.4 * MM; // metres between the mid-plate and the lifted cover
  const up = (z) => Z0 + z * MM;

  // everything inside has to stay within the frame's rounded opening, or square corners poke through it
  const inA = W / 2 - 1.5 * MM, inB = H / 2 - 1.5 * MM, inR = Math.max(cornerR - 1.5 * MM, 0.5 * MM);
  const outside = (x, y) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (ax > inA || ay > inB) return true;
    const cx = inA - inR, cy = inB - inR;
    return ax > cx && ay > cy && Math.hypot(ax - cx, ay - cy) > inR;
  };
  // shrink a rectangle (from the side facing the nearest corner) until all four corners are inside the opening
  const fit = (r) => {
    const step = 0.2 * MM;
    for (let i = 0; i < 400; i++) {
      const bad = [[1, 1], [1, -1], [-1, 1], [-1, -1]].find(([sx, sy]) => outside(r.x + sx * r.w / 2, r.y + sy * r.h / 2));
      if (!bad) break;
      const [sx, sy] = bad;
      // trim whichever side is closer to the rounded corner's straight edge; thin strips are shortened instead
      const overX = Math.abs(r.x + sx * r.w / 2) - (inA - inR), overY = Math.abs(r.y + sy * r.h / 2) - (inB - inR);
      const wide = r.w > 1 * MM, tall = r.h > 1 * MM;
      if (wide && (overX < overY || !tall)) { r.w -= step; r.x -= sx * step / 2; }
      else if (tall) { r.h -= step; r.y -= sy * step / 2; }
      else break;
    }
    return r;
  };
  /** u,v rectangle → centre and size in metres, trimmed to the opening. */
  const R = (u0, v0, u1, v1) => fit({ x: ((u0 + u1) / 2 - 0.5) * IW, y: ((v0 + v1) / 2 - 0.5) * IH, w: (u1 - u0) * IW, h: (v1 - v0) * IH });
  const P = (u, v) => new THREE.Vector2((u - 0.5) * IW, (v - 0.5) * IH);

  /** Add a mesh at x, y, z (metres). `solid` also makes it cast and receive shadows. */
  const place = (geo, mat, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const shadows = (o) => o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  const solid = (...args) => {
    const m = place(...args);
    shadows(m);
    return m;
  };

  /** Rounded box `t` thick standing at height `z`; returns the height of its top. */
  const box = (r, t, mat, z = 0, rad = 0.35) => {
    const T = Math.min(t * MM, room);
    solid(new RoundedBoxGeometry(r.w, r.h, T, 2, Math.min(rad * MM, T / 2 - 1e-5, r.w / 2, r.h / 2)), mat, r.x, r.y, up(z) + T / 2);
    return z + T / MM;
  };
  const decal = (r, map, z, opaque = false) => {
    const mat = new THREE.MeshStandardMaterial({ map, transparent: !opaque, roughness: opaque ? 0.8 : 0.6, metalness: 0, depthWrite: opaque });
    place(new THREE.PlaneGeometry(r.w, r.h), mat, r.x, r.y, up(z + 0.02));
  };
  /** Transparent print covering `r`, drawn by `draw(ctx, w, h)`. */
  const print = (r, z, draw) => decal(r, mmCanvas(r.w / MM, r.h / MM, draw, 2), z);
  /** Opaque sticker or grille; `texture(wmm, hmm)` makes its picture. */
  const sticker = ([u0, v0, u1, v1], z, texture) => decal(R(u0, v0, u1, v1), texture((u1 - u0) * IW / MM, (v1 - v0) * IH / MM), z, true);

  const screws = (z, points, mat = M.screw) => {
    for (const [u, v] of points) {
      const { x, y } = P(u, v);
      solid(new THREE.CylinderGeometry(0.85 * MM, 0.9 * MM, 0.35 * MM, 20), mat, x, y, up(z + 0.18)).rotation.x = Math.PI / 2;
      for (const turn of [0, Math.PI / 2]) place(new THREE.PlaneGeometry(0.9 * MM, 0.18 * MM), M.coax, x, y, up(z + 0.37)).rotation.z = 0.6 + turn;
    }
  };
  /** Shield can with its decal; returns the height of its top. */
  const shield = (u0, v0, u1, v1, t, { mat = M.shield, z = BOARD, ...marks }) => {
    const r = R(u0, v0, u1, v1);
    const top = box(r, t, mat, z, 0.5);
    decal(r, shieldDecal(r.w / MM, r.h / MM, marks), top);
    return top;
  };
  const pcb = (u0, v0, u1, v1, seed) => {
    const r = R(u0, v0, u1, v1), t = BOARD * MM;
    const top = new THREE.MeshStandardMaterial({ map: pcbTexture(r.w / MM, r.h / MM, seed), roughness: 0.55, metalness: 0.15 });
    solid(new THREE.BoxGeometry(r.w, r.h, t), [M.pcbEdge, M.pcbEdge, M.pcbEdge, M.pcbEdge, top, M.pcbEdge], r.x, r.y, Z0 + t / 2);
    // raised passives so the board has real relief when light rakes across it
    const n = Math.round((r.w * r.h) / (MM * MM) / 9);
    const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 }), n);
    const rr = rng(seed * 7 + 3);
    const part = new THREE.Object3D(), col = new THREE.Color();
    const palette = ['#1E1F21', '#B39A6C', '#8E9194', '#2B2B29'];
    for (let i = 0; i < n; i++) {
      // the order of the random draws decides the board's look
      const big = rr() < 0.06;
      const sx = big ? 1.6 + rr() * 2.4 : 0.35 + rr() * 0.6, sy = big ? 1.2 + rr() * 2 : 0.2 + rr() * 0.3, sz = big ? 0.45 : 0.25 + rr() * 0.2;
      part.scale.set(sx * MM, sy * MM, sz * MM);
      part.rotation.z = rr() < 0.5 ? Math.PI / 2 : 0;
      part.position.set(r.x + (rr() - 0.5) * (r.w - 1 * MM), r.y + (rr() - 0.5) * (r.h - 1 * MM), Z0 + t + sz * MM / 2);
      part.updateMatrix();
      parts.setMatrixAt(i, part.matrix);
      parts.setColorAt(i, col.set(palette[Math.floor(rr() * palette.length)]));
    }
    parts.castShadow = true;
    g.add(parts);
  };
  const connector = (u0, v0, u1, v1, z = BOARD) => {
    const r = R(u0, v0, u1, v1);
    box(r, 0.7, M.connector, z, 0.15);
    place(new THREE.PlaneGeometry(r.w * 0.86, r.h * 0.3), M.gold, r.x, r.y, up(z + 0.72));
  };
  /** Flat flex cable along a path of [u, v, z] points. */
  const flex = (points, widthMm, mat) => {
    const w = widthMm * MM;
    for (let i = 1; i < points.length; i++) {
      const [[ua, va, za], [ub, vb, zb]] = [points[i - 1], points[i]];
      const a = P(ua, va), b = P(ub, vb);
      const len = Math.hypot(b.x - a.x, b.y - a.y) + w * 0.5;
      const m = solid(new THREE.BoxGeometry(len, w, 0.12 * MM), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (za + zb) / 2 * MM);
      m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      m.rotation.y = -Math.atan2((zb - za) * MM, len) * Math.cos(m.rotation.z);
    }
  };
  const coax = (points) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([u, v, z]) => new THREE.Vector3(...P(u, v), z * MM)));
    solid(new THREE.TubeGeometry(curve, 48, 0.45 * MM, 8), M.coax, 0, 0, 0);
  };
  const camera = (u, v, sizeMm, top, lenses = 1) => {
    const zTop = Z0 + Math.min(top * MM, room), h = zTop - Z0;
    const r = fit({ x: (u - 0.5) * IW, y: (v - 0.5) * IH, w: sizeMm * MM, h: sizeMm * MM });
    const s = Math.min(r.w, r.h);
    solid(new RoundedBoxGeometry(s, s, h, 2, 0.6 * MM), M.plastic, r.x, r.y, Z0 + h / 2);
    for (let i = 0; i < lenses; i++) {
      const l = lens(s * (lenses > 1 ? 0.2 : 0.3), 0.5 * MM);
      l.position.set(r.x + (i - (lenses - 1) / 2) * s * 0.45, r.y, zTop + 0.1 * MM);
      shadows(l);
      g.add(l);
    }
  };
  /**
   * The battery pouch, where `teardown.parts` puts it, with the label drawn by `drawLabel`.
   * `mark`: maker's logo, x/y as fractions of the pack from its centre, size in mm.
   * `tabs`: black pull tabs under the bottom edge at ±x, x/w as fractions of its width, len/drop in mm.
   */
  const battery = (drawLabel, { mark, tabs } = {}) => {
    const p = phone.teardown.parts.find((q) => q.id === 'battery');
    const r = R(p.u, p.v, p.u + p.w, p.v + p.h);
    const zTop = Z0 + Math.min(room, 3.2 * MM) - 0.1 * MM, t = zTop - Z0 - 0.15 * MM;
    const b = new THREE.Group();
    b.position.set(r.x, r.y, up(0.15) + t / 2);
    b.userData.liftDir = 1; // viewer space: +z is always towards the viewer
    place(slab(r.w, r.h, 1.6 * MM, t, 0.5 * MM), M.pouch, 0, 0, 0, b);
    const lw = r.w - 1.2 * MM, lh = r.h - 1.2 * MM;
    const label = new THREE.MeshStandardMaterial({ map: mmCanvas(lw / MM, lh / MM, drawLabel, 2), roughness: 0.7, metalness: 0, envMapIntensity: 0.3 });
    place(new THREE.PlaneGeometry(lw, lh), label, 0, 0, t / 2 + 0.03 * MM, b);
    if (mark) {
      const logo = logoMesh(mark.name, mark.size * MM, plain(mark.color, 0.5));
      logo.scale.x *= -1; // read from the front, not from behind
      logo.position.set(mark.x * r.w, mark.y * r.h, t / 2 + 0.06 * MM);
      b.add(logo);
    }
    if (tabs) {
      for (const x of [-tabs.x, tabs.x]) place(new THREE.PlaneGeometry(r.w * tabs.w, tabs.len * MM), M.flexBlack, x * r.w, -r.h / 2 - tabs.drop * MM, -t / 2 + 0.1 * MM, b);
    }
    shadows(b);
    g.add(b);
    // adhesive strips left behind on the mid-plate when the battery comes out
    for (const side of [-1, 1]) place(new THREE.PlaneGeometry(r.w * 0.16, r.h * 0.8), M.adhesive, r.x + side * r.w * 0.22, r.y, up(0.05));
    return b;
  };

  // iPhone parts

  const chip = (r, label) => print(r, box(r, 0.7, M.chip, BOARD, 0.2), chipLabel(phone.specs.processor.chip, label));
  /** Taptic Engine block with its printed name. */
  const taptic = (r, { size = 0.24, x = 0.2, y2 = 0.76 } = {}) => print(r, box(r, 2.0, M.plastic, 0, 0.5), (c, w, h) => {
    c.fillStyle = '#E8E8E4';
    write(c, 'TAPTIC', w * x, h * 0.46, h * size, 700);
    write(c, 'ENGINE', w * x, h * y2, h * size, 700);
  });
  const loudspeaker = (r, t, grille, screwPoints) => {
    const top = box(r, t, M.shieldDark, 0, 0.5);
    sticker(grille, top, grilleTexture);
    screws(top, screwPoints, M.screwLight);
  };

  // parts of the removable-battery phones

  const bay = (u0, v0, u1, v1) => {
    const w = 0.012;
    for (const e of [R(u0 - w, v0 - w, u1 + w, v0), R(u0 - w, v1, u1 + w, v1 + w), R(u0 - w, v0, u0, v1), R(u1, v0, u1 + w, v1)]) box(e, 3, M.plastic, 0, 0.2);
  };
  const simHolder = (u0, v0, u1, v1, label) => {
    const r = R(u0, v0, u1, v1);
    print(r, box(r, 0.7, M.shield, 0, 0.2), (c, w, h) => {
      c.fillStyle = '#C9A04C';
      for (let i = 0; i < 6; i++) c.fillRect(w * (0.2 + (i % 3) * 0.22), h * (0.25 + Math.floor(i / 3) * 0.3), w * 0.13, h * 0.18);
      c.fillStyle = 'rgba(30,30,32,0.8)';
      write(c, label, w * 0.06, h * 0.93, h * 0.16, 700);
      c.strokeStyle = 'rgba(40,40,44,0.5)'; c.lineWidth = 3; c.strokeRect(3, 3, w - 6, h - 6);
    });
  };
  const cardSlot = (u0, v0, u1, v1) => {
    const r = R(u0, v0, u1, v1);
    box(r, 0.6, M.shieldDark, 0, 0.15);
    place(new THREE.PlaneGeometry(r.w * 0.8, 0.5 * MM), M.coax, r.x, r.y - r.h / 2 + 0.6 * MM, up(0.62));
  };
  const contacts = (u, v, n) => {
    const { x, y } = P(u, v);
    for (let i = 0; i < n; i++) solid(new THREE.BoxGeometry(1.2 * MM, 2.2 * MM, 0.6 * MM), M.gold, x + (i - (n - 1) / 2) * 2.4 * MM, y, up(0.3));
  };
  const flashLed = (u, v) => {
    const { x, y } = P(u, v);
    solid(new THREE.BoxGeometry(2.2 * MM, 2.2 * MM, 0.8 * MM), mats.flash, x, y, up(1.6));
  };

  // a bare aluminium rear case under everything (6 Plus, 7 Plus)
  const bareCase = () => solid(slab(inA * 2, inB * 2, inR, 0.12 * MM), M.chassis, 0, 0, up(-0.04));

  return { R, place, up, box, sticker, screws, shield, pcb, connector, flex, coax, camera, battery, chip, taptic, loudspeaker, bay, simHolder, cardSlot, contacts, flashLed, bareCase };
}

// ---------- layouts, one per look.backLayout; each returns the battery ----------

/** Redmi Note 3, back cover off (viewed from behind). */
function redmi({ R, box, sticker, screws, shield, pcb, connector, flex, coax, camera, battery }) {
  // top: black plastic antenna cover over the board
  const cover = box(R(0.03, 0.935, 0.97, 0.99), 2.2, M.plastic, 0, 0.4);
  screws(cover, [[0.08, 0.962], [0.92, 0.962]]);
  // main board fills the top third, the rear camera module pokes through
  pcb(0.03, 0.62, 0.97, 0.935, 11);
  camera(0.445, 0.885, 9.5, 2.6);
  shield(0.05, 0.69, 0.25, 0.8, 0.5, { holes: 6, seed: 4 });
  const soc = shield(0.53, 0.64, 0.77, 0.86, 0.55, { seed: 5 });
  shield(0.56, 0.865, 0.84, 0.925, 0.5, { holes: 3, seed: 6 });
  shield(0.79, 0.7, 0.94, 0.8, 0.5, { holes: 4, seed: 7 });
  shield(0.42, 0.635, 0.52, 0.71, 0.45, { holes: 2, seed: 8 });
  // serial sticker on the big can
  sticker([0.57, 0.7, 0.75, 0.77], soc + 0.01, barcodeTexture(9, ['SN 1234 5678 90', 'IMEI 86 000000 000000']));
  // board-to-board connectors with orange flex
  connector(0.26, 0.64, 0.4, 0.675);
  connector(0.8, 0.64, 0.93, 0.675);
  flex([[0.33, 0.655, 1.9], [0.33, 0.61, 1.6], [0.27, 0.58, 3.1]], 4, M.flexOrange);
  flex([[0.86, 0.655, 1.9], [0.93, 0.6, 1.2], [0.94, 0.3, 0.6]], 3, M.flexOrange);
  // fingerprint sensor flex (black) snaking up from the cover
  flex([[0.1, 0.66, 1.8], [0.2, 0.64, 1.9], [0.24, 0.6, 2.4]], 2.4, M.flexBlack);
  // antenna coax down the right edge to the sub-board
  coax([[0.95, 0.66, 1.5], [0.955, 0.4, 1.0], [0.95, 0.12, 1.2]]);
  screws(BOARD, [[0.08, 0.64], [0.94, 0.9], [0.5, 0.92]], M.screwLight);
  // bottom speaker / antenna enclosure
  const speaker = box(R(0.03, 0.012, 0.97, 0.095), 2.2, M.plastic, 0, 0.5);
  sticker([0.34, 0.03, 0.66, 0.08], speaker, grilleTexture);
  screws(speaker, [[0.07, 0.05], [0.93, 0.05]]);
  box(R(0.8, 0.035, 0.86, 0.07), 0.3, M.gold, speaker, 0.1); // spring contacts
  return battery(redmiBatteryLabel);
}

/** iPhone 13 mini / 13 / 11, display off (viewed from the front). */
function iphone13({ R, place, up, box, screws, shield, pcb, connector, flex, camera, battery, chip, taptic, loudspeaker }, { specs }) {
  // logic board runs down the left side, the chip's package exposed
  pcb(0.035, 0.3, 0.32, 0.975, 31);
  chip(R(0.07, 0.53, 0.29, 0.69), { x: 0.2, size2: 0.09, y2: 0.6, printW: 0.6, seed: 3 });
  shield(0.06, 0.72, 0.3, 0.8, 0.45, { seed: 32, mat: M.shieldDark });
  shield(0.06, 0.34, 0.3, 0.48, 0.45, { seed: 33 });
  for (const v of [0.83, 0.88]) for (const u of [0.08, 0.2]) connector(u, v, u + 0.1, v + 0.035);
  connector(0.2, 0.49, 0.3, 0.52);
  screws(BOARD, [[0.07, 0.95], [0.28, 0.95], [0.07, 0.31]]);

  // top: TrueDepth / front camera modules and the big rear-camera bracket
  camera(0.3, 0.955, 6, 2.1);
  camera(0.55, 0.965, 7, 2.1, 2);
  const bracket = shield(0.44, 0.785, 0.9, 0.94, 0.5, { seed: 34, z: 1.5 });
  screws(bracket, [[0.8, 0.9], [0.8, 0.83]], M.screwLight);
  shield(0.2, 0.885, 0.38, 0.935, 0.4, { seed: 35, mat: M.shieldDark, z: 1.2 });
  // flex cables linking board to battery connector and cameras
  flex([[0.3, 0.81, 1.5], [0.4, 0.78, 1.6], [0.42, 0.765, 1.4]], 3, M.flexBlack);
  flex([[0.3, 0.87, 1.5], [0.45, 0.86, 2.0]], 2.5, M.flexBlack);
  connector(0.36, 0.73, 0.45, 0.76);

  // SIM reader
  const sim = R(0.05, 0.17, 0.32, 0.29);
  box(sim, 0.9, M.shield, 0, 0.3);
  for (const x of [-0.2, 0.2]) for (const y of [-2.4, 0, 2.4]) place(new THREE.PlaneGeometry(2.2 * MM, 1.4 * MM), M.gold, sim.x + x * sim.w, sim.y + y * MM, up(0.92));
  // bottom: Taptic Engine left, loudspeaker right, Lightning port between them
  taptic(R(0.09, 0.055, 0.36, 0.14));
  loudspeaker(R(0.66, 0.015, 0.97, 0.14), 2.1, [0.7, 0.03, 0.93, 0.12], [[0.7, 0.13], [0.94, 0.13]]);
  box(R(0.38, 0.012, 0.64, 0.06), 1.3, M.shield, 0, 0.4);
  flex([[0.38, 0.1, 1.0], [0.5, 0.14, 1.0], [0.64, 0.12, 1.0]], 2.5, M.flexBlack);

  // the L-shaped pack is approximated as a rectangle
  const lines = ['Rechargeable Li-ion Battery', `${specs.batteryMah} mAh`];
  return battery(iphoneBatteryLabel({ lines, x: 10, y: 0.74, size: 3.6, step: 5, printGap: 4, printRows: 5, printStep: 4, seed: 41 }),
    { mark: { name: 'apple', x: -0.3, y: -0.12, size: 5.5, color: '#DCDCD9' }, tabs: { x: 0.25, w: 0.18, len: 4, drop: 1.4 } });
}

/** iPhone 17 Pro, display off (viewed from the front): board under the camera plateau, battery filling the rest. */
function iphone17pro({ R, box, screws, shield, pcb, connector, flex, camera, battery, chip, taptic, loudspeaker }, { specs }) {
  pcb(0.04, 0.74, 0.6, 0.975, 47);
  chip(R(0.12, 0.8, 0.38, 0.93), { x: 0.16, size2: 0.14, y2: 0.64, printW: 0.66, seed: 5 });
  shield(0.4, 0.78, 0.58, 0.95, 0.45, { seed: 48, mat: M.shieldDark });
  for (const u of [0.08, 0.24, 0.4]) connector(u, 0.75, u + 0.1, 0.775);
  screws(BOARD, [[0.07, 0.95], [0.56, 0.95], [0.07, 0.77]]);

  // the three 48 MP cameras sit behind the board's right end (top left when seen from the back)
  const cams = shield(0.6, 0.72, 0.97, 0.975, 0.4, { seed: 49, z: 0.4 });
  for (const [u, v] of [[0.7, 0.92], [0.7, 0.79], [0.88, 0.855]]) camera(u, v, 8.5, 2.6);
  screws(cams, [[0.95, 0.74]], M.screwLight);
  // front camera and Face ID along the top edge, in the island's place
  camera(0.5, 0.955, 3.5, 1.8);
  flex([[0.3, 0.74, 1.4], [0.32, 0.7, 1.6], [0.36, 0.69, 1.4]], 4, M.flexBlack);
  connector(0.32, 0.665, 0.42, 0.69);

  // bottom: Taptic Engine left, loudspeaker right, USB-C between them
  taptic(R(0.06, 0.03, 0.36, 0.12));
  box(R(0.4, 0.015, 0.6, 0.07), 1.4, M.shield, 0, 0.4);
  loudspeaker(R(0.64, 0.02, 0.95, 0.12), 2.1, [0.67, 0.035, 0.92, 0.105], [[0.66, 0.11], [0.93, 0.11]]);
  flex([[0.38, 0.12, 1.0], [0.5, 0.14, 1.0], [0.64, 0.12, 1.0]], 2.5, M.flexBlack);

  const lines = ['Rechargeable Li-ion Battery', `${specs.batteryMah} mAh`];
  return battery(iphoneBatteryLabel({ lines, x: 9, y: 0.8, size: 3.2, step: 4.5, printGap: 3.5, printRows: 4, printStep: 3.6, seed: 51 }),
    { mark: { name: 'apple', x: -0.32, y: 0.18, size: 6, color: '#DCDCD9' }, tabs: { x: 0.28, w: 0.16, len: 4, drop: 1.4 } });
}

/**
 * iPhone 6 Plus / 7 Plus, display off (viewed from the front): logic board down the right edge,
 * big battery on the left, Lightning + speaker at the bottom.
 */
function iphonePlus({ R, bareCase, box, screws, shield, pcb, connector, flex, camera, battery, taptic, loudspeaker }, { specs, look }) {
  const is7 = look.backLayout === 'iphone7p';
  const seed = is7 ? 70 : 60;
  bareCase();
  pcb(0.69, 0.28, 0.965, 0.975, seed + 1);
  shield(0.71, 0.58, 0.95, 0.76, 0.45, { seed: seed + 2, mark: specs.processor.chip.toUpperCase() });
  shield(0.71, 0.4, 0.95, 0.54, 0.4, { seed: seed + 3, mat: M.shieldDark });
  shield(0.71, 0.3, 0.95, 0.37, 0.35, { seed: seed + 4 });
  for (const v of [0.79, 0.825, 0.86]) connector(0.72, v, 0.83, v + 0.02);
  screws(BOARD, [[0.71, 0.96], [0.94, 0.96], [0.71, 0.29]], M.screwLight);
  // rear camera(s) at the top right, front camera and earpiece bracket top centre
  camera(0.86, 0.915, is7 ? 11 : 8, 2.5, is7 ? 2 : 1);
  shield(0.3, 0.9, 0.62, 0.97, 0.4, { holes: 3, seed: 65, z: 1.1 });
  camera(0.4, 0.935, 4, 1.6);
  // battery connector flex over to the board
  flex([[0.62, 0.8, 2.2], [0.68, 0.78, 1.8], [0.74, 0.7, 1.2]], 3, M.flexBlack);
  // bottom: Lightning port, loudspeaker, and on the 7 Plus a Taptic Engine
  box(R(0.36, 0.012, 0.64, 0.075), 1.4, M.shield, 0, 0.4);
  loudspeaker(R(0.68, 0.015, 0.965, 0.12), 2.0, [0.72, 0.03, 0.93, 0.1], [[0.7, 0.11], [0.94, 0.11]]);
  if (is7) taptic(R(0.06, 0.02, 0.3, 0.1), { size: 0.26, x: 0.18, y2: 0.78 });
  else box(R(0.06, 0.88, 0.22, 0.95), 2.0, M.shieldDark, 0, 0.6); // vibration motor, top left
  flex([[0.34, 0.06, 1.2], [0.5, 0.11, 1.2], [0.7, 0.14, 1.4]], 2.5, M.flexOrange);

  return battery(iphoneBatteryLabel({
    lines: ['Li-ion Battery', `${specs.batteryMah} mAh · 3.8 V`],
    x: 10, y: 0.62, size: 4.2, step: 6, printGap: 5, printRows: 6, printStep: 4.4, seed: seed + 7,
    bg: '#16171A', print: 'rgba(220,220,216,0.3)',
  }), { tabs: { x: 0.25, w: 0.16, len: 5, drop: 1.8 } });
}

/** Motorola SLVR L7e, battery door off. */
function slvr({ R, box, sticker, screws, camera, battery, bay, contacts, simHolder, cardSlot }) {
  const top = box(R(0.03, 0.8, 0.97, 0.99), 2.2, M.plastic, 0, 0.4);
  camera(0.5, 0.89, 8, 2.6);
  sticker([0.12, 0.82, 0.3, 0.96], top, grilleTexture);
  const bottom = box(R(0.03, 0.01, 0.97, 0.15), 2.2, M.plastic, 0, 0.4);
  screws(top, [[0.85, 0.95], [0.85, 0.84]]);
  screws(bottom, [[0.12, 0.08], [0.88, 0.08]]);
  bay(0.07, 0.17, 0.93, 0.78);
  contacts(0.5, 0.765, 4);
  simHolder(0.22, 0.5, 0.78, 0.68, 'SIM');
  cardSlot(0.3, 0.3, 0.7, 0.42);
  return battery(packLabel({ code: 'BK60', lines: ['Li-ion · 3.7 V', '880 mAh'], bg: '#2A2C30', band: '#8E9298' }),
    { mark: { name: 'motorola', x: 0.28, y: 0.3, size: 5, color: '#9A9DA3' } });
}

/** Karbonn A7, back cover off. */
function karbonn({ R, box, sticker, screws, camera, battery, flashLed, bay, contacts, simHolder, cardSlot }) {
  const top = box(R(0.03, 0.8, 0.97, 0.99), 2.4, M.plastic, 0, 0.4);
  camera(0.5, 0.9, 9, 2.8);
  flashLed(0.68, 0.915); flashLed(0.68, 0.875);
  const bottom = box(R(0.03, 0.01, 0.97, 0.11), 2.4, M.plastic, 0, 0.4);
  sticker([0.35, 0.03, 0.65, 0.09], bottom, grilleTexture);
  screws(top, [[0.08, 0.96], [0.92, 0.96], [0.08, 0.83], [0.92, 0.83]]);
  screws(bottom, [[0.1, 0.06], [0.9, 0.06]]);
  bay(0.06, 0.13, 0.94, 0.79);
  contacts(0.82, 0.77, 3);
  simHolder(0.1, 0.45, 0.47, 0.68, 'SIM 1');
  simHolder(0.53, 0.45, 0.9, 0.68, 'SIM 2');
  cardSlot(0.1, 0.24, 0.45, 0.36);
  return battery(packLabel({ code: 'Li-ion', lines: ['Rechargeable battery · 3.7 V', '1420 mAh'], logo: 'KARBONN', bg: '#EDEBE6', ink: '#2A2A2C', band: '#1F5FA8' }));
}

/** Moto E (1st gen), back shell off: inner housing over the board, battery below. */
function motoe({ R, box, sticker, screws, shield, camera, battery, contacts }) {
  const housing = box(R(0.03, 0.66, 0.97, 0.985), 1.8, M.plastic, 0, 0.5);
  camera(0.5, 0.9, 8.5, housing + 0.5);
  // window in the housing shows a shield can
  shield(0.6, 0.8, 0.9, 0.92, 0.3, { holes: 4, seed: 51, z: housing - 0.1 });
  // micro-SIM and microSD slots, side by side on the housing
  box(R(0.55, 0.69, 0.9, 0.78), 0.6, M.shieldDark, housing, 0.15);
  box(R(0.1, 0.69, 0.4, 0.78), 0.6, M.shieldDark, housing, 0.15);
  sticker([0.07, 0.8, 0.36, 0.93], housing + 0.01, barcodeTexture(52, ['XT1022', 'MOTO E']));
  screws(housing, [[0.06, 0.7], [0.94, 0.7], [0.06, 0.96], [0.94, 0.96], [0.5, 0.68]]);
  contacts(0.2, 0.975, 3); contacts(0.8, 0.975, 2);
  box(R(0.03, 0.012, 0.97, 0.06), 1.8, M.plastic, 0, 0.4);
  return battery(packLabel({ code: 'Li-ion', lines: ['3.8 V · 1980 mAh · 7.5 Wh', 'Non-removable'] }),
    { mark: { name: 'motorola', x: 0.28, y: 0.3, size: 6, color: '#9A9DA3' } });
}

const LAYOUTS = { redmi, iphone13, iphone11: iphone13, iphone17pro, iphone6p: iphonePlus, iphone7p: iphonePlus, slvr, karbonn, motoe };

/** The inside of `phone` (W × H × D metres), seen from the side it opens on: 1 = front, -1 = back. */
export function buildDetailedInterior(phone, W, H, D, side, cornerR, outline = null) {
  const root = new THREE.Group();
  const plate = new THREE.Mesh(slab(W - 2.4 * MM, H - 2.4 * MM, Math.max(cornerR - 1.2 * MM, 1 * MM), 0.6 * MM, 0, outline), mats.plate);
  plate.receiveShadow = true;
  const g = new THREE.Group(); // viewer space
  if (side < 0) g.rotation.y = Math.PI;
  root.add(g, plate);

  const tools = makeTools(phone, g, W, H, D, cornerR);
  // chassis rim so the plate reads as a machined mid-frame
  for (const edge of [[0, 0, 1, 0.012], [0, 0.988, 1, 1], [0, 0, 0.018, 1], [0.982, 0, 1, 1]]) tools.box(tools.R(...edge), 1.6, M.chassis, 0, 0.2);
  const battery = LAYOUTS[phone.look.backLayout]?.(tools, phone) ?? null;
  return { group: root, battery };
}
