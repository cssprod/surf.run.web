// The water: one mesh for the floor, both waves, their curling crests and
// the backs of the waves, rebuilt in place every frame from the sim's
// cross-section (through ChannelPath). One shader paints it in the owner's
// bright cartoon turquoise: even floor with caustics and sparkle (no centre
// trough, no lane lines), streaked translucent faces that brighten toward the
// lip, foam crests on both lips, glossy sun glints, the darker greener tube
// interior with moving light bands and the exit glow, and the V wake.
import * as THREE from 'three';
import type { SectionPoint } from '@sim/section';
import { newPlaced, type ChannelPath, type Placed } from './profile';
import type { Theme } from './themes';
import { WAKE_N } from './wake';

/** How many sub items (rolled over by a tube) can show through the wall at once. */
export const GHOST_N = 6;

/** View-only constants of the water. */
export const WATER_TUNING = {
  /** columns across the rideable strip (-W..W) */
  inner: 112,
  /** columns in each crest curl and each wave back */
  crest: 5,
  back: 8,
  /** arc length (m) of the crest curl beyond the lip in the open, and its radius */
  crestLen: 2.2,
  crestRadius: 1.05,
  /** the wave's back: how far out it reaches past the widest point, and its top */
  backOut: 14,
  backRise: 0.9,
  /** rows: [until metres ahead of the rider, row step] bands, starting at -behind */
  behind: 30,
  bands: [[24, 1], [80, 2.5], [230, 5]] as Array<[number, number]>,
  /** tube interior colour mix (darker, greener) */
  tubeDark: 0.62,
  /** the swell: 1 = about 10 cm of lift on the strip (0 = flat water) */
  swell: 1,
  /** how much of the sky the water mirrors at a low angle (0 = none: flat paint) */
  reflect: 0.62,
  /** strength of the sun's glitter path */
  sunGloss: 0.75,
};

/**
 * The swell: three long travelling waves over the strip, as a height (m) and
 * its slope across and along. The vertex shader lifts the surface by the
 * height; the fragment shader lights it by the slope, so the two agree.
 * p = (across, along) in metres.
 */
const SWELL = /* glsl */ `
vec3 swell(vec2 p, float t) {
  vec3 r = vec3(0.0);
  vec2 d; float ph;
  d = vec2(0.28, 0.96);  ph = dot(d, p) * 0.57 + t * 1.7; r += vec3(0.050 * sin(ph), 0.050 * 0.57 * cos(ph) * d);
  d = vec2(-0.60, 0.80); ph = dot(d, p) * 0.90 + t * 2.3; r += vec3(0.032 * sin(ph), 0.032 * 0.90 * cos(ph) * d);
  d = vec2(0.90, 0.44);  ph = dot(d, p) * 1.45 + t * 2.9; r += vec3(0.018 * sin(ph), 0.018 * 1.45 * cos(ph) * d);
  return r;
}`;

