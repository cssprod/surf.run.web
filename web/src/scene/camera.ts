// The run camera (ART_DIRECTION "Camera"): behind and above the rider,
// following 80% of the rider's sideways position with a short lag, looking
// 14 m ahead down the channel's tangent (so the meander never shows as a
// sideways slide), pulling back and rising with speed, rolling a quarter of
// the wall tilt in the open and the full tilt in a tube. Allocates nothing.
//
// The sideways follow wraps across the seam only inside a tube (where the
// sim wraps x); in the open every target is clamped to the lips. (It used to
// wrap everywhere, so riding into a lip with sideways speed - x + lead past
// W - flipped the look point to the far wall: a 43 degree yaw jump.) In the
// air the camera follows where the rider is drawn, not the sim's x: off a lip
// the drawn rider arcs about 2 m in toward the channel (profile.ts,
// SCENE_PATH_AIR_UP), which used to sweep him a third of the screen across.
import * as THREE from 'three';
import { newPlaced, type ChannelPath } from './profile';

/** View-only constants of the camera (the numbers of ART_DIRECTION). */
export const CAMERA_TUNING = {
  back: 6.5,
  backPerSpeed: 0.035,
  speedFrom: 35,
  /** high enough that the lane 15 to 40 m ahead shows over the rider's head (beta: a centre rock hid behind him) */
  height: 3.5,
  heightTop: 4.2,
  /** share of the rider's sideways position followed (open; a tube follows fully), and how fast (1/s) */
  side: 0.8,
  follow: 5,
  followTube: 9,
  /** the follow leads by the sideways speed, so a steady carve or loop is not left behind */
  lead: 0.8,
  /** how fast (1/s) the speed used for the lead follows the rider's (the sim flips vx at a lip in one tick) */
  leadRate: 4,
  /** tube blend from which a target may wrap across the seam at the top (the sim wraps x only inside a tube) */
  wrapK: 0.98,
  /** tube blend from which the lagged follow still takes the short way across the seam (a tube opening up) */
  seamK: 0.5,
  lookAhead: 20,
  lookUp: 0.75,
  /** share of the way from the camera's line to the rider's that the look point takes */
  lookRider: 0.7,
  /** the same in portrait: the view is narrow, so it turns further toward a rider high on a wall */
  lookRiderPortrait: 0.85,
  /** with the on-screen cluster showing, the picture is slid away from its side by this fraction of the width,
   * so the rider is not under the power pad when he rides that wall */
  padShiftPortrait: 0.06,
  padShiftLandscape: 0.04,
  /** the look point moves with the drawn rider's air offset by this share */
  lookAir: 0.85,
  /** how much the camera's lift leans from straight up toward the wall normal: open, tube */
  leanOpen: 0.3,
  /** roll as a share of the wall tilt in the open (the tube uses 1) */
  rollOpen: 0.25,
  rollReduced: 0.35,
  fov: 64,
  fovPortrait: 12,
  fovSpeed: 7,
  fovBoost: 8,
  /** share of the drawn rider's air offset (from the water point under him) the camera follows: up, sideways */
  airFollow: 0.45,
  airSide: 0.85,
  /** and of the look point, sideways (up is lookAir) */
  lookAirSide: 1,
  /** how fast (1/s) the followed air offset follows the drawn rider: up, sideways */
  airRate: 5,
  airSideRate: 9,
  shakeDecay: 5,
};

/** Share of the way to a target covered in `dt` at `rate` (1/s): the same follow at 60, 90 or 120 frames a second
 * (the old `min(1, rate * dt)` followed faster at a low frame rate and jerked on a long frame). */
