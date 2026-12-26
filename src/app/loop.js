import { gsap } from 'gsap';

// Render on demand: the loop keeps ticking (camera, hand light, inertia) but only draws
// while something can change on screen, plus a couple of frames after it settles.
let tail = 0;
export function requestRender(frames = 2) {
  tail = Math.max(tail, frames);
}

// finished tweens leave the global timeline, so any child means a tween is running or waiting
const tweening = () => gsap.globalTimeline.getChildren(false, true, true).length > 0;

export function startLoop({ renderer, scene, camera, handLight, state, drag, updateCamera, rotateHeld }) {
  let last = performance.now();
  function frame() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    updateCamera();
    const want = state.held ? 1.5 : 0.25;
    const gap = want - handLight.intensity;
    handLight.intensity += gap * Math.min(1, dt * 4);
    if (Math.abs(gap) > 1e-3) requestRender();
    // gentle inertia after a flick
    if (state.mode === 'held' && !drag.down && (Math.abs(drag.vx) > 0.05 || Math.abs(drag.vy) > 0.05)) {
      rotateHeld(drag.vx, drag.vy);
      const f = Math.pow(0.02, dt);
      drag.vx *= f; drag.vy *= f;
    }
    if (tweening()) requestRender();
    if (tail > 0) {
      tail--;
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  requestRender();
  frame();
}
