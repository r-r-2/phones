import { gsap } from 'gsap';
import { track } from '../analytics.js';
import { RIGS, shortest } from './camera.js';
import { D, wrap } from './motion.js';

/** Moving the camera between phones, the work table and the view from above. */
export function createNavigation({ state, view, enabled, workItems, ui }) {
  const fly = (to, duration, onComplete) => gsap.to(view, { ...to, duration: D(duration), ease: 'power2.inOut', onComplete });
  const arrive = () => { state.mode = 'browse'; ui.controls(); };
  const busy = () => state.mode === 'moving' || state.held;

  function goTo(idx, source = 'nav') {
    if (busy()) return;
    idx = wrap(idx, enabled.length);
    const fromWork = state.table === 'work' || view.over > 0.01;
    if (idx === state.cur && !fromWork) return;
    state.cur = idx;
    state.table = 'main';
    const it = enabled[idx];
    state.mode = 'moving';
    ui.refresh();
    fly({ ...RIGS.main, angle: shortest(view.angle, it.angle), over: 0 }, fromWork ? 2.0 : 1.6, arrive);
    track('view_phone', { phone_id: it.phone.id, phone_name: it.phone.name, source });
  }

  function goWork(k = state.workCur, source = 'nav') {
    if (busy()) return;
    k = wrap(k, workItems.length);
    const first = state.table !== 'work';
    if (k === state.workCur && !first) return;
    state.table = 'work';
    state.workCur = k;
    state.mode = 'moving';
    ui.refresh();
    const it = workItems[state.workCur];
    fly({ ...RIGS.work, angle: shortest(view.angle, it.angle), over: 0 }, first ? 2.2 : 1.2, arrive);
    if (first) track('work_table_view', { source });
    track('view_work_phone', { phone_id: it.phone.id, phone_name: it.phone.name });
  }

  function goOverhead() {
    if (state.mode !== 'browse' || state.table !== 'main') return;
    state.mode = 'moving';
    ui.controls();
    fly({ ...RIGS.main, over: 1 }, 2.0, () => { state.mode = 'overhead'; ui.refresh(); });
    track('overhead_view');
  }

  function leaveOverhead() {
    if (state.mode !== 'overhead') return;
    state.mode = 'moving';
    ui.controls();
    fly({ over: 0 }, 1.6, () => { state.mode = 'browse'; ui.refresh(); });
  }

  /** One phone along, on whichever table we're at. */
  function step(dir, source) {
    if (state.table === 'work') return goWork(state.workCur + dir, source);
    goTo(state.cur + dir, source);
  }

  return { goTo, goWork, goOverhead, leaveOverhead, step };
}
