import * as THREE from 'three';
import { gsap } from 'gsap';
import data from './data/phones.json';
import { initAnalytics, track } from './analytics.js';
import { createStage } from './app/stage.js';
import { buildStands } from './app/stands.js';
import { RIGS, updateCamera } from './app/camera.js';
import { createNavigation } from './app/navigation.js';
import { createHandling } from './app/handling.js';
import { bindInput } from './app/input.js';
import { startLoop, requestRender } from './app/loop.js';
import { createUI } from './ui/panels.js';
import { showIntro } from './ui/toast.js';

initAnalytics();

// Keep animations on schedule even when frames are slow (older phones, background tabs).
gsap.ticker.lagSmoothing(0);

// Lock screens are drawn onto canvases, so wait (briefly) for the web fonts first.
await Promise.race([
  Promise.all([document.fonts.load('700 64px "Instrument Sans"'), document.fonts.load('600 30px "Instrument Sans"')]),
  new Promise((r) => setTimeout(r, 1500)),
]).catch(() => {});

const canvas = document.getElementById('scene');
const stage = createStage(canvas);
const stands = buildStands(stage, data);
const { enabled, workItems } = stands;

const state = {
  mode: 'browse', // browse | moving | held | open | overhead
  table: 'main',
  cur: 0, // index into `enabled` (start on the oldest phone)
  workCur: 1,
  step: 0, // teardown step: 1 cover off, 2 battery out
  held: null, // { item, model }
};
const view = { ...RIGS.main, angle: enabled[0].angle, over: 0 }; // start facing the oldest phone
const drag = { active: false, down: false, x: 0, y: 0, vx: 0, vy: 0, at: 0, moved: 0 };
const currentItem = () => (state.table === 'work' ? workItems[state.workCur] : enabled[state.cur]);

const ctx = { ...stage, ...stands, canvas, state, view, drag, currentItem, workList: data.work };
ctx.ui = createUI(ctx);
ctx.nav = createNavigation(ctx);
ctx.hand = createHandling(ctx);
bindInput(ctx);

const { camera } = stage;
ctx.ui.refresh();
const follow = () => { updateCamera(camera, view); stage.turnStudio(view.angle); };
follow();
requestAnimationFrame(() => {
  startLoop({ ...stage, state, drag, updateCamera: follow, rotateHeld: ctx.hand.rotateHeld });
  setTimeout(() => document.getElementById('loading').classList.add('done'), 300);
  setTimeout(showIntro, 900);
});
track('view_phone', { phone_id: enabled[state.cur].phone.id, phone_name: enabled[state.cur].phone.name, source: 'start' });

// handy for debugging in the console (call requestRender() after changing the scene by hand)
const { items } = stands;
const { scene, renderer } = stage;
const { goTo, goWork, goOverhead } = ctx.nav;
const { pickUp, openUp, toggleBattery, putBack, closeUp } = ctx.hand;
window.__showroom = { THREE, items, workItems, state, view, camera, scene, renderer, requestRender, goTo, pickUp, openUp, toggleBattery, goOverhead, goWork, putBack, closeUp };
