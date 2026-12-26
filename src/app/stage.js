import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildShowroom } from '../scene/showroom.js';
import { isSmallScreen } from './motion.js';
import { requestRender } from './loop.js';

/** Renderer, room, camera and lights. */
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps product colours true (ACES washes saturated reds to pink)
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40); // tight near/far: steadier depth, no flicker
  buildShowroom(scene);
  const room = [...scene.children];

  // Reflections come from the showroom itself: render the empty room (wood walls, ceiling
  // light strips, marble) into an environment map from just above the table. Glass and
  // metal then reflect the actual room instead of a generic studio.
  // Bare metal (aluminium frames, the Redmi's back) takes its colour almost entirely from
  // reflections; against wood walls silver turns brown. Give metals a neutral studio map.
  let metalEnv = null;
  function bakeReflections() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = null; // the room must not reflect its own previous map
    scene.environment = pmrem.fromScene(scene, 0.015, 0.05, 30, { size: 256, position: new THREE.Vector3(0, 1.25, 0.35) }).texture;
    metalEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  bakeReflections();

  const materialsOf = (o) => (o.material ? [o.material].flat() : []);

  // A restored context comes back without its render targets, so the reflections have to be
  // baked again (from the empty room, as at load), and nothing else would ask for a frame.
  canvas.addEventListener('webglcontextrestored', () => {
    const added = scene.children.filter((o) => o.visible && !room.includes(o));
    const oldMetalEnv = metalEnv;
    added.forEach((o) => { o.visible = false; });
    bakeReflections();
    added.forEach((o) => { o.visible = true; });
    scene.traverse((o) => {
      for (const m of materialsOf(o)) if (m.envMap === oldMetalEnv) m.envMap = metalEnv;
    });
    requestRender();
  });

  // The studio turns with the camera (see turnStudio). Fixed in the room, its lights hit some spots on the
  // table head-on: the SLVR's chrome whited out and the iPhone 11's black back went half grey.
  const studioTurn = new THREE.Euler();
  const turnStudio = (angle) => { studioTurn.y = angle + Math.PI; }; // main light behind the phone, not in its face

  function neutralMetals(root, allMaterials = false) {
    root.traverse((o) => {
      for (const m of materialsOf(o)) {
        if (m.envMap || m.isMeshBasicMaterial || m.userData.keepEnv) continue;
        if (m.metalness > 0.5) { m.envMap = metalEnv; m.envMapRotation = studioTurn; m.envMapIntensity = 1.1 * (m.userData.envScale ?? 1); m.needsUpdate = true; }
        // Phones: coloured glass must keep its own colour, so it reflects a neutral studio
        // (soft white highlights) rather than the warm wood room.
        else if (allMaterials) { m.envMap = metalEnv; m.envMapRotation = studioTurn; m.envMapIntensity = 0.55 * (m.userData.envScale ?? 1); m.needsUpdate = true; }
      }
    });
  }

  // small screens: a lighter key-light shadow map (set before the first render allocates it)
  if (isSmallScreen()) {
    scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) o.shadow.mapSize.set(1024, 1024); });
  }

  // A soft light that travels with the camera, like a product-photo key light. It is faint while
  // browsing (the room sets the mood) and comes up when a phone is in hand, so dark phones
  // such as the navy SLVR read as their real colour instead of sinking into shadow.
  const handLight = new THREE.DirectionalLight('#ffffff', 0.25);
  handLight.position.set(0.35, 0.45, 0);
  handLight.target.position.set(0, -0.1, -1);
  camera.add(handLight, handLight.target);
  scene.add(camera);

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // changes with browser zoom or another monitor
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the phone a similar size on narrow screens
    camera.fov = w / h < 0.8 ? 50 : 34;
    camera.updateProjectionMatrix();
    requestRender();
  }
  addEventListener('resize', resize);
  resize();

  return { renderer, scene, camera, handLight, neutralMetals, turnStudio };
}
