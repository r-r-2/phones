// Shared building blocks for the phone models: units, shapes, canvas textures and common parts.
// This module imports nothing from phone.js, so the traced-phone modules (which phone.js imports)
// can use it without running into an import cycle.

import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { LOGO_PATHS } from '../logos.js';

export const MM = 0.001;

/** Seeded Park–Miller random numbers in 0..1, so procedural textures come out the same every load. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ---- canvas textures ----

/**
 * A canvas texture `w` × `h` px, drawn by `draw(ctx, w, h)`.
 * With `px` the size is given in millimetres instead: the canvas gets `px` pixels per mm and
 * `draw` works in mm. Colour textures are sRGB; pass `srgb: false` for data maps (roughness).
 */
export function canvasTexture(w, h, draw, { px = 0, srgb = true, anisotropy = 8, flipY = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = px ? Math.round(w * px) : w;
  c.height = px ? Math.round(h * px) : h;
  const g = c.getContext('2d');
  if (px) g.scale(px, px);
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.flipY = flipY;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Start a rounded-rectangle path on a 2D canvas (fill or stroke it after). */
export function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// ---- shapes and geometry ----

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/**
 * Candybar outline with arched top and bottom edges (e.g. the SLVR), traced from product photos.
 * `o` (metres): top/bot = how far the arcs rise above their ends, cvTop/cvBot = height of the
 * corner curves, ch = corner width. The width and height stay exactly w × h.
 */
export function archedShape(w, h, o) {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, yT = h / 2, yB = -h / 2;
  const { top, bot, cvTop, cvBot, ch } = o;
  const half = x1 - ch;
  const mT = (2 * top) / half, mB = (2 * bot) / half; // arc slope at its ends, so corners join smoothly
  s.moveTo(x0 + ch, yB + bot);
  s.quadraticCurveTo(0, yB - bot, x1 - ch, yB + bot);
  s.quadraticCurveTo(x1, yB + bot + mB * ch, x1, yB + bot + cvBot);
  s.lineTo(x1, yT - top - cvTop);
  s.quadraticCurveTo(x1, yT - top - mT * ch, x1 - ch, yT - top);
  s.quadraticCurveTo(0, yT + top, x0 + ch, yT - top);
  s.quadraticCurveTo(x0, yT - top - mT * ch, x0, yT - top - cvTop);
  s.lineTo(x0, yB + bot + cvBot);
  s.quadraticCurveTo(x0, yB + bot + mB * ch, x0 + ch, yB + bot);
  return s;
}

/** Body outline: a traced custom outline when the design has one, else a rounded rectangle. */
export function outlineShape(w, h, r, outline = null) {
  return outline ? archedShape(w, h, outline) : roundedRectShape(w, h, r);
}

/** Add a horizontal stadium (two half-circles of radius `r`, centres ±`hw` apart on x) to a shape or path. */
export function pillArcs(p, hw, r) {
  p.absarc(hw, 0, r, -Math.PI / 2, Math.PI / 2, false);
  p.absarc(-hw, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  return p;
}

/** Map a flat geometry's UVs to 0..1 across a w × h box, so a texture drawn for the whole face lines up 1:1. */
export function bodyUVs(geo, w, h) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return geo;
}

/** Flat shape geometry with 0..1 UVs across its w × h bounds (for full-face decals). */
export function flatShape(shape, w, h, segments = 24) {
  return bodyUVs(new THREE.ShapeGeometry(shape, segments), w, h);
}

/** A thin rounded slab centred on z=0, thickness t. */
export function slab(w, h, r, t, bevel = 0, outline = null) {
  const g = new THREE.ExtrudeGeometry(outlineShape(w - bevel * 2, h - bevel * 2, Math.max(r - bevel, 0.0001), outline), {
    depth: Math.max(t - bevel * 2, 0.00001),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  });
  g.translate(0, 0, -(t - bevel * 2) / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * Millimetres measured on a product photo (x from the left edge, y from the top) → local x/y in metres
 * on a W × H phone. `fromBack`: the photo shows the back, so its left is the phone's +x.
 */
export function photoMm(W, H, fromBack = false) {
  const wmm = W / MM, hmm = H / MM;
  return fromBack
    ? (xmm, ymm) => new THREE.Vector2((wmm / 2 - xmm) * MM, (hmm / 2 - ymm) * MM)
    : (xmm, ymm) => new THREE.Vector2((xmm - wmm / 2) * MM, (hmm / 2 - ymm) * MM);
}

// ---- shared parts and materials ----

export const mats = {
  plate: new THREE.MeshStandardMaterial({ color: '#222326', roughness: 0.7, metalness: 0.25, envMapIntensity: 0.45 }),
  lens: new THREE.MeshPhysicalMaterial({ color: '#06070B', roughness: 0.03, metalness: 0, clearcoatRoughness: 0.02, specularIntensity: 0.3, clearcoat: 0.3, envMapIntensity: 1 }),
  lensRing: new THREE.MeshStandardMaterial({ color: '#9A9DA2', roughness: 0.18, metalness: 1 }),
  flash: new THREE.MeshStandardMaterial({ color: '#F4EDE2', roughness: 0.3, emissive: '#3a352c', emissiveIntensity: 0.2 }),
};
mats.lens.userData.envScale = 0.3;

/** A round camera lens: metal ring with dark glass in it, facing ±z. */
export function lens(radius, depth) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 32), mats.lensRing);
  ring.rotation.x = Math.PI / 2;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, depth + 0.0002, 32), mats.lens);
  glass.rotation.x = Math.PI / 2;
  g.add(ring, glass);
  return g;
}

/** Polished chrome trim. Each traced phone keeps its own tone; a touch of emission stands in for studio reflections. */
export function chrome(color, roughness, emissive, emissiveIntensity, envScale) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, emissive, emissiveIntensity });
  m.userData.envScale = envScale;
  return m;
}

function svgShapes(d) {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${d}"/></svg>`);
  return data.paths.flatMap((p) => SVGLoader.createShapes(p));
}

/** A flat logo mesh from an SVG path, `height` metres tall, facing -z (for a phone's back). */
export function logoMesh(name, height, mat) {
  const d = LOGO_PATHS[name];
  if (!d) return null;
  const geo = new THREE.ShapeGeometry(svgShapes(d), 12);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const s = height / (bb.max.y - bb.min.y);
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0); // centre it
  // flip y (SVG is y-down) and x (it is read from behind the phone)
  geo.scale(-s, -s, 1);
  mat.side = THREE.DoubleSide;
  return new THREE.Mesh(geo, mat);
}

/**
 * The Motorola batwing "M" on its own, `size` metres across. Simple Icons draws the mark as a disc
 * with the M cut out, so take the cut-outs (holes) as shapes: a dark M to sit on a chrome disc.
 */
export function batwing(size) {
  const shapes = svgShapes(LOGO_PATHS.motorola);
  const holes = shapes.flatMap((sh) => sh.holes.map((h) => new THREE.Shape(h.getPoints(24))));
  const geo = new THREE.ShapeGeometry(holes.length ? holes : shapes, 16);
  geo.translate(-12, -12, 0);
  geo.scale(size / 24, -size / 24, 1); // SVG is y-down
  return geo;
}
