// Procedural phone models built from the dimensions in phones.json.
// 1 scene unit = 1 metre. Phone local axes: +x right, +y up, +z out of the screen.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MM, rng, canvasTexture, roundRectPath, roundedRectShape, outlineShape, flatShape, slab, lens, logoMesh, mats } from './kit.js';
import { buildDetailedInterior } from './interior.js';
import { SLVR_OUTLINE, SLVR_SIDE, SLVR_BEZELS, slvrFront, slvrBack } from './slvr.js';
import { KARBONN_BEZELS, karbonnBody, karbonnFront, karbonnBack } from './karbonn.js';
import { MOTOE_BEZELS, motoeBody, motoeFront } from './motoe.js';
import { attachModel } from './modelPhone.js';
import { iphone17proMaterials } from './iphone17pro.js';

// painted finishes for model-based phones, keyed by look.backLayout
const SKINS = {
  iphone17pro: (phone) => {
    const { body, display, Glass, Lense, ring } = iphone17proMaterials(lockScreenTexture(phone, 1562 / 716, false).image);
    return { 'iphone17pro-textures': body, display, Glass, Lense, 'Frame ': ring, smooth: ['Frame '] };
  },
};

/** Rounded rect shape geometry with 0..1 UVs across its bounds. */
function flatRect(w, h, r) {
  return flatShape(roundedRectShape(w, h, r), w, h, 16);
}

function lockScreenTexture(phone, aspect, notch) {
  const W = 1024, H = Math.round(1024 * aspect);
  return canvasTexture(W, H, (ctx) => {
    const [a, b] = phone.look?.wallpaper ?? ['#334', '#112'];
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // soft light blobs
    const blob = (x, y, r, col) => {
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    };
    blob(W * 0.8, H * 0.25, W * 0.7, 'rgba(255,255,255,0.18)');
    blob(W * 0.1, H * 0.85, W * 0.8, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.font = '600 60px "Instrument Sans", system-ui, sans-serif';
    const when = phone.owned?.range?.split('–')[0]?.trim() || phone.owned?.label || '';
    ctx.fillText(when.toUpperCase(), W / 2, H * 0.17);
    ctx.font = '700 128px "Instrument Sans", system-ui, sans-serif';
    ctx.fillText(phone.name, W / 2, H * 0.17 + 144, W * 0.9);
    if (notch) {
      ctx.fillStyle = '#000';
      const nw = W * 0.42, nh = H * 0.045;
      roundRectPath(ctx, (W - nw) / 2, -nh, nw, nh * 2, nh * 0.8);
      ctx.fill();
    }
  });
}

// Bezels (side, top, bottom) in mm and corner radius as a fraction of the width, per design
const BEZELS = {
  default: [3.8, 16, 12],
  iphone13: [1.9, 1.9, 1.9],
  iphone11: [4.2, 4.2, 4.2], // LCD: thicker even bezel than the OLED 13
  iphone6p: [4.65, 18, 18],
  iphone7p: [4.7, 18, 18],
  redmi: [3.8, 16, 12],
  slvr: SLVR_BEZELS, // traced from the product photo (see slvr.js)
  karbonn: KARBONN_BEZELS, // traced (see karbonn.js)
  motoe: MOTOE_BEZELS, // traced (see motoe.js)
};
const CORNER = { iphone17pro: 0.185, iphone13: 0.17, iphone11: 0.18, iphone6p: 0.13, iphone7p: 0.13, redmi: 0.12, slvr: 0.2, karbonn: 0.16, motoe: 0.17 };
// full-screen designs: notch in the lock screen and a screen that follows the body's corners
const NOTCHED = new Set(['iphone13', 'iphone11']);
// designs with a traced outline / rounded-pill sides instead of a rounded rectangle
const OUTLINES = { slvr: SLVR_OUTLINE };
const SIDES = { slvr: SLVR_SIDE };
// designs whose whole body is modelled in their own module (frame, front glass, back cover)
const BODIES = { karbonn: karbonnBody, motoe: motoeBody };


/** Old-school feature-phone standby screen. */
function featureScreenTexture(phone, aspect) {
  const W = 352, H = Math.round(352 * aspect);
  return canvasTexture(W, H, (g) => {
    const [a, b] = phone.look?.wallpaper ?? ['#2E5E9E', '#0C1830'];
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // status bar: signal bars + battery
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 5; i++) g.fillRect(10 + i * 7, 26 - i * 4, 5, 4 + i * 4);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
    g.strokeRect(W - 44, 12, 30, 14); g.fillRect(W - 14, 16, 3, 6); g.fillRect(W - 41, 15, 20, 8);
    g.textAlign = 'center';
    g.font = '700 64px system-ui, sans-serif';
    g.fillText('10:08', W / 2, H * 0.38);
    g.font = '600 22px system-ui, sans-serif';
    g.fillText((phone.owned?.label ?? '').toString(), W / 2, H * 0.47);
    g.font = '700 28px system-ui, sans-serif';
    g.fillText(phone.name.replace('Motorola ', ''), W / 2, H * 0.6, W * 0.9);
    // soft-key labels
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, H - 38, W, 38);
    g.fillStyle = '#fff'; g.font = '600 20px system-ui, sans-serif';
    g.textAlign = 'left'; g.fillText('Styles', 10, H - 12);
    g.textAlign = 'right'; g.fillText('Camera', W - 10, H - 12);
  });
}

