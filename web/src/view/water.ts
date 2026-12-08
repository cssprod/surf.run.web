// The water: one shader for the channel floor and both waves. Colour comes
// from where a point is on the cross-section (flat channel, face, crest), with
// painted-looking streaks, sparkle, a foam crest and the surfer's wake.
import * as THREE from 'three';
import { CURL, LEFT_GAP, LEFT_SCALE, unit } from './profile';
import type { Theme } from './themes';

const VERT = /* glsl */ `
attribute float aT;      // 0 at the trough, 1 at the lip, more on the curl
attribute float aAcross; // metres from the trough for a width of 1 (negative on the left)
varying float vT;
varying float vAcross;
varying vec3 vWorld;
varying float vDepth;
void main() {
  vT = aT;
  vAcross = aAcross;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uFloor, uWall, uLip, uDeep, uFoam, uFogColor, uGlowColor;
uniform float uFogNear, uFogFar, uL, uS, uTime, uGlow, uSurf, uWake;
varying float vT;
varying float vAcross;
varying vec3 vWorld;
varying float vDepth;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return 0.6 * noise(p) + 0.3 * noise(p * 2.1 + 7.0) + 0.1 * noise(p * 4.3 + 3.0); }

void main() {
  // Fully fogged (far away, or a short fog at night): nothing else shows.
  float fog = smoothstep(uFogNear, uFogFar, vDepth);
  if (fog >= 1.0) {
    gl_FragColor = vec4(uFogColor, 1.0);
    #include <colorspace_fragment>
    return;
  }
  float across = vAcross * uL;          // metres across the channel
  float along = uS - vWorld.z;          // metres along the level
  float side = vAcross < 0.0 ? -1.0 : 1.0;
  float wall = smoothstep(0.42, 0.8, vT);

  vec3 col = mix(uFloor, uWall, wall);
  col = mix(col, uLip, smoothstep(0.72, 1.0, vT) * 0.75);
  // the channel is deepest, and so darkest, down its middle
  col = mix(col, uDeep, (1.0 - wall) * 0.22 * smoothstep(0.45, 0.0, vT));

  // Brushed streaks: long along the channel on the flat, drawn up the face on the waves.
  // (Most pixels are all floor or all wave, so only the noise that shows is evaluated:
  // every skip below is exact, it only avoids work whose weight is zero.)
  vec2 pf = vec2(across * 0.9, along * 0.11);
  vec2 pw = vec2(across * 0.22 - uTime * 0.5, along * 0.55 + across * 0.5 * side);
  float n = wall <= 0.0 ? fbm(pf) : wall >= 1.0 ? fbm(pw) : mix(fbm(pf), fbm(pw), wall);
  col = mix(col, uDeep, smoothstep(0.42, 0.3, n) * mix(0.16, 0.28, wall));
  col = mix(col, uLip, smoothstep(0.58, 0.64, n) * mix(0.2, 0.35, wall));
  // thin bright ripple lines
  float rip = fbm(mix(vec2(across * 2.4, along * 0.5 + uTime * 0.6), vec2(across * 0.9 - uTime * 1.2, along * 1.6), wall));
  col = mix(col, uFoam, smoothstep(0.035, 0.0, abs(rip - 0.5)) * mix(0.16, 0.2, wall));

  float foam = 0.0;
  if (wall < 1.0) {
    // Caustic net on the flat water: bright wobbling cells, as on a sunlit lagoon floor.
    float c1 = 1.0 - abs(noise(vec2(across * 1.15 + uTime * 0.22, along * 0.5)) * 2.0 - 1.0);
    float c2 = 1.0 - abs(noise(vec2(across * 0.95 - uTime * 0.17 + 5.0, along * 0.42 + 3.0)) * 2.0 - 1.0);
    col = mix(col, uLip, smoothstep(0.7, 0.98, c1 * c2 + 0.25 * c1) * (1.0 - wall) * 0.38);
    // Sun sparkle.
    float sp = noise(vec2(across * 7.0, along * 7.0)) * noise(vec2(across * 2.1 + uTime * 0.7, along * 2.1 - uTime * 0.4));
    col += uFoam * smoothstep(0.58, 0.64, sp) * (1.0 - wall) * 0.3;
    // Two beaded lines of foam running down the channel, as in the reference plate.
    float la = min(abs(vAcross - 0.09), abs(vAcross - 0.3)) * uL + (noise(vec2(along * 0.35, 2.0)) - 0.5) * 0.12;
    float bead = noise(vec2(across * 9.0, along * 2.6 + uTime * 0.5));
    foam = smoothstep(0.13, 0.03, la) * smoothstep(0.25, 0.55, bead) * (1.0 - wall) * 0.85;
  } else {
    // Long ridges drawn up the wave face.
    float ridge = sin(across * 6.0 + noise(vec2(along * 0.07, 4.0)) * 2.5);
    col = mix(col, uLip, smoothstep(0.6, 1.0, ridge) * 0.16 * smoothstep(1.0, 0.8, vT));
  }
  // Foam: the crest that curls over above the lip, and flecks torn off below it.
  // The edge noise moves vT by at most 0.095, so below 0.89 the crest cannot show.
  if (vT > 0.89) {
    float edge = vT + (noise(vec2(along * 0.45 - uTime * 0.6, side * 3.0)) - 0.5) * 0.14 + (noise(vec2(along * 2.6, 9.0)) - 0.5) * 0.05;
    foam = max(foam, smoothstep(0.985, 1.03, edge));
  }
  if (vT > 0.72) {
    float fleck = noise(vec2(along * 1.7, across * 1.3 - uTime * 2.2 * side));
    foam = max(foam, smoothstep(0.7, 0.76, fleck) * smoothstep(0.72, 1.0, vT) * 0.8);
  }

  // The surfer's wake: two lines of white water spreading out behind the board.
  float back = vWorld.z;
  if (back > -0.6 && uWake > 0.0) {
    float d = abs(across - uSurf);
    float spread = 0.26 + max(0.0, back) * 0.07;
    if (d < max(spread + 0.14, 0.45)) {
      float w = smoothstep(0.14, 0.03, abs(d - spread)) + smoothstep(0.45, 0.0, d) * smoothstep(1.2, -0.6, back) * 0.5;
      w *= smoothstep(-0.6, 0.2, back) * exp(-max(0.0, back) * 0.1) * (0.6 + 0.4 * noise(vec2(across * 5.0, along * 3.0)));
      foam = max(foam, clamp(w, 0.0, 1.0) * uWake);
      col += uGlowColor * uGlow * clamp(w, 0.0, 1.0) * 1.5;
    }
  }
  // foam is not flat white: it has soft blue shadows in it (only above the lip)
  if (foam > 0.0) {
    vec3 foamCol = uFoam;
    if (vT > 1.0) foamCol = mix(uFoam, mix(uFoam, uLip, 0.55), smoothstep(0.35, 0.7, fbm(vec2(across * 1.6 + uTime * 0.4, along * 0.9))) * smoothstep(1.0, 1.2, vT));
    col = mix(col, foamCol, clamp(foam, 0.0, 1.0));
  }
  // Water that lights itself (plankton at night, lava): the streaks and foam glow.
  col += uGlowColor * uGlow * (smoothstep(0.6, 0.68, n) * 0.5 + foam * 0.35);

  gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
  #include <colorspace_fragment>
}`;