const VERT = /* glsl */ `
attribute vec4 aData;   // across (reference m, |x| > W on crest and back), along (s), tube k, unused
uniform float uTime, uW, uRiderS, uSwell;
uniform vec4 uWake[${WAKE_N}];
varying vec4 vData;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
${SWELL}
void main() {
  vData = aData;
  vec3 p = position;
  // the swell lifts the rideable strip a few centimetres: enough to see the water breathe, too
  // little to move a line. It dies out far away (the rows get coarse), inside a tube, and under
  // the board, so the rider and his shadow sit on the water the sim put them on.
  if (abs(aData.x) <= uW + 0.01) {
    vec4 w0 = modelMatrix * vec4(p, 1.0);
    float far = 1.0 - smoothstep(18.0, 60.0, distance(cameraPosition, w0.xyz));
    float dx = aData.x - uWake[0].y;
    float board = smoothstep(1.2, 4.5, length(vec2(dx, (aData.y - uRiderS) * 0.6)));
    p += normal * swell(aData.xy, uTime).x * uSwell * far * board * (1.0 - 0.8 * aData.z);
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormal = normal;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uFloor, uWall, uLip, uDeep, uFoam, uTube, uSky, uSkyTop, uSunCol, uFogColor, uGlowColor, uWakeCol;
uniform vec3 uSunDir;
uniform float uFogNear, uFogFar, uTime, uGlow, uA, uW, uCrest, uDetail, uAlphaTube, uSwell, uRefl, uSunGloss;
uniform float uRiderS, uWakeLen, uWakeRainbow, uExitS, uEnterS;
uniform vec4 uWake[${WAKE_N}];
uniform vec4 uGhost[${GHOST_N}];   // sub items seen through the tube wall: s, x, radius, on
varying vec4 vData;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// distance to the nearest cell edge of a moving Voronoi net: the caustic web
float voro(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = 0.5 + 0.42 * sin(t + 6.2831 * hash2(i + g));
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(d2) - sqrt(d1);
}
${SWELL}
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }

void main() {
  float fog = smoothstep(uFogNear, uFogFar, vDepth);
  if (fog >= 1.0) {
    gl_FragColor = vec4(uFogColor, 1.0);
    #include <colorspace_fragment>
    return;
  }
  float across = vData.x;
  float along = vData.y;
  float k = vData.z;
  float ua = abs(across);
  float sg = across < 0.0 ? -1.0 : 1.0;
  float wall = clamp((ua - uA) / (uW - uA), 0.0, 1.0);      // 0 floor, 1 lip
  float beyond = max(0.0, ua - uW);                          // metres past the lip (crest, then back)
  float isBack = step(uCrest + 0.001, beyond);
  float open = 1.0 - k;

  // ---- base colour: even floor, face brightening and clearing toward the lip
  vec3 col = mix(uFloor, uWall, smoothstep(0.0, 0.35, wall));
  // a deeper band low in the curve of each wave, then clearing toward the lip
  col = mix(col, uDeep, smoothstep(0.02, 0.25, wall) * smoothstep(0.75, 0.3, wall) * 0.3);
  col = mix(col, uLip, smoothstep(0.4, 1.0, wall) * 0.75 * open);
  // face streaks running along the wave (the painted ridges of the reference)
  float wob = noise(vec2(along * 0.03, ua * 0.12)) * 3.0 + noise(vec2(along * 0.11, ua * 0.5)) * 0.8;
  float stripe = sin(ua * 3.1 + wob - uTime * 0.6);
  float face = smoothstep(0.04, 0.3, wall) * (1.0 - isBack);
  col = mix(col, uLip * 1.14, smoothstep(0.35, 0.95, stripe) * 0.42 * face);
  col = mix(col, uDeep, smoothstep(-0.35, -0.95, stripe) * 0.3 * face);
  // a thin bright edge on each ridge, as painted
  col += vec3(1.0) * smoothstep(0.93, 1.0, stripe) * 0.1 * face * (1.0 - k);

  // ---- caustic net and sparkle on the floor and low faces (faded with distance: no shimmer far away)
  float low = 1.0 - smoothstep(0.3, 0.9, wall);
  float near = 1.0 - smoothstep(30.0, 85.0, vDepth);
  vec2 cp = vec2(across * 0.62, along * 0.5);
  cp += (vec2(noise(cp * 0.45 + uTime * 0.12), noise(cp * 0.45 + 7.3 - uTime * 0.1)) - 0.5) * 2.6;
  cp += (vec2(noise(cp * 1.7 - uTime * 0.2), noise(cp * 1.7 + 3.1 + uTime * 0.17)) - 0.5) * 0.5;
  float caus = 0.0, caus2 = 0.0;
  if (near > 0.0) {
    caus = 1.0 - smoothstep(0.0, 0.13, voro(cp, uTime * 1.1));
    caus *= caus;
    if (uDetail > 0.5) caus2 = 1.0 - smoothstep(0.0, 0.12, voro(cp * 1.9 + 3.7, uTime * 1.4 + 2.0));
  }
  // patches: the net comes and goes across the floor instead of tiling it evenly
  float cpatch = 0.35 + 0.65 * smoothstep(0.3, 0.7, noise(vec2(across * 0.09, along * 0.05) + uTime * 0.03));
  float cw = low * (1.0 - isBack) * (1.0 - 0.5 * k) * near * cpatch;
  col = mix(col, mix(uLip, vec3(1.0), 0.35), clamp(caus * 0.24 + caus2 * 0.12, 0.0, 1.0) * cw);
  // far away the net averages out into a slightly lighter floor
  col = mix(col, uLip, 0.12 * low * (1.0 - near) * (1.0 - isBack));

  // ---- the surface: swell and chop as slopes on the mesh normal (the swell is the one the vertices ride)
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  vec3 tu = normalize(cross(vec3(0.0, 0.0, -1.0), n) + vec3(1e-5, 0.0, 0.0));   // across the channel, in the surface
  vec3 tv = cross(n, tu);                                                        // down the channel
  float hi = 1.0 - smoothstep(22.0, 85.0, vDepth);                               // fine detail fades with distance
  vec2 pw = vec2(across, along);
  vec2 slope = swell(pw, uTime).yz * uSwell * 1.6;
  // chop: three short crossing wave trains
  slope += vec2(0.42, 0.91) * cos(dot(vec2(0.42, 0.91), pw) * 3.1 + uTime * 4.1) * 0.085;
  slope += vec2(-0.78, 0.63) * cos(dot(vec2(-0.78, 0.63), pw) * 5.7 + uTime * 5.6) * 0.075 * hi;
  if (uDetail > 0.5) slope += vec2(0.97, 0.24) * cos(dot(vec2(0.97, 0.24), pw) * 9.5 - uTime * 7.3) * 0.06 * hi;
  // and wind ripple
  float r1 = noise(vec2(across * 1.3 + uTime * 0.5, along * 0.6));
  float r2 = noise(vec2(across * 1.3 + 3.1, along * 0.6 - uTime * 0.8));
  slope += (vec2(r1, r2) - 0.5) * 0.2;
  slope *= 1.0 - isBack * 0.6;
  n = normalize(n - slope.x * tu - slope.y * tv);

  // ---- light. Looking down you see into the water (a little deeper on the floor); at a low angle
  // it mirrors the sky, more the lower you look (Schlick); the sun lies on it as a glitter path;
  // and where the wave stands thin under its lip the sun shines through it.
  float ndv = max(dot(n, v), 0.0);
  col = mix(col, uDeep, 0.2 * ndv * ndv * (1.0 - smoothstep(0.15, 0.6, wall)) * (1.0 - isBack));
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 rd = reflect(-v, n);
  vec3 skyR = mix(uSky, uSkyTop, smoothstep(0.0, 0.65, rd.y));
  col = mix(col, skyR, fres * uRefl * open * (1.0 - isBack * 0.5));
  float sd = max(dot(rd, uSunDir), 0.0);
  // sparkle: the path breaks into points that come and go
  float gl = noise(vec2(across * 11.0, along * 6.0 + uTime * 2.0)) * noise(vec2(across * 4.0 - uTime * 1.5, along * 3.0));
  float glitter = pow(sd, 420.0) * 2.2 + pow(sd, 64.0) * (0.07 + smoothstep(0.34, 0.6, gl) * 0.62);
  col += uSunCol * glitter * uSunGloss * open * (1.0 - isBack * 0.6);
  // the sun through the thin upper face: brightest looking toward it
  vec2 sunH = normalize(uSunDir.xz + vec2(1e-4, 0.0));
  float toward = max(dot(normalize(v.xz + vec2(0.0, 1e-4)), -sunH), 0.0);
  float thinFace = smoothstep(0.4, 1.0, wall) * (1.0 - isBack);
  col += mix(uLip, vec3(0.72, 1.0, 0.86), 0.35) * uSunCol * thinFace * (0.04 + 0.24 * toward * toward) * open;
  // glossy highlight band high on each face (the painted waves' sheen), and the painted sparkles
  float sheen = smoothstep(0.55, 0.8, wall) * smoothstep(1.0, 0.86, wall) * (1.0 - isBack);
  col += vec3(1.0) * sheen * 0.08 * (0.5 + 0.5 * stripe) * open;
  col += vec3(1.0) * smoothstep(0.66, 0.73, gl) * 0.42 * near * (1.0 - isBack);

  // ---- the tube: darker, greener, moving light bands, daylight at the exit
  if (k > 0.0) {
    float bands = 0.5 + 0.5 * sin(along * 0.22 + uTime * 5.0 + sin(across * 0.4) * 1.2);
    float glowExit = smoothstep(45.0, 0.0, uExitS - along) * step(along, uExitS + 2.0);
    float glowIn = smoothstep(25.0, 0.0, along - uEnterS) * step(uEnterS - 2.0, along);
    vec3 tube = uTube * (0.82 + 0.38 * bands) + uLip * (caus * 0.25 + caus2 * 0.12);
    tube = mix(tube, mix(uLip, vec3(1.0, 0.98, 0.85), 0.5), max(glowExit, glowIn * 0.6) * 0.8);
    // wet ceiling: the daylight at the mouth slides along the wall as a sheen
    tube += mix(uLip, vec3(1.0), 0.4) * pow(1.0 - ndv, 3.0) * (0.12 + 0.5 * max(glowExit, glowIn * 0.6));
    col = mix(col, tube, smoothstep(0.15, 0.85, k));
  }

  // ---- foam: crest curl on both lips, flecks below, wave back near the crest
  float foam = 0.0;
  float edgeN = noise(vec2(along * 0.4 - uTime * 0.7, sg * 3.0)) * 1.4 + noise(vec2(along * 2.3, sg * 7.0 + uTime)) * 0.5;
  float crestF = smoothstep(uW - 0.7 - edgeN * 0.7, uW - 0.15, ua);
  foam = max(foam, crestF * (1.0 - isBack));
  float backF = smoothstep(uCrest + 3.5 + edgeN * 2.0, uCrest, beyond) * isBack;
  foam = max(foam, backF);
  if (wall > 0.6) {
    float fl = noise(vec2(along * 1.9 - uTime * 3.0, ua * 1.4 - uTime * 1.7));
    foam = max(foam, smoothstep(0.72, 0.8, fl) * smoothstep(0.6, 1.0, wall) * 0.85);
  }
  if (uDetail > 0.5 && wall > 0.25) {
    // foam veins: the web of white the wave drags up its face, stretched along the climb
    float v1 = noise(vec2(along * 0.5 - uTime * 0.8, ua * 0.2 - uTime * 0.3));
    float v2 = noise(vec2(along * 1.2 + 5.0 - uTime * 1.1, ua * 0.46 - uTime * 0.55));
    float vein = smoothstep(0.03, 0.0, abs(v1 - 0.5)) * 0.34 + smoothstep(0.022, 0.0, abs(v2 - 0.52)) * 0.24;
    foam = max(foam, vein * smoothstep(0.25, 0.55, wall) * (1.0 - isBack) * hi * (1.0 - smoothstep(0.05, 0.4, k)));
  }
  foam *= 1.0 - smoothstep(0.7, 0.97, k) * 0.92;   // a closed tube keeps only a faint seam
  {
    // white water pushed out round the board
    float bx = across - uWake[0].y;
    if (abs(bx) > uW) bx -= sign(bx) * 2.0 * uW;
    float ahead = along - uRiderS;
    float br = length(vec2(bx, ahead * (ahead > 0.0 ? 0.9 : 0.5)));
    float ring = smoothstep(1.05, 0.7, br) * smoothstep(0.3, 0.6, br);
    ring *= 0.4 + 0.6 * noise(vec2(across * 5.0 + uTime * 2.0, along * 4.0 - uTime * 6.0));
    foam = max(foam, ring * 0.55 * uWake[0].z);
  }

  // ---- the V wake behind the board (12 samples of the rider's last 0.8 s)
  float behind = uRiderS - along;
  if (behind > 0.4 && behind < uWakeLen) {
    float xc = uWake[0].y, on = uWake[0].z, wide = uWake[0].w;
    for (int i = 0; i < ${WAKE_N - 1}; i++) {
      vec4 a = uWake[i];
      vec4 b = uWake[i + 1];
      if (along <= a.x && along > b.x) {
        float t = (a.x - along) / max(a.x - b.x, 0.001);
        float bx = b.y;
        if (abs(bx - a.y) > uW) bx -= sign(bx - a.y) * 2.0 * uW;    // wrapped over the tube's top
        xc = mix(a.y, bx, t); on = mix(a.z, b.z, t); wide = mix(a.w, b.w, t);
      }
    }
    float d = across - xc;
    if (abs(d) > uW) d -= sign(d) * 2.0 * uW;
    float spread = 0.45 + behind * 0.17;
    float sideW = 1.0 + wide * step(0.0, d * wide);              // the outside of a turn opens wider
    float ad = abs(d) / sideW;
    // Lumpy froth: big clumps broken up by small bubbles, drifting back with the water.
    vec2 fp = vec2(across * 2.1, along * 1.25 - uTime * 1.6);
    float clump = noise(fp) * 0.65 + noise(fp * 2.7 + 4.1) * 0.35;
    float bubbles = noise(vec2(across * 9.0, along * 6.5 - uTime * 3.0));
    float fade = smoothstep(uWakeLen, uWakeLen * 0.2, behind);
    // the two arms: wide soft bands whose edges are eaten by the clumps
    float armW = 0.22 + behind * 0.04;
    float armBand = smoothstep(armW, 0.0, abs(ad - spread));
    float arm = smoothstep(0.7 - armBand * 0.42, 0.84 - armBand * 0.42, clump) * armBand;
    arm = max(arm, armBand * armBand * smoothstep(0.55, 0.8, bubbles) * 0.8);
    // loose flecks thrown outside each arm
    float drop = smoothstep(0.82, 0.9, bubbles) * smoothstep(armW * 2.6, armW * 0.8, abs(ad - spread - armW)) * 0.8;
    arm = max(arm, drop);
    // churned white water between the arms, thick at the tail of the board and thinning out
    float inside = smoothstep(spread + armW * 0.4, spread * 0.3, ad);
    float churn = inside * smoothstep(5.0, 0.6, behind) * smoothstep(0.5, 0.74, clump + clamp(1.0 - behind / 5.0, 0.0, 1.0) * 0.3) * 0.9;
    // a pale stirred trail that lingers after the foam has gone
    float trail = inside * 0.13 * smoothstep(0.3, 0.7, clump);
    float w = max(max(arm, churn) * (0.35 + 0.65 * fade * fade), trail) * smoothstep(0.4, 1.3, behind) * fade * on;
    vec3 wc = uWakeRainbow > 0.5 ? mix(vec3(1.0), hue(along * 0.04 + uTime * 0.2), 0.75) : uWakeCol;
    col = mix(col, wc, clamp(w, 0.0, 1.0));
    col += uGlowColor * uGlow * w;
  }

  if (foam > 0.0) {
    float sh = smoothstep(0.35, 0.75, noise(vec2(across * 1.7 + uTime * 0.5, along * 0.8)));
    vec3 fc = mix(uFoam, mix(uFoam, uLip, 0.45), sh * 0.6);
    col = mix(col, fc, clamp(foam, 0.0, 1.0));
  }
  col += uGlowColor * uGlow * (caus * near * cpatch * 0.12 + foam * 0.35);

  // the tube wall lets through dark shapes of what it rolled over
  float thin = 0.0;
  for (int i = 0; i < ${GHOST_N}; i++) {
    vec4 g = uGhost[i];
    float dx = across - g.y;
    if (abs(dx) > uW) dx -= sign(dx) * 2.0 * uW;
    float d = length(vec2(dx, (along - g.x) * 0.6));
    thin = max(thin, g.w * smoothstep(g.z, g.z * 0.35, d));
  }
  float alpha = mix(1.0, uAlphaTube, thin * smoothstep(0.5, 0.9, k) * (1.0 - isBack));
  gl_FragColor = vec4(mix(col, uFogColor, fog), alpha);
  #include <colorspace_fragment>
}`;

