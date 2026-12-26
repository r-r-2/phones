import * as THREE from 'three';
import { track, trackOnce } from '../analytics.js';
import { wrap } from './motion.js';
import { toast, hideToast } from '../ui/toast.js';

/** Pointer drag/click, wheel, swipe, arrow keys and the HTML buttons. */
export function bindInput({ canvas, camera, state, drag, enabled, workItems, nav, hand }) {
  const { goTo, goWork, goOverhead, leaveOverhead, step } = nav;
  const { pickUp, putBack, openUp, closeUp, toggleBattery, resetOrientation, rotateHeld } = hand;
  const holding = () => state.held && state.mode !== 'moving';

  // ---------- pointer: drag to rotate, click to select ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const targets = () => [...enabled.map((it) => it.model?.root ?? it.stand), ...workItems.map((w) => w.model.root)];

  function pickAt(x, y) {
    if (state.mode !== 'browse' && state.mode !== 'overhead') return null;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(targets(), true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && o.userData.item == null && o.userData.work == null) o = o.parent;
    return o;
  }

  function onClick(x, y) {
    const o = pickAt(x, y);
    if (!o) return;
    const { work } = o.userData;
    const isWork = work != null;
    const idx = isWork ? work : enabled.findIndex((it) => (it.model?.root ?? it.stand) === o);
    const isCurrent = isWork
      ? state.table === 'work' && idx === state.workCur
      : state.table === 'main' && idx === state.cur;
    if (isCurrent && state.mode === 'browse') pickUp();
    else if (isWork) goWork(idx, 'click');
    else goTo(idx, 'click');
  }

  // Only the first finger / left button counts: a second finger would make the phone jump
  // between the two, and a right-click is for the browser's menu.
  let easeBack = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clearTimeout(easeBack);
    Object.assign(drag, { down: true, moved: 0, x: e.clientX, y: e.clientY, vx: 0, vy: 0 });
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    if (!drag.down) {
      canvas.classList.toggle('pointer', !!pickAt(e.clientX, e.clientY));
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (holding() && drag.moved > 3) {
      drag.active = true;
      canvas.classList.add('dragging');
      rotateHeld(dx, dy);
      drag.vx = dx; drag.vy = dy; drag.at = e.timeStamp;
      const { id } = state.held.item.phone;
      trackOnce(`rot:${id}:${state.mode}`, 'rotate_phone', { phone_id: id, view: state.mode });
    }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  function endDrag(e) {
    if (!drag.down || !e.isPrimary) return;
    const wasDrag = drag.active;
    drag.down = drag.active = false;
    canvas.classList.remove('dragging');
    // held still before letting go: that's placing the phone, not flicking it
    if (e.timeStamp - drag.at > 100) drag.vx = drag.vy = 0;
    if (!wasDrag && drag.moved < 6 && e.type === 'pointerup') onClick(e.clientX, e.clientY);
    // the teardown eases back to facing you after a turn
    if (wasDrag && state.mode === 'open') easeBack = setTimeout(() => state.mode === 'open' && resetOrientation(), 900);
  }
  // capture is also lost without a pointerup (cancelled touch, context menu); after a pointerup it's a no-op
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endDrag);

  // ---------- wheel / swipe to orbit ----------
  let wheelAcc = 0, wheelLock = 0;
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.target.closest?.('.panel')) return; // ctrl + wheel is the browser's zoom
    if (state.mode !== 'browse' || state.table !== 'main') return;
    const now = performance.now();
    if (now < wheelLock) return;
    wheelAcc += e.deltaY + e.deltaX;
    if (Math.abs(wheelAcc) > 60) {
      const dir = Math.sign(wheelAcc);
      wheelAcc = 0; wheelLock = now + 1200;
      goTo(state.cur + dir, 'scroll');
    }
  }, { passive: true });

  let touchX = null;
  canvas.addEventListener('touchstart', (e) => {
    touchX = e.touches.length === 1 ? e.touches[0].clientX : null; // two fingers are not a swipe
  }, { passive: true });
  canvas.addEventListener('touchend', (e) => {
    if (touchX == null || state.mode !== 'browse') return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < 50) return;
    step(dx < 0 ? 1 : -1, 'swipe');
  });

  // ---------- keys ----------
  // Arrow keys: in the browse view they move straight on. While a phone is in your hand,
  // the first press only explains itself; a second press (same direction, within 3 s)
  // closes it, puts it back and moves on.
  let armed = null; // { dir, until, held }

  function leaveAndStep(dir) {
    const next = () => putBack(() => step(dir, 'key'));
    if (state.mode === 'open') closeUp(next);
    else next();
  }

  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // browser shortcuts, e.g. Alt+← for Back
    const m = state.mode;
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (dir && m === 'browse') { e.preventDefault(); step(dir, 'key'); }
    else if (dir < 0 && m === 'overhead') { e.preventDefault(); leaveOverhead(); }
    else if (dir && holding()) {
      e.preventDefault();
      if (e.repeat) return; // holding the key down is not a second press
      const now = performance.now();
      if (armed?.held === state.held && armed.dir === dir && now < armed.until) {
        armed = null;
        hideToast();
        leaveAndStep(dir);
        track('arrow_leave_phone', { phone_id: state.held.item.phone.id, direction: dir > 0 ? 'next' : 'previous' });
      } else {
        armed = { dir, until: now + 3000, held: state.held };
        const list = state.table === 'work' ? workItems : enabled;
        const cur = state.table === 'work' ? state.workCur : state.cur;
        const target = list[wrap(cur + dir, list.length)].phone.name;
        toast(`Press ${dir > 0 ? '→' : '←'} again to put this phone back and go to ${target}`);
      }
    }
    else if (e.key === 'Escape') {
      if (m === 'open') closeUp();
      else if (m === 'held') putBack();
      else leaveOverhead();
    }
  });

  // ---------- buttons ----------
  document.getElementById('overhead-btn').addEventListener('click', () => {
    if (state.mode === 'overhead') leaveOverhead();
    else goOverhead();
  });

  const ACTIONS = {
    prev: () => step(-1, 'button'),
    next: () => step(1, 'button'),
    pick: pickUp,
    putback: putBack,
    open: openUp,
    close: closeUp,
    battery: toggleBattery,
    reset: resetOrientation,
    down: leaveOverhead,
    work: () => goWork(state.workCur, 'button'),
    home: () => goTo(state.cur, 'button'),
  };
  document.getElementById('controls').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a) ACTIONS[a]?.();
  });

  document.getElementById('directory').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    const w = e.target.closest('[data-work]');
    if (g) goTo(+g.dataset.go, 'directory');
    if (w) goWork(+w.dataset.work, 'directory');
  });
}