export function waterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: {
      uFloor: { value: new THREE.Color() }, uWall: { value: new THREE.Color() }, uLip: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color() }, uGlow: { value: 0 },
      uFogNear: { value: 40 }, uFogFar: { value: 150 }, uL: { value: 10 }, uS: { value: 0 }, uTime: { value: 0 },
      uSurf: { value: 0 }, uWake: { value: 1 },
    },
  });
}

const tmp = new THREE.Color();
type Uniforms = THREE.ShaderMaterial['uniforms'];
const lerpTo = (u: Uniforms, name: string, hex: number, k: number): void => { (u[name]!.value as THREE.Color).lerp(tmp.setHex(hex), k); };
/** Move the water's colours toward a theme; k = 1 snaps. Runs every frame, so it allocates nothing. */
export function blendWater(m: THREE.ShaderMaterial, th: Theme, k: number): void {
  const u = m.uniforms;
  lerpTo(u, 'uFloor', th.floor, k); lerpTo(u, 'uWall', th.wall, k); lerpTo(u, 'uLip', th.lip, k);
  lerpTo(u, 'uDeep', th.deep, k); lerpTo(u, 'uFoam', th.foam, k); lerpTo(u, 'uGlowColor', th.glowColor, k);
  u.uGlow!.value += (th.glow - (u.uGlow!.value as number)) * k;
}

/**
 * The channel as one strip, for a rideable width of 1 and z from 0 to -1:
 * left wave (scenery), flat gap, then the rideable floor and right wave with
 * its curling crest. Scale it by (width, width, length).
 */
export function channelGeometry(seg = 56): THREE.BufferGeometry {
  const pts: Array<{ x: number; y: number; t: number; across: number }> = [];
  for (let i = seg; i >= 0; i--) {
    const t = ((1 + CURL) * i) / seg;
    const u = unit(t);
    pts.push({ x: -LEFT_GAP - u.x * LEFT_SCALE, y: u.y * LEFT_SCALE, t, across: -LEFT_GAP - t * LEFT_SCALE });
  }
  for (let i = 0; i <= seg; i++) {
    const t = ((1 + CURL) * i) / seg;
    const u = unit(t);
    pts.push({ x: u.x, y: u.y, t, across: t });
  }
  const pos: number[] = [];
  const aT: number[] = [];
  const aAcross: number[] = [];
  const idx: number[] = [];
  pts.forEach((p, i) => {
    for (const z of [0, -1]) { pos.push(p.x, p.y, z); aT.push(p.t); aAcross.push(p.across); }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(aAcross, 1));
  g.setIndex(idx);
  return g;
}