export function waterMaterial(): THREE.ShaderMaterial {
  const wake: THREE.Vector4[] = [];
  for (let i = 0; i < WAKE_N; i++) wake.push(new THREE.Vector4(-1e6, 0, 0, 0));
  const ghosts: THREE.Vector4[] = [];
  for (let i = 0; i < GHOST_N; i++) ghosts.push(new THREE.Vector4(0, 0, 1, 0));
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: {
      uFloor: { value: new THREE.Color() }, uWall: { value: new THREE.Color() }, uLip: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uTube: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color() }, uWakeCol: { value: new THREE.Color(0xffffff) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uGlow: { value: 0 }, uFogNear: { value: 60 }, uFogFar: { value: 220 }, uTime: { value: 0 },
      uA: { value: 5.5 }, uW: { value: 17 }, uCrest: { value: 2 }, uDetail: { value: 1 }, uAlphaTube: { value: 0.42 },
      uSkyTop: { value: new THREE.Color() }, uSwell: { value: WATER_TUNING.swell }, uRefl: { value: WATER_TUNING.reflect },
      uSunGloss: { value: WATER_TUNING.sunGloss },
      uRiderS: { value: 0 }, uWakeLen: { value: 18 }, uWakeRainbow: { value: 0 }, uExitS: { value: -1e6 }, uEnterS: { value: -1e6 },
      uWake: { value: wake },
      uGhost: { value: ghosts },
    },
  });
}