const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1200);
  private cx = 0;
  private lx = 0;
  /** smoothed sideways speed for the lead */
  private svx = 0;
  /** smoothed offset of the drawn rider from the water point under him (air, hover): sideways along the channel's right, up */
  private aside = 0; private aup = 0;
  private started = false;
  private shakeA = 0;
  private time = 0;
  private p = newPlaced();
  private q = newPlaced();
  private r = newPlaced();

  /** A sideways position kept on the strip: wrapped across the tube's seam, else clamped to the lips. */
  private fit(v: number, W: number, wrap: boolean): number {
    if (!wrap) return Math.max(-W, Math.min(W, v));
    return v > W ? v - 2 * W : v <= -W ? v + 2 * W : v;
  }
  /** A sideways difference, the short way round when wrapping. */
  private short(d: number, W: number, wrap: boolean): number {
    if (!wrap) return d;
    return d > W ? d - 2 * W : d < -W ? d + 2 * W : d;
  }
  /** roll applied last frame (radians), for the lab */
  roll = 0;
  reduceMotion = false;

  reset(): void { this.started = false; this.shakeA = 0; }

  /** Kick the camera: landings, hits, smashes. */
  shake(amount: number): void { this.shakeA = Math.max(this.shakeA, amount); }

  /**
   * @param s rider's course position, @param x rider's x (reference m), @param h height above the water,
   * @param v forward speed, @param topSpeed the speed the height and fov reach their top at.
   */
  update(path: ChannelPath, s: number, x: number, vx: number, h: number, v: number, topSpeed: number,
    boost: boolean, aspect: number, dt: number): void {
    const T = CAMERA_TUNING;
    const W = path.W;
    this.time += dt;
    const kHere = path.kAt(s);
    const side = T.side + (1 - T.side) * kHere;
    const follow = T.follow + (T.followTube - T.follow) * kHere;
    // across the seam at the top of a tube take the short way; in the open never wrap, clamp to the lips
    const wrap = kHere >= T.wrapK;
    const seam = kHere >= T.seamK;
    if (!this.started) this.svx = vx;
    // the lead uses a smoothed sideways speed: the sim flips vx at a lip launch in one tick
    this.svx += (vx - this.svx) * ease(T.leadRate, dt);
    const lead = this.fit(x + this.svx * T.lead / follow, W, wrap);
    const target = this.fit(lead * side, W, wrap);
    // the drawn rider's offset from the water point under him (off a lip it leans up and in, profile.ts)
    let oside = 0, oup = 0;
    if (h !== 0) {
      const g = path.place(s, x, 0, this.p), a = path.place(s, x, h, this.r);
      oside = (a.x - g.x) * Math.cos(g.yaw) + (a.z - g.z) * Math.sin(g.yaw);
      oup = a.y - g.y;
    }
    if (!this.started) {
      this.cx = target; this.lx = lead; this.aside = oside; this.aup = oup; this.started = true;
    }
    const kf = ease(follow, dt);
    this.cx = this.fit(this.cx + this.short(target - this.cx, W, seam) * kf, W, seam);
    // the look point follows the rider fully (same lag), so the rider stays in frame on a lip
    this.lx = this.fit(this.lx + this.short(lead - this.lx, W, seam) * kf, W, seam);
    this.aside += (oside - this.aside) * ease(T.airSideRate, dt);
    this.aup += (oup - this.aup) * ease(T.airRate, dt);

    const sp = Math.min(1, Math.max(0, (v - T.speedFrom) / Math.max(1, topSpeed - T.speedFrom)));
    const back = T.back + T.backPerSpeed * Math.max(0, v - T.speedFrom);
    const height = T.height + (T.heightTop - T.height) * sp;

    const cs = s - back;
    const p = path.place(cs, this.cx, 0, this.p);
    const k = p.k;
    // lift direction: straight up leaning toward the normal in the open, the normal in a tube
    const lean = T.leanOpen + (1 - T.leanOpen) * k;
    let ux = p.nx * lean, uy = 1 - lean + p.ny * lean, uz = p.nz * lean;
    let l = Math.hypot(ux, uy, uz) || 1;
    ux /= l; uy /= l; uz /= l;
    const cam = this.camera;
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    const as = this.aside * T.airSide;
    cam.position.set(p.x + ux * height + cy * as, p.y + uy * height + this.aup * T.airFollow, p.z + uz * height + sy * as);

    // roll about the forward axis
    let roll = p.tilt * (T.rollOpen + (1 - T.rollOpen) * k);
    if (this.reduceMotion) roll = Math.max(-T.rollReduced, Math.min(T.rollReduced, roll));
    this.roll = roll;
    // right = (cos yaw, 0, sin yaw); up = cos(roll) * Y - sin(roll) * right
    cam.up.set(-Math.sin(roll) * cy, Math.cos(roll), -Math.sin(roll) * sy);

    // look ahead at the followed line, a little off the water
    const lookX = this.cx + this.short(this.lx - this.cx, W, seam) * (aspect < 0.8 ? T.lookRiderPortrait : T.lookRider);
    const q = path.place(s + T.lookAhead, lookX, 0, this.q);
    const lu = T.lookUp, la = T.lookAir;
    ux = q.nx * lean; uy = 1 - lean + q.ny * lean; uz = q.nz * lean;
    l = Math.hypot(ux, uy, uz) || 1;
    const ls = this.aside * T.lookAirSide;
    let tx = q.x + (ux / l) * lu + Math.cos(q.yaw) * ls, ty = q.y + (uy / l) * lu + this.aup * la, tz = q.z + (uz / l) * lu + Math.sin(q.yaw) * ls;

    // shake
    if (this.shakeA > 0.001) {
      const a = this.shakeA * (this.reduceMotion ? 0.3 : 1);
      const t = this.time * 40;
      const sx = Math.sin(t * 1.3) * a, syy = Math.sin(t * 1.7 + 1) * a;
      cam.position.x += sx * 0.3; cam.position.y += syy * 0.3;
      tx += sx; ty += syy;
      this.shakeA *= Math.max(0, 1 - T.shakeDecay * dt);
    }
    cam.lookAt(tx, ty, tz);

    const fov = T.fov + (aspect < 0.8 ? T.fovPortrait : 0) + T.fovSpeed * sp + (boost ? T.fovBoost : 0);
    if (Math.abs(cam.fov - fov) > 0.02 || cam.aspect !== aspect) {
      cam.fov += (fov - cam.fov) * ease(6, dt);
      if (Math.abs(cam.fov - fov) < 0.05) cam.fov = fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }

  /** The side the on-screen cluster is on (-1 left, 1 right, 0 none): the picture slides the other way. */
  setPadSide(side: number, aspect: number): void {
    this.padSide = side;
    this.applyShift(aspect);
  }

  private padSide = 0;
  private applyShift(aspect: number): void {
    const f = -this.padSide * (aspect < 0.8 ? CAMERA_TUNING.padShiftPortrait : CAMERA_TUNING.padShiftLandscape);
    if (f === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(1, 1, -f, 0, 1, 1);
  }

  /** Snap the field of view (after a resize or on the first frame). */
  snapFov(aspect: number, boost: boolean): void {
    const T = CAMERA_TUNING;
    this.camera.fov = T.fov + (aspect < 0.8 ? T.fovPortrait : 0) + (boost ? T.fovBoost : 0);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.applyShift(aspect);
  }
}
