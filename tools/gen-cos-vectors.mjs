// Reference values from V8 (Node 22) for the fdlibm cos tests in both builds: Math.cos at many angles
// the sim can produce, and the first mulberry32 outputs for some seeds.
// Doubles are stored as 16-hex-digit IEEE bit patterns so nothing is lost.
// Usage (on Node 22, whose V8 uses fdlibm cos): node tools/gen-cos-vectors.mjs > sim/test/cos-vectors.json
// Rarely needed: the values are fdlibm's and do not change. npm run handoff copies
// the file to handoff/vectors/cos.json for the Unity port.
const buf = new DataView(new ArrayBuffer(8));
const bits = (x) => { buf.setFloat64(0, x); return buf.getBigUint64(0).toString(16).padStart(16, '0'); };

// Deterministic sweep (no Math.random): an LCG for the "random" part.
let lcg = 12345;
const next = () => { lcg = (Math.imul(lcg, 1103515245) + 12345) >>> 0; return lcg / 4294967296; };
const DEG = Math.PI / 180;
const xs = [];
for (let d = 0; d <= 180; d += 0.25) xs.push(d * DEG);                 // grid in degrees
for (let i = 0; i < 20000; i++) xs.push(next() * 150 * DEG);           // sim range
for (let i = 0; i < 2000; i++) xs.push((next() * 2 - 1) * 1000);       // wider, both signs
for (const k of [1, 2, 3, 4, 5, 31, 32, 33]) {                          // near multiples of pi/2
  const c = k * Math.PI / 2;
  let x = c;
  for (let j = 0; j < 20; j++) { xs.push(x, -x); x = Math.nextUp ? Math.nextUp(x) : x * (1 + 2 ** -52); }
  buf.setFloat64(0, c);
  const b = buf.getBigUint64(0);
  for (let j = -20n; j <= 20n; j++) { buf.setBigUint64(0, b + j); xs.push(buf.getFloat64(0)); }
}
xs.push(0, -0, 1e-9, 2 ** -28, 0.3, 0.78125, Math.PI / 4, 3 * Math.PI / 4, 2 ** 19 * Math.PI / 2 * 0.999);
const cos = xs.map((x) => [bits(x), bits(Math.cos(x))]);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const mulberry = [0, 1, 2, 3, 4, 5, 42, 123456789, 4294967295].map((seed) => {
  const r = rng(seed);
  return { seed, values: Array.from({ length: 50 }, () => bits(r())) };
});

process.stdout.write(JSON.stringify({ node: process.version, cos, mulberry }) + '\n');
