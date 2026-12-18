// Cartoon water for the barrel wall, the close-out curtain and the open sea
// (docs/ART_DIRECTION.md section 4). Everything is procedural in the shader:
// a deep-to-lip colour gradient, world-anchored ripple rings that stream past
// at riding speed, flow streaks running up the face, a scalloped foam band at
// the lip, star sparkles, and the scene's linear fog.
import * as THREE from 'three';

const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform float uR;
  uniform float uLip;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uLipCol;
  uniform vec3 uLine;
  uniform vec3 uFoam;
  uniform vec3 uFlat;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uGlow;
  varying vec3 vWorld;
  varying float vAcross;
  varying float vDepth;
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;

const VERT = /* glsl */ `
  ${COMMON}
  attribute float across;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vAcross = across;
    vec4 mv = viewMatrix * w;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  ${COMMON}
  uniform float uCurtain;
  void main() {
    // Track coordinate: items sit at z = -(s - scroll), so s = scroll - z.
    float S = uScroll - vWorld.z;
    float ang = vAcross;                 // radians on the arc, negative = flat sea
    float meters = ang * uR;              // distance across the wall
    float f = clamp(ang / uLip, 0.0, 1.0); // 0 trough .. 1 lip
    vec3 col;
    if (ang < 0.0) {
      // open water beside the trough: flat colour, lighter far away
      col = mix(uDeep, uFlat, smoothstep(0.0, 5.0, -meters));
    } else {
      col = mix(uDeep, uMid, smoothstep(0.0, 0.45, f));
      col = mix(col, uLipCol, smoothstep(0.68, 0.98, f));
    }
    // the curtain (close-out) is a deeper, glossier sheet
    col = mix(col, uDeep * 0.8 + uLipCol * 0.15, uCurtain);

    // Ripple rings: wavy bands around the tube, fixed to the water so they
    // stream past at riding speed. Thin bright crest, soft shadow behind it.
    float wob = sin(meters * 0.55 + S * 0.08) * 1.4 + sin(meters * 1.7 - uTime * 0.9) * 0.35;
    float k = fract((S + wob) / 2.6);
    float crest = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.06, 0.2, k));
    float shade = smoothstep(0.2, 0.55, k) * (1.0 - smoothstep(0.55, 1.0, k));
    float fadeFar = 1.0 - smoothstep(25.0, 110.0, vDepth);
    col = mix(col, uLine, crest * 0.55 * fadeFar);
    col *= 1.0 - shade * 0.07;

    // Flow streaks running up the face and over the lip.
    if (ang >= 0.0) {
      float lane = floor(S / 0.9);
      float r = hash21(vec2(lane, 3.0));
      float up = fract(meters * 0.18 - uTime * (0.35 + r * 0.25) + r * 7.0);
      float streak = smoothstep(0.0, 0.04, up) * (1.0 - smoothstep(0.04, 0.35, up));
      float laneMask = smoothstep(0.42, 0.5, abs(fract(S / 0.9) - 0.5)) * step(0.55, r);
      col = mix(col, uFoam, streak * laneMask * 0.5 * smoothstep(0.25, 0.7, f) * fadeFar);
    }

    // Glow just under the lip, where the sun shines through.
    col += uLipCol * uGlow * smoothstep(0.7, 0.98, f) * 0.35 * (1.0 - uCurtain);

    // Scalloped foam band along the lip edge.
    float scallop = 0.035 * sin(S * 2.3 + uTime * 2.0) + 0.02 * sin(S * 5.1 - uTime * 3.0);
    float foam = smoothstep(0.9 + scallop, 0.95 + scallop, f);
    // bubbles in the foam so a close-up band is never a flat white sheet
    vec2 bq = vec2(S * 2.2 + uTime * 0.3, meters * 2.2);
    vec2 bc = floor(bq);
    float br = 0.18 + 0.22 * hash21(bc + 7.0);
    float bub = 1.0 - smoothstep(br - 0.06, br, length(fract(bq) - 0.5 + (vec2(hash21(bc), hash21(bc + 3.0)) - 0.5) * 0.4));
    vec3 foamCol = mix(uFoam, mix(uFoam, uLipCol, 0.55), bub * 0.6);
    col = mix(col, foamCol, foam * (1.0 - uCurtain * 0.6));

    // Star sparkles on the sunny face.
    vec2 cell = floor(vec2(S * 1.1, meters * 1.6));
    float h = hash21(cell);
    vec2 fr = fract(vec2(S * 1.1, meters * 1.6)) - 0.5;
    float tw = 0.5 + 0.5 * sin(uTime * 4.0 + h * 40.0);
    float star = step(0.965, h) * tw * (1.0 - smoothstep(0.02, 0.18, length(fr) + abs(fr.x * fr.y) * 6.0));
    col = mix(col, vec3(1.0), star * fadeFar * (ang < 0.0 ? 0.5 : 0.85));

    float fog = smoothstep(uFogNear, uFogFar, vDepth);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
    #include <colorspace_fragment>
  }
`;