const tmp = new THREE.Color();
type Uniforms = THREE.ShaderMaterial['uniforms'];
const lerpTo = (u: Uniforms, name: string, hex: number, k: number): void => { (u[name]!.value as THREE.Color).lerp(tmp.setHex(hex), k); };
const tubeTmp = new THREE.Color();
const green = new THREE.Color(0x0f6f5a);
/** Move the water's colours toward a theme; k = 1 snaps. Allocates nothing. */
export function blendWater(m: THREE.ShaderMaterial, th: Theme, k: number): void {
  const u = m.uniforms;
  lerpTo(u, 'uFloor', th.floor, k); lerpTo(u, 'uWall', th.wall, k); lerpTo(u, 'uLip', th.lip, k);
  lerpTo(u, 'uDeep', th.deep, k); lerpTo(u, 'uFoam', th.foam, k); lerpTo(u, 'uGlowColor', th.glowColor, k);
  lerpTo(u, 'uSky', th.skyHorizon, k); lerpTo(u, 'uSkyTop', th.skyTop, k); lerpTo(u, 'uSunCol', th.sun, k);
  // tube interior: the wall colour, darker and pulled toward green
  tubeTmp.setHex(th.wall).lerp(green, 0.35).multiplyScalar(WATER_TUNING.tubeDark);
  (u.uTube!.value as THREE.Color).lerp(tubeTmp, k);
  u.uGlow!.value += (th.glow - (u.uGlow!.value as number)) * k;
  const d = th.sunDir;
  // sunDir is "x right, y up, z behind" as seen from the surfer
  (u.uSunDir!.value as THREE.Vector3).set(d[0], Math.max(0.15, d[1]), d[2]).normalize();
}

