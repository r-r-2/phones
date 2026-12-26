import * as THREE from 'three';
import { buildPhone } from '../scene/phone.js';
import { makeStand, placeOnTable, TABLE, WORK_TABLE } from '../scene/showroom.js';
import { DEG } from './motion.js';
import { requestRender } from './loop.js';

// Inside parts only cast shadows while the phone is open; closed, their shadow-map edges
// leaked through the back glass as thin dark lines.
export function interiorShadows(model, on) {
  model.interior?.traverse((o) => { if (o.isMesh) o.castShadow = on; });
}

/** Personal phones round the main table (a ring), the optional empty stand, and the work table. */
export function buildStands({ scene, neutralMetals }, data) {
  // Interiors may be built lazily (model.ensureInterior); on first use they get the
  // neutral reflections and start with their shadows off.
  const prepared = new WeakSet();
  function ensureInterior(model) {
    model.ensureInterior();
    if (model.interior && !prepared.has(model)) {
      prepared.add(model);
      neutralMetals(model.interior, true);
      interiorShadows(model, false);
      requestRender();
    }
  }

  function addStand(heightM, depthM, center, tableH, radius, angle) {
    const stand = makeStand(heightM, depthM);
    placeOnTable(stand, center, tableH, radius, angle);
    neutralMetals(stand);
    scene.add(stand);
    return stand;
  }

  function mountPhone(p, stand) {
    const model = buildPhone(p);
    neutralMetals(model.root, true);
    // a phone loaded from a .glb gets its materials once the file arrives
    model.ready?.then(() => { neutralMetals(model.root, true); requestRender(); });
    stand.userData.mount.add(model.root);
    return model;
  }

  const personal = data.personal;
  // `next: null` in phones.json means no empty stand for now
  const hasNext = data.next !== null;
  const SLOTS = personal.length + (hasNext ? 1 : 0); // one extra, empty stand for the next phone
  const SLOT = (i) => i * (360 / SLOTS) * DEG; // oldest phone faces the start view; newer phones wrap round
  const origin = new THREE.Vector3();
  const items = personal.map((p, i) => {
    const stand = addStand(p.dimensionsMm.h / 1000, p.dimensionsMm.d / 1000, origin, TABLE.height, TABLE.standRadius, SLOT(i));
    let model = null;
    if (p.enabled) {
      model = mountPhone(p, stand);
      model.root.userData.item = i;
    }
    return { phone: p, stand, model, angle: SLOT(i), table: 'main' };
  });
  // the empty stand, waiting for whatever comes after the newest phone
  if (hasNext) {
    const nx = data.next ?? { id: 'next', name: 'Next phone', label: 'Next', standHeightMm: 150 };
    const i = personal.length;
    const stand = addStand(nx.standHeightMm / 1000, 0.008, origin, TABLE.height, TABLE.standRadius, SLOT(i));
    stand.userData.item = i;
    items.push({ phone: { id: nx.id, name: nx.name, owned: { label: nx.label } }, stand, model: null, placeholder: true, angle: SLOT(i), table: 'main' });
  }
  const enabled = items.filter((it) => it.model || it.placeholder);
  const newest = enabled.findLastIndex((it) => it.model);

  const workBase = -22 * DEG;
  const workItems = data.work.map((p, k) => {
    const angle = workBase + (-67.5 + k * 45) * DEG;
    const stand = addStand(p.dimensionsMm.h / 1000, p.dimensionsMm.d / 1000, WORK_TABLE.center, WORK_TABLE.height, WORK_TABLE.standRadius, angle);
    const model = mountPhone(p, stand);
    model.root.userData.work = k;
    return { phone: p, stand, model, angle, table: 'work' };
  });

  return { personal, hasNext, items, enabled, newest, workItems, ensureInterior };
}
