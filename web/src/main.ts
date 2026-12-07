import * as THREE from 'three';
import { DEFAULT_TUNING, NO_INPUT, createState, step } from '@sim';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1d2a);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
camera.position.set(0, 2, 6);

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Fixed-step sim, rendered as often as the display allows.
const hud = document.getElementById('hud')!;
const dt = 1 / DEFAULT_TUNING.tickHz;
let state = createState();
let acc = 0;
let last = performance.now();

renderer.setAnimationLoop((now) => {
  acc += Math.min(0.25, (now - last) / 1000);
  last = now;
  while (acc >= dt) {
    state = step(state, NO_INPUT);
    acc -= dt;
  }
  hud.textContent = `tick ${state.tick}  s ${state.s.toFixed(1)} m`;
  renderer.render(scene, camera);
});