/**
 * The channel surface. Rows are snapped to a world grid of s (so the mesh
 * does not swim) in bands that get coarser with distance; each row is the
 * cross-section at its own k and scale, so the tube forms and opens in
 * place. All buffers are allocated once.
 */
export class ChannelMesh {
  readonly mesh: THREE.Mesh;
  readonly geometry = new THREE.BufferGeometry();
  readonly cols: number;
  readonly maxRows: number;
  private pos: Float32Array;
  private nrm: Float32Array;
  private dat: Float32Array;
  private posA: THREE.BufferAttribute;
  private nrmA: THREE.BufferAttribute;
  private datA: THREE.BufferAttribute;
  // one profile (in the section plane) per row; reused when k and scale repeat
  private ppx: Float32Array;
  private ppy: Float32Array;
  private pnx: Float32Array;
  private pny: Float32Array;
  private pac: Float32Array;
  private lastK = -1;
  private lastSc = -1;
  private sec: SectionPoint = { px: 0, py: 0, nx: 0, ny: 1, tilt: 0 };
  private c: Placed = newPlaced();
  /** rows written last frame */
  rows = 0;
  /** the largest k drawn last frame */
  maxK = 0;

  constructor(material: THREE.Material) {
    const T = WATER_TUNING;
    this.cols = T.inner + 1 + 2 * (T.crest + T.back);
    let rows = 0;
    let from = -T.behind;
    for (const [to, step] of T.bands) { rows += Math.ceil((to - from) / step) + 2; from = to; }
    this.maxRows = rows;
    const nv = this.cols * rows;
    this.pos = new Float32Array(nv * 3);
    this.nrm = new Float32Array(nv * 3);
    this.dat = new Float32Array(nv * 4);
    this.posA = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.nrmA = new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage);
    this.datA = new THREE.BufferAttribute(this.dat, 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posA);
    this.geometry.setAttribute('normal', this.nrmA);
    this.geometry.setAttribute('aData', this.datA);
    // Index: the inner strip first, then crests, then backs, so inside the
    // tube the inner wall wins the depth test before the outer shell is drawn.
    const C = this.cols;
    const left0 = 0, crestL = T.back, inner0 = T.back + T.crest, inner1 = inner0 + T.inner;
    const crestR = inner1, backR = inner1 + T.crest, end = C - 1;
    const idx: number[] = [];
    const strip = (c0: number, c1: number): void => {
      for (let r = 0; r < rows - 1; r++) {
        for (let c = c0; c < c1; c++) {
          const a = r * C + c, b = a + 1, d = a + C, e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      }
    };
    strip(inner0, inner1);
    strip(crestL, inner0); strip(crestR, backR);
    strip(left0, crestL); strip(backR, end);
    this.geometry.setIndex(idx);
    this.ppx = new Float32Array(C); this.ppy = new Float32Array(C);
    this.pnx = new Float32Array(C); this.pny = new Float32Array(C); this.pac = new Float32Array(C);
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** The cross-section profile at (k, scale) into the p* arrays. */
  private profile(path: ChannelPath, k: number, sc: number): void {
    if (k === this.lastK && sc === this.lastSc) return;
    this.lastK = k; this.lastSc = sc;
    const T = WATER_TUNING;
    const W = path.W;
    const C = this.cols;
    const i0 = T.back + T.crest;
    let maxX = 0, lipY = 0, lipX = 0, lipT = 0;
    const sec = this.sec;
    for (let j = 0; j <= T.inner; j++) {
      const x = -W + (2 * W * j) / T.inner;
      path.section(x, sc, k, sec);
      const c = i0 + j;
      this.ppx[c] = sec.px; this.ppy[c] = sec.py; this.pnx[c] = sec.nx; this.pny[c] = sec.ny; this.pac[c] = x;
      if (Math.abs(sec.px) > maxX) maxX = Math.abs(sec.px);
      if (j === T.inner) { lipX = sec.px; lipY = sec.py; lipT = sec.tilt; }
    }
    // crest curl and back, built for the right side and mirrored
    const crestLen = (1 - k) * T.crestLen * sc;
    const cc = 1 / (T.crestRadius * sc);
    const nCrest = T.crest, nBack = T.back;
    let tipX = lipX, tipY = lipY;
    for (let side = 0; side < 2; side++) {
      const sg = side === 0 ? -1 : 1;
      for (let j = 1; j <= nCrest; j++) {
        const e = (crestLen * j) / nCrest;
        const tl = lipT + cc * e;
        const x = lipX + (Math.sin(tl) - Math.sin(lipT)) / cc;
        const y = lipY + (Math.cos(lipT) - Math.cos(tl)) / cc;
        const c = side === 0 ? i0 - j : i0 + T.inner + j;
        this.ppx[c] = sg * x; this.ppy[c] = y; this.pnx[c] = -sg * Math.sin(tl); this.pny[c] = Math.cos(tl);
        this.pac[c] = sg * (W + (T.crestLen * j) / nCrest);
        if (j === nCrest) { tipX = x; tipY = y; }
      }
      if (nCrest === 0) { tipX = lipX; tipY = lipY; }
      // back: cubic from the curl tip, up, over the widest point, down to the sea
      const p1x = tipX, p1y = Math.max(tipY, lipY) + T.backRise * 1.4 * sc;
      const p2x = maxX + 3 * sc, p2y = lipY + T.backRise * sc;
      const p3x = maxX + T.backOut * sc, p3y = -0.6;
      for (let j = 1; j <= nBack; j++) {
        const u = j / nBack, v = 1 - u;
        const x = v * v * v * tipX + 3 * v * v * u * p1x + 3 * v * u * u * p2x + u * u * u * p3x;
        const y = v * v * v * tipY + 3 * v * v * u * p1y + 3 * v * u * u * p2y + u * u * u * p3y;
        // derivative for the outward normal
        const dx = 3 * v * v * (p1x - tipX) + 6 * v * u * (p2x - p1x) + 3 * u * u * (p3x - p2x);
        const dy = 3 * v * v * (p1y - tipY) + 6 * v * u * (p2y - p1y) + 3 * u * u * (p3y - p2y);
        const l = Math.hypot(dx, dy) || 1;
        const c = side === 0 ? i0 - nCrest - j : i0 + T.inner + nCrest + j;
        this.ppx[c] = sg * x; this.ppy[c] = y;
        this.pnx[c] = sg * (dy / l); this.pny[c] = -dx / l;
        if (this.pny[c]! < 0) { this.pnx[c] = -this.pnx[c]!; this.pny[c] = -this.pny[c]!; }
        this.pac[c] = sg * (W + T.crestLen + 1 + j * 1.5);
      }
    }
    void C;
  }

  /** Rebuild every row around the rider at `s`. */
  update(path: ChannelPath, s: number): void {
    const T = WATER_TUNING;
    const C = this.cols;
    let r = 0;
    let from = -T.behind;
    let maxK = 0;
    const pos = this.pos, nrm = this.nrm, dat = this.dat;
    for (let b = 0; b < T.bands.length; b++) {
      const band = T.bands[b]!;
      const to = band[0], step = band[1];
      // world-snapped rows in [s + from, s + to)
      let rs = Math.ceil((s + from) / step) * step;
      if (b === 0) rs = Math.floor((s + from) / step) * step;
      for (; rs < s + to && r < this.maxRows; rs += step) {
        this.row(path, rs, r++, pos, nrm, dat, C);
        const k = this.rowK;
        if (k > maxK) maxK = k;
      }
      from = to;
    }
    // last band ends exactly at the far edge
    if (r < this.maxRows) this.row(path, s + from, r++, pos, nrm, dat, C);
    // spare rows collapse onto the last one
    const last = r - 1;
    for (let q = r; q < this.maxRows; q++) {
      pos.copyWithin(q * C * 3, last * C * 3, (last + 1) * C * 3);
      nrm.copyWithin(q * C * 3, last * C * 3, (last + 1) * C * 3);
      dat.copyWithin(q * C * 4, last * C * 4, (last + 1) * C * 4);
    }
    this.rows = r;
    this.maxK = maxK;
    this.posA.needsUpdate = true;
    this.nrmA.needsUpdate = true;
    this.datA.needsUpdate = true;
  }

  private rowK = 0;
  private row(path: ChannelPath, rs: number, r: number, pos: Float32Array, nrm: Float32Array, dat: Float32Array, C: number): void {
    const k = path.kAt(rs);
    const sc = path.scaleAt(rs);
    this.rowK = k;
    this.profile(path, k, sc);
    const c = path.centre(rs, this.c);
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
    let o3 = r * C * 3, o4 = r * C * 4;
    for (let j = 0; j < C; j++) {
      const px = this.ppx[j]!, py = this.ppy[j]!, nx = this.pnx[j]!;
      pos[o3] = c.x + cy * px; pos[o3 + 1] = py; pos[o3 + 2] = c.z + sy * px;
      nrm[o3] = cy * nx; nrm[o3 + 1] = this.pny[j]!; nrm[o3 + 2] = sy * nx;
      dat[o4] = this.pac[j]!; dat[o4 + 1] = rs; dat[o4 + 2] = k; dat[o4 + 3] = 0;
      o3 += 3; o4 += 4;
    }
  }
}