export interface WaterColors { deep: number; mid: number; lip: number; line: number; foam: number; flat: number }

export function waterMaterial(curtain = 0): THREE.ShaderMaterial {
  const c = (): THREE.Color => new THREE.Color();
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uScroll: { value: 0 }, uR: { value: 4 }, uLip: { value: (150 * Math.PI) / 180 },
      uDeep: { value: c() }, uMid: { value: c() }, uLipCol: { value: c() }, uLine: { value: c() },
      uFoam: { value: c() }, uFlat: { value: c() }, uFogColor: { value: c() },
      uFogNear: { value: 40 }, uFogFar: { value: 150 }, uGlow: { value: 1 }, uCurtain: { value: curtain },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
  });
}

/**
 * Unit-radius arc strip from angle a0 to a1 (degrees), z from 0 to -1, with
 * an `across` attribute (radians on the arc; negative metres/R on the flat).
 */
export function arcStrip(a0: number, a1: number, n: number, flatLeft: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const across: number[] = [];
  const idx: number[] = [];
  const DEG = Math.PI / 180;
  const vert = (x: number, y: number, ac: number): void => {
    for (const z of [0, -1]) { pos.push(x, y, z); across.push(ac); }
  };
  if (flatLeft) { vert(-30, 0, -30); vert(-3, 0, -3); vert(-0.6, 0, -0.6); }
  for (let i = 0; i <= n; i++) {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    vert(Math.sin(a), 1 - Math.cos(a), a);
  }
  const rows = n + (flatLeft ? 3 : 0);
  for (let i = 0; i < rows; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('across', new THREE.Float32BufferAttribute(across, 1));
  geo.setIndex(idx);
  return geo;
}

/** Sky dome: vertical gradient, sun or moon disc with a soft glow. */
export function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSea: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uDisc: { value: new THREE.Color() }, uDiscOn: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSea; uniform vec3 uSunDir; uniform vec3 uDisc; uniform float uDiscOn;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        // horizon -> pale sky -> deep sky, so a warm horizon never greys the blue
        vec3 mid = mix(uTop, vec3(1.0), 0.45);
        vec3 col = y > 0.0
          ? (y < 0.14 ? mix(uHorizon, mid, smoothstep(0.0, 0.14, y)) : mix(mid, uTop, smoothstep(0.14, 0.7, y)))
          : mix(uHorizon, uSea, smoothstep(0.0, 0.02, -y));
        float d = dot(normalize(vDir), normalize(uSunDir));
        col += uDisc * uDiscOn * (smoothstep(0.9, 1.0, d) * 0.35 + smoothstep(0.995, 0.997, d) * 1.2);
        gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

/** Open sea out to the horizon, with soft ripples and fog to the horizon colour. */
export function seaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNear: { value: new THREE.Color() }, uFar: { value: new THREE.Color() }, uLine: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() }, uTime: { value: 0 }, uScroll: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying float vDist;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vDist = length((viewMatrix * w).xyz);
        gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uNear; uniform vec3 uFar; uniform vec3 uLine; uniform vec3 uHorizon; uniform float uTime; uniform float uScroll;
      varying vec3 vWorld; varying float vDist;
      void main() {
        vec3 col = mix(uNear, uFar, smoothstep(30.0, 260.0, vDist));
        float S = uScroll - vWorld.z;
        float k = fract((S + sin(vWorld.x * 0.08 + uTime * 0.3) * 4.0) / 7.0);
        float crest = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.05, 0.16, k));
        col = mix(col, uLine, crest * 0.35 * (1.0 - smoothstep(40.0, 160.0, vDist)));
        col = mix(col, uHorizon, smoothstep(200.0, 380.0, vDist) * 0.85);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    fog: false,
  });
}