function addFrontDetails(front, look, W, H, { bezelTop, bezelBottom, z }) {
  const layout = look.backLayout;
  const zt = z + 0.03 * MM;
  if (layout === 'iphone6p' || layout === 'iphone7p') {
    const dark = new THREE.MeshStandardMaterial({ color: '#0A0A0B', roughness: 0.6 });
    // earpiece slot, front camera, and the round home button
    const ear = new THREE.Mesh(new RoundedBoxGeometry(W * 0.14, 1.3 * MM, 0.2 * MM, 2, 0.1 * MM), dark);
    ear.position.set(0, H / 2 - bezelTop * 0.5, z);
    const cam = new THREE.Mesh(new THREE.CircleGeometry(1.1 * MM, 24), dark);
    cam.position.set(-W * 0.14, H / 2 - bezelTop * 0.5, zt);
    const hb = -H / 2 + bezelBottom * 0.5, hr = 5.5 * MM;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.35 * MM, 12, 48), new THREE.MeshStandardMaterial({ color: '#7A7D82', metalness: 1, roughness: 0.3 }));
    ring.position.set(0, hb, z);
    const btnFace = new THREE.Mesh(new THREE.CircleGeometry(hr - 0.2 * MM, 48), new THREE.MeshPhysicalMaterial({ color: '#101113', roughness: 0.25, clearcoat: 0.5 }));
    btnFace.position.set(0, hb, z - 0.1 * MM);
    front.add(ear, cam, ring, btnFace);
    if (layout === 'iphone7p') ring.material.color.set('#1B1C1E'); // 7 Plus: solid-state button, no steel ring look
  } else if (layout === 'redmi') {
    const spk = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.16, 0.9 * MM), new THREE.MeshStandardMaterial({ color: '#B8BCC2', roughness: 0.5 }));
    spk.position.set(0, H / 2 - bezelTop / 2, zt);
    front.add(spk);
  } else if (layout === 'slvr') {
    slvrFront(front, W, H, z);
  } else if (layout === 'karbonn') {
    karbonnFront(front, W, H, z);
  } else if (layout === 'motoe') {
    motoeFront(front, W, H, z);
  }
}

