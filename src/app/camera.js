import * as THREE from 'three';
import { TABLE, WORK_TABLE } from '../scene/showroom.js';

// Orbit rigs: camera on a circle of radius `rc` at height `camH`, looking at a point on radius `tr`.
export const RIGS = {
  main: { cx: 0, cz: 0, rc: 1.32, camH: 1.12, tr: 0.28, th: 0.99 },
  work: { cx: WORK_TABLE.center.x, cz: WORK_TABLE.center.z, rc: 1.1, camH: 1.12, tr: 0.18, th: 0.99 },
};
const OVERHEAD = { pos: new THREE.Vector3(0, 2.4, 1.8), target: new THREE.Vector3(0, TABLE.height, 0.05) };

const pos = new THREE.Vector3();
const target = new THREE.Vector3();

/** Place the camera from the tweened `view` (rig + angle, blended towards overhead by `over`). */
export function updateCamera(camera, view) {
  const { cx, cz, rc, camH, tr, th, angle, over } = view;
  pos.set(cx + Math.sin(angle) * rc, camH, cz + Math.cos(angle) * rc);
  target.set(cx + Math.sin(angle) * tr, th, cz + Math.cos(angle) * tr);
  if (over > 0) {
    pos.lerp(OVERHEAD.pos, over);
    target.lerp(OVERHEAD.target, over);
  }
  camera.position.copy(pos);
  camera.lookAt(target);
}

/** `to`, shifted by whole turns so the move from `from` is the short way round. */
export function shortest(from, to) {
  let d = to - from;
  d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return from + d;
}
