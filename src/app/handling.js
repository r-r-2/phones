import * as THREE from 'three';
import { gsap } from 'gsap';
import { track } from '../analytics.js';
import { D } from './motion.js';
import { requestRender } from './loop.js';
import { interiorShadows } from './stands.js';

const HELD_DIST = 0.42;
const Y = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const up = new THREE.Vector3();
const right = new THREE.Vector3();

/** Picking a phone up, turning it, opening it and lifting the battery. */
export function createHandling({ state, drag, scene, camera, ui, ensureInterior, currentItem }) {
  function heldPose(open = false) {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const pos = camera.position.clone().addScaledVector(dir, HELD_DIST);
    const q = camera.quaternion.clone();
    if (open && state.held.model.openSide === -1) q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI));
    return { pos, q };
  }

  function tweenPose(obj, pos, q, duration, onComplete) {
    const p0 = obj.position.clone();
    const q0 = obj.quaternion.clone();
    const o = { t: 0 };
    return gsap.to(o, {
      t: 1, duration, ease: 'power3.inOut',
      onUpdate: () => { obj.position.lerpVectors(p0, pos, o.t); obj.quaternion.slerpQuaternions(q0, q, o.t); },
      onComplete,
    });
  }

  /** Start a move: input waits, and spin left over from a flick is dropped so it can't resume afterwards. */
  function startMove() {
    state.mode = 'moving';
    drag.vx = drag.vy = 0;
  }
  const settle = (mode) => { state.mode = mode; ui.controls(); };

  function rotateHeld(dx, dy) {
    const root = state.held.model.root;
    const k = 0.008;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    root.quaternion.premultiply(tmpQ.setFromAxisAngle(up, dx * k));
    root.quaternion.premultiply(tmpQ.setFromAxisAngle(right, dy * k));
    requestRender();
  }

  function pickUp() {
    if (state.mode !== 'browse') return;
    const it = currentItem();
    if (!it?.model) return;
    const { root } = it.model;
    scene.attach(root);
    state.held = { item: it, model: it.model };
    startMove();
    const { pos, q } = heldPose();
    tweenPose(root, pos, q, D(1.1), () => settle('held'));
    track('pick_up_phone', { phone_id: it.phone.id, phone_name: it.phone.name });
  }

  function putBack(done) {
    if (state.mode !== 'held') return;
    const { item, model } = state.held;
    const mount = item.stand.userData.mount;
    mount.updateWorldMatrix(true, false);
    const pos = mount.getWorldPosition(new THREE.Vector3());
    const q = mount.getWorldQuaternion(new THREE.Quaternion());
    startMove();
    tweenPose(model.root, pos, q, D(1.0), () => {
      mount.attach(model.root);
      model.root.position.set(0, 0, 0);
      model.root.quaternion.identity();
      state.held = null;
      settle('browse');
      done?.();
    });
  }

  function openUp() {
    if (state.mode !== 'held') return;
    const { model, item } = state.held;
    ensureInterior(model);
    startMove();
    const { pos, q } = heldPose(true);
    tweenPose(model.root, pos, q, D(0.8), () => {
      const { W } = model.dims;
      const c = model.cover;
      c.userData.home ??= c.position.clone();
      gsap.to(c.position, {
        // always slide the cover to the viewer's right; the battery lifts out to the left
        x: c.userData.home.x + model.openSide * W * 1.12, z: c.userData.home.z + model.openSide * 0.02,
        duration: D(1.0), ease: 'power2.inOut',
        onComplete: () => { state.step = 1; interiorShadows(model, true); settle('open'); },
      });
      gsap.to(c.rotation, { y: model.openSide * 0.35, duration: D(1.0), ease: 'power2.inOut' });
    });
    track('open_teardown', { phone_id: item.phone.id, phone_name: item.phone.name });
  }

  /** `tween` sets the duration and ease. */
  function moveBattery({ battery, openSide, dims }, out, tween) {
    const home = (battery.userData.home ??= battery.position.clone());
    // overwrite: closing up mid-lift has to stop the lift, or it ends last and leaves the battery outside
    gsap.to(battery.position, {
      x: out ? home.x - dims.W * 1.2 : home.x,
      z: out ? home.z + (battery.userData.liftDir ?? openSide) * 0.015 : home.z,
      overwrite: 'auto', ...tween,
    });
    gsap.to(battery.rotation, { z: out ? 0.2 : 0, overwrite: 'auto', ...tween });
  }

  function toggleBattery() {
    if (state.mode !== 'open') return;
    const { model, item } = state.held;
    if (!model.battery) return;
    const out = state.step === 1;
    state.step = out ? 2 : 1;
    moveBattery(model, out, { duration: D(0.9), ease: 'power2.inOut' });
    ui.controls();
    track('teardown_step', { phone_id: item.phone.id, step: out ? 'battery_out' : 'battery_in' });
  }

  function closeUp(done) {
    if (state.mode !== 'open') return;
    const { model } = state.held;
    const { cover, battery } = model;
    const { home } = cover.userData;
    startMove();
    interiorShadows(model, false);
    if (battery) moveBattery(model, false, { duration: D(0.6) });
    gsap.to(cover.rotation, { y: 0, duration: D(0.9), ease: 'power2.inOut' });
    gsap.to(cover.position, {
      x: home.x, z: home.z, duration: D(0.9), ease: 'power2.inOut', delay: battery ? D(0.3) : 0,
      onComplete: () => { state.step = 0; settle('held'); done?.(); },
    });
  }

  function resetOrientation() {
    const { mode, held } = state;
    // a second click mid-turn would record 'moving' as the mode to go back to, and lock everything up
    if (!held || mode === 'moving') return;
    const { pos, q } = heldPose(mode === 'open');
    startMove();
    tweenPose(held.model.root, pos, q, D(0.6), () => { state.mode = mode; });
  }

  return { pickUp, putBack, openUp, toggleBattery, closeUp, resetOrientation, rotateHeld };
}