function buildBackDetails(phone, W, H, backMat) {
  const g = new THREE.Group();
  const layout = phone.look?.backLayout;
  if (layout === 'iphone13') {
    // raised camera plateau in the top-left corner (as seen from behind: top-right in local coords)
    const size = 0.43 * W;
    const bump = new THREE.Mesh(slab(size, size, size * 0.26, 1.2 * MM, 0.3 * MM), backMat);
    const bx = W / 2 - size / 2 - 0.08 * W, by = H / 2 - size / 2 - 0.05 * W;
    bump.position.set(bx, by, -0.6 * MM);
    g.add(bump);
    const r = size * 0.19;
    const l1 = lens(r, 1.6 * MM); l1.position.set(bx + size * 0.2, by + size * 0.2, -1.3 * MM);
    const l2 = lens(r, 1.6 * MM); l2.position.set(bx - size * 0.2, by - size * 0.2, -1.3 * MM);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.07, size * 0.07, 0.4 * MM, 24), mats.flash);
    fl.rotation.x = Math.PI / 2; fl.position.set(bx - size * 0.22, by + size * 0.24, -1.25 * MM);
    g.add(l1, l2, fl);
    const logo = logoMesh('apple', 0.0135 * (W / 0.0642), new THREE.MeshStandardMaterial({ color: phone.look?.logo ?? '#A8182C', metalness: 1, roughness: 0.18 }));
    logo.position.set(0, 0.004, -0.08 * MM);
    g.add(logo);
  } else if (layout === 'iphone11') {
    // square glass plateau, two lenses stacked on the left (from behind), flash top-right
    const size = 0.46 * W;
    const bump = new THREE.Mesh(slab(size, size, size * 0.22, 1.1 * MM, 0.3 * MM), backMat);
    const bx = W / 2 - size / 2 - 0.07 * W, by = H / 2 - size / 2 - 0.07 * W;
    bump.position.set(bx, by, -0.55 * MM);
    const r = size * 0.17;
    const l1 = lens(r, 1.6 * MM); l1.position.set(bx + size * 0.2, by + size * 0.2, -1.3 * MM);
    const l2 = lens(r, 1.6 * MM); l2.position.set(bx + size * 0.2, by - size * 0.2, -1.3 * MM);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.07, size * 0.07, 0.4 * MM, 24), mats.flash);
    fl.rotation.x = Math.PI / 2; fl.position.set(bx - size * 0.22, by + size * 0.22, -1.2 * MM);
    const logo = logoMesh('apple', 0.016, new THREE.MeshStandardMaterial({ color: phone.look?.logo ?? '#3A3B3F', metalness: 1, roughness: 0.2 }));
    logo.position.set(0, -0.004, -0.08 * MM);
    g.add(bump, l1, l2, fl, logo);
  } else if (layout === 'iphone6p' || layout === 'iphone7p') {
    const is7 = layout === 'iphone7p';
    const r = 0.06 * W;
    const cx = W / 2 - 0.13 * W, cy = H / 2 - 0.085 * W;
    if (is7) {
      // dual-camera pill
      const pill = new THREE.Mesh(slab(r * 5.2, r * 2.6, r * 1.3, 0.7 * MM, 0.25 * MM), backMat);
      pill.position.set(cx - r * 1.3, cy, -0.3 * MM);
      const l1 = lens(r, 0.9 * MM); l1.position.set(cx, cy, -0.55 * MM);
      const l2 = lens(r, 0.9 * MM); l2.position.set(cx - r * 2.6, cy, -0.55 * MM);
      g.add(pill, l1, l2);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.15, 0.45 * MM, 12, 40), new THREE.MeshStandardMaterial({ color: '#8C8F94', metalness: 1, roughness: 0.25 }));
      ring.position.set(cx, cy, -0.3 * MM);
      const l = lens(r, 0.8 * MM); l.position.set(cx, cy, -0.35 * MM);
      g.add(ring, l);
    }
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.3 * MM, 24), mats.flash);
    fl.rotation.x = Math.PI / 2; fl.position.set(cx - r * (is7 ? 5.2 : 2.6), cy, -0.2 * MM);
    // antenna lines across the aluminium back
    const bandMat = new THREE.MeshStandardMaterial({ color: is7 ? '#232427' : '#45474B', roughness: 0.6 });
    for (const y of [H / 2 - 0.1 * H, -H / 2 + 0.1 * H]) {
      for (const dy of is7 ? [0] : [-0.9 * MM, 0.9 * MM]) {
        // the 7's lines sit in the corner curve, so they are shorter
        const band = new THREE.Mesh(new THREE.PlaneGeometry(W * (is7 ? 0.9 : 0.99), 0.5 * MM), bandMat);
        band.rotation.y = Math.PI; band.position.set(0, (is7 ? (y > 0 ? H / 2 - 0.03 * H : -H / 2 + 0.03 * H) : y) + dy, -0.04 * MM);
        g.add(band);
      }
    }
    const logo = logoMesh('apple', 0.019, new THREE.MeshStandardMaterial({ color: is7 ? '#18191B' : '#C9CBCE', metalness: 1, roughness: is7 ? 0.08 : 0.12 }));
    logo.position.set(0, 0.006, -0.08 * MM);
    g.add(fl, logo);
  } else if (layout === 'redmi') {
    const r = 0.075 * W;
    const cam = lens(r, 0.6 * MM); cam.position.set(0, H / 2 - 0.13 * H, -0.2 * MM); // near-flush
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.3 * MM, 24), mats.flash);
    fl.rotation.x = Math.PI / 2; fl.position.set(0, H / 2 - 0.13 * H - r * 2.1, -0.2 * MM);
    const fp = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.35 * MM, 12, 40), mats.lensRing);
    fp.position.set(0, H / 2 - 0.31 * H, -0.1 * MM);
    const stripMat = new THREE.MeshStandardMaterial({ color: '#DCDEE1', roughness: 0.6 });
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, 0.6 * MM), stripMat);
    s1.position.set(0, H / 2 - 0.06 * H, -0.05 * MM); s1.rotation.y = Math.PI;
    const s2 = s1.clone(); s2.position.y = -H / 2 + 0.06 * H;
    const logo = logoMesh('mi', 0.0042, new THREE.MeshStandardMaterial({ color: '#6E737A', metalness: 0.7, roughness: 0.3 }));
    logo.position.set(0, -H / 2 + 0.2 * H, -0.08 * MM);
    g.add(cam, fl, fp, s1, s2, logo);
  } else if (layout === 'slvr') {
    slvrBack(g, W, H);
  } else if (layout === 'karbonn') {
    karbonnBack(g, W, H);
  }
  // motoe: camera, dimple and mark are part of the domed cover (motoe.js)
  return g;
}

