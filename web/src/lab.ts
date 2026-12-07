// Art lab (developer tool, not part of the game): look at one prop or one
// biome horizon on its own.
//   lab.html?prop=rock            the model three times: front (as the player meets it), three-quarter, side
//   lab.html?prop=rock&theme=Bioluminescent%20Night
//   lab.html?backdrop=Arctic%20Fjord   the sky, sun, clouds and horizon scenery of a biome
import * as THREE from 'three';
import { PROPS } from './view/props';
import { Sky } from './view/sky';
import { themeOf } from './view/themes';

const q = new URLSearchParams(location.search);
const th = themeOf(q.get('theme') ?? q.get('backdrop') ?? 'Sunset Cove');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const sky = new Sky();
sky.apply(th, 1);
const hemi = new THREE.HemisphereLight(th.ambientSky, th.ambientWater, th.ambientPower);
const sun = new THREE.DirectionalLight(th.sun, th.sunPower);
sun.position.set(th.sunDir[0] * 30, th.sunDir[1] * 30 + 12, 18);
scene.add(sky.group, hemi, sun);
const camera = new THREE.PerspectiveCamera(q.get('backdrop') ? 70 : 40, innerWidth / innerHeight, 0.1, 900);

const name = q.get('prop');
if (name && PROPS[name]) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: th.floor }));
  scene.add(water);
  [0, -Math.PI / 4, -Math.PI / 2].forEach((ry, i) => {
    const m = PROPS[name]!();
    m.position.set((i - 1) * 3.2, 0, 0);
    m.rotation.y = ry;
    scene.add(m);
    // 1.7 m ruler: the hit width a hazard should span
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
    ruler.position.set((i - 1) * 3.2, 0.01, 1.3);
    scene.add(ruler);
  });
  camera.position.set(0, 2.4, 9);
  camera.lookAt(0, 0.8, 0);
} else {
  camera.position.set(0, 3, 0);
  camera.lookAt(0, 12, -100);
}
sky.group.position.set(camera.position.x, 0, camera.position.z);
renderer.setAnimationLoop(() => renderer.render(scene, camera));