let brushedTex = null;
function brushedTexture() {
  brushedTex ??= canvasTexture(512, 512, (g, S) => {
    g.fillStyle = '#6a6a6a';
    g.fillRect(0, 0, S, S);
    const rnd = rng(11);
    for (let i = 0; i < 1400; i++) {
      const v = 80 + rnd() * 70;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(rnd() * S - 100, rnd() * S, 80 + rnd() * 400, 1);
    }
  }, { srgb: false, anisotropy: 1, repeat: true }); // a roughness map: linear data
  return brushedTex;
}

/** Side buttons, in the frame colour. */
function addButtons(root, layout, W, H, D, mat) {
  const btn = (len, x, y) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.9 * MM, len, D * 0.42, 3, 0.35 * MM), mat);
    m.position.set(x, y, 0);
    root.add(m);
  };
  const L = -W / 2 - 0.25 * MM, R = W / 2 + 0.25 * MM;
  if (layout === 'iphone13' || layout === 'iphone11' || layout === 'iphone6p' || layout === 'iphone7p') {
    btn(4.5 * MM, L, H / 2 - 17 * MM); // ring/silent switch
    btn(9 * MM, L, H / 2 - 29 * MM); // volume up
    btn(9 * MM, L, H / 2 - 41 * MM); // volume down
    btn(16 * MM, R, H / 2 - 33 * MM); // side button
  } else if (layout === 'redmi') {
    btn(22 * MM, R, H / 2 - 42 * MM); // volume rocker
    btn(10 * MM, R, H / 2 - 62 * MM); // power
  } else if (layout === 'slvr') {
    // positions from the product photos
    btn(11 * MM, L, H / 2 - 22.5 * MM); // volume
    btn(9 * MM, R, H / 2 - 18.5 * MM); // voice key
    btn(11 * MM, R, H / 2 - 72.5 * MM); // smart key
  }
}

/**
 * Teardown interiors are built on first need (opening the phone), not at page load.
 * `ensureInterior()` builds it once, adds it to the root and fills `interior` / `battery`;
 * it returns the interior, or null for a phone without a teardown.
 */
function lazyInterior(model, build) {
  model.ensureInterior = () => {
    if (!model.interior && build) {
      const inside = build();
      model.interior = inside.group;
      model.battery = inside.battery;
      model.root.add(inside.group);
    }
    return model.interior;
  };
  return model;
}

/** A phone whose exterior is a prepared .glb (look.model); the inside is still built in code. */
function buildModelPhone(phone, W, H, D) {
  const look = phone.look;
  const root = new THREE.Group();
  root.name = phone.id;
  const frame = new THREE.Group(), front = new THREE.Group(), back = new THREE.Group();
  root.add(frame, front, back);
  const ready = attachModel(`${import.meta.env.BASE_URL}${look.model}`, { frame, front }, SKINS[look.backLayout]?.(phone));
  const openSide = phone.teardown?.openFrom === 'back' ? -1 : 1;
  const build = phone.teardown && (() => buildDetailedInterior(phone, W, H, D, openSide, Math.min(W, H) * (CORNER[look.backLayout] ?? 0.12)));
  return lazyInterior({ root, cover: openSide === 1 ? front : back, front, back, interior: null, battery: null, openSide, dims: { W, H, D }, ready }, build);
}

/**
 * Build a phone. Returns { root, cover, front, back, interior, battery, openSide, dims, ensureInterior }
 * (plus `ready` for .glb phones). `root` is centred on the phone's middle; `interior`/`battery` stay null
 * until `ensureInterior()` is called.
 */
export function buildPhone(phone) {
  const { w, h, d } = phone.dimensionsMm;
  const W = w * MM, H = h * MM, D = d * MM;
  const look = phone.look ?? {};
  if (look.model) return buildModelPhone(phone, W, H, D);
  const r = Math.min(W, H) * (CORNER[look.backLayout] ?? 0.12);
  const root = new THREE.Group();
  root.name = phone.id;

  const bodyColor = look.frame ?? phone.color?.hex ?? '#222';
  const isMetalBack = (look.backMetalness ?? 0) > 0.5;
  // Anodised aluminium frame
  const frameMat = new THREE.MeshPhysicalMaterial({ color: bodyColor, metalness: 1, roughness: look.frameRoughness ?? 0.3, envMapIntensity: 1 });
  const backMat = isMetalBack
    // bead-blasted / brushed aluminium unibody back
    ? new THREE.MeshPhysicalMaterial({
      color: look.back, metalness: 1, roughness: look.backRoughness ?? 0.4, roughnessMap: brushedTexture(),
      anisotropy: 0.6, anisotropyRotation: 0, envMapIntensity: 1,
    })
    // colour-infused glass back: glossy, reflects the room
    : new THREE.MeshPhysicalMaterial({
      color: look.back ?? phone.color?.hex ?? '#222', metalness: 0, roughness: look.backRoughness ?? 0.08,
      // glass backs get a thin clearcoat; matte plastic backs don't
      clearcoat: (look.backRoughness ?? 0.08) > 0.25 ? 0 : 0.35, clearcoatRoughness: 0.05, specularIntensity: 0.35, envMapIntensity: 1,
    });
  // Colour-infused glass should read as its own colour, with only a soft sheen of the room on top
  if (!isMetalBack && (look.backRoughness ?? 0.08) <= 0.25) backMat.userData.envScale = 0.3;
  const frontMat = new THREE.MeshPhysicalMaterial({ color: look.front ?? '#050506', roughness: 0.12, clearcoat: 0.25, clearcoatRoughness: 0.05, specularIntensity: 0.4, envMapIntensity: 1 });
  // grazing reflections on the glass edge were drawing a bright outline round dark phones
  frontMat.userData.envScale = 0.35;

  // Frame ring (hollow so the interior shows once a cover is lifted)
  // the bevel grows the outline by bevelSize, so draw the shape that much smaller to keep the real width/height
  const outline = OUTLINES[look.backLayout] ?? null;
  const side = SIDES[look.backLayout];
  const bev = side?.bev ?? Math.min(0.9 * MM, D * 0.15), bs = side?.bs ?? bev * 0.6;
  const outer = outlineShape(W - 2 * bs, H - 2 * bs, r - bs, outline);
  // the bevel also grows into the hole, so the wall must be wider than both bevels: with the SLVR's wide bevel
  // the hole came out larger than the frame, which filled it in and hid the insides behind a solid plate
  const wall = Math.max(1.1 * MM, 2 * bs + 0.1 * MM);
  const inner = outlineShape(W - 2 * (wall - bs), H - 2 * (wall - bs), Math.max(r - wall + bs, 0.5 * MM), outline);
  // front/back plates sit inside the rounded edge when the sides are pill-shaped
  const plateInset = side ? 2 * bs + 0.3 * MM : 0.4 * MM;
  outer.holes.push(new THREE.Path(inner.getPoints(24)));
  const body = BODIES[look.backLayout]?.(W, H, D, { frameMat }) ?? null;
  let frame;
  if (body) {
    frame = body.frame;
  } else if (side) {
    // two shells (front and back housing) that meet in a fine groove round the middle,
    // like the real candybar: it reads as two thin halves rather than one thick block
    frame = new THREE.Group();
    const half = D / 2, hb = Math.min(bev, half * 0.35);
    const backShellMat = frameMat.clone(); backShellMat.color.set(look.back ?? bodyColor);
    for (const [sgn, mat] of [[1, frameMat], [-1, backShellMat]]) {
      const geo = new THREE.ExtrudeGeometry(outer, { depth: half - hb * 2, bevelEnabled: true, bevelThickness: hb, bevelSize: bs, bevelSegments: 4, curveSegments: 24 });
      geo.translate(0, 0, sgn > 0 ? hb : -half + hb);
      frame.add(new THREE.Mesh(geo, mat));
    }
  } else {
    const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: D - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bs, bevelSegments: 4, curveSegments: 24 });
    frameGeo.translate(0, 0, -(D - bev * 2) / 2);
    frame = new THREE.Mesh(frameGeo, frameMat);
  }
  root.add(frame);

  const glassT = body?.frontT ?? 0.8 * MM;
  // Front: glass + lit screen
  const front = new THREE.Group();
  front.add(body?.frontPlate ?? new THREE.Mesh(slab(W - plateInset, H - plateInset, r - 0.2 * MM, glassT, 0.25 * MM, outline), frontMat));
  const bz = BEZELS[look.backLayout] ?? BEZELS.default;
  const bezelSide = bz[0] * MM, bezelTop = bz[1] * MM, bezelBottom = bz[2] * MM;
  const sw = W - bezelSide * 2, sh = H - bezelTop - bezelBottom;
  const screenTex = look.backLayout === 'slvr' ? featureScreenTexture(phone, sh / sw) : lockScreenTexture(phone, sh / sw, NOTCHED.has(look.backLayout));
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, color: '#e4e4e4', toneMapped: false });
  const screenGeo = flatRect(sw, sh, NOTCHED.has(look.backLayout) ? r - bezelSide : 0.6 * MM);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.set(0, (bezelBottom - bezelTop) / 2, glassT / 2 + 0.02 * MM);
  front.add(screen);
  // cover glass over the lit screen: adds only reflections (black diffuse, additive)
  // only over the lit screen: across the bezels it read as a grey rim
  const sheen = new THREE.Mesh(screenGeo, new THREE.MeshPhysicalMaterial({
    color: '#000000', roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.35,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sheen.material.userData.keepEnv = true; // faint room reflection only; never washes out the screen
  sheen.position.set(0, (bezelBottom - bezelTop) / 2, glassT / 2 + 0.06 * MM);
  sheen.renderOrder = 2;
  front.add(sheen);
  addFrontDetails(front, look, W, H, { bezelTop, bezelBottom, z: glassT / 2 });
  front.position.z = D / 2 - glassT / 2;
  root.add(front);

  // Back cover
  const back = new THREE.Group();
  // a modelled body brings its own cover, placed in body coordinates
  back.add(body?.cover ?? new THREE.Mesh(slab(W - plateInset, H - plateInset, r - 0.2 * MM, glassT, 0.25 * MM, outline), backMat));
  const det = buildBackDetails(phone, W, H, backMat);
  det.position.z = body ? -D / 2 : -glassT / 2;
  back.add(det);
  back.position.z = body ? 0 : -D / 2 + glassT / 2;
  root.add(back);

  addButtons(root, look.backLayout, W, H, D, frameMat);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const openSide = phone.teardown?.openFrom === 'back' ? -1 : 1;
  // detailed interior laid out after iFixit teardowns (one branch per backLayout)
  const build = phone.teardown && (() => {
    const inside = buildDetailedInterior(phone, W, H, D, openSide, outline ? 14 * MM : body ? 12 * MM : r, outline);
    if (body?.interiorZ) inside.group.position.z = body.interiorZ;
    inside.group.traverse((o) => { if (o.isMesh) o.castShadow = true; }); // as the rest of the phone
    return inside;
  });
  return lazyInterior({ root, cover: openSide === 1 ? front : back, front, back, interior: null, battery: null, openSide, dims: { W, H, D } }, build);
}
