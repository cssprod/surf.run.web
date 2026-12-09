// The run camera (ART_DIRECTION "Camera"): behind and above the rider,
// following 80% of the rider's sideways position with a short lag, looking
// 14 m ahead down the channel's tangent (so the meander never shows as a
// sideways slide), pulling back and rising with speed, rolling a quarter of
// the wall tilt in the open and the full tilt in a tube. Allocates nothing.
import * as THREE from 'three';
import { newPlaced, type ChannelPath } from './profile';

/** View-only constants of the camera (the numbers of ART_DIRECTION). */
export const CAMERA_TUNING = {
  back: 6.5,
  backPerSpeed: 0.035,
  speedFrom: 35,
  height: 2.9,
  heightTop: 3.6,
  /** share of the rider's sideways position followed (open; a tube follows fully), and how fast (1/s) */
  side: 0.8,
  follow: 5,
  followTube: 9,
  /** the follow leads by the sideways speed, so a steady carve or loop is not left behind */
  lead: 0.8,
  lookAhead: 14,
  lookUp: 1.0,
  /** share of the way from the camera's line to the rider's that the look point takes */
  lookRider: 0.7,
  /** the look point rises with the rider's height by this share */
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
  /** share of the rider's height above the water the camera follows */
  airFollow: 0.45,
  shakeDecay: 5,
};

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1200);
  private cx = 0;
  private lx = 0;
  private ch = 0;
  private started = false;
  private shakeA = 0;
  private time = 0;
  private p = newPlaced();
  private q = newPlaced();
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
    let target = (x + vx * T.lead / follow) * side;
    if (target > W) target -= 2 * W; else if (target <= -W) target += 2 * W;
    if (!this.started) { this.cx = target; this.lx = x; this.ch = h; this.started = true; }
    // lagged sideways follow; across the stitch at the top of a tube take the short way
    let d = target - this.cx;
    if (d > W) d -= 2 * W; else if (d < -W) d += 2 * W;
    this.cx += d * Math.min(1, follow * dt);
    if (this.cx > W) this.cx -= 2 * W; else if (this.cx <= -W) this.cx += 2 * W;
    // the look point follows the rider fully (same lag), so the rider stays in frame on a lip
    let dl = x + vx * T.lead / follow - this.lx;
    if (dl > W) dl -= 2 * W; else if (dl < -W) dl += 2 * W;
    this.lx += dl * Math.min(1, follow * dt);
    if (this.lx > W) this.lx -= 2 * W; else if (this.lx <= -W) this.lx += 2 * W;
    this.ch += (Math.max(0, h) - this.ch) * Math.min(1, 5 * dt);

    const sp = Math.min(1, Math.max(0, (v - T.speedFrom) / Math.max(1, topSpeed - T.speedFrom)));
    const back = T.back + T.backPerSpeed * Math.max(0, v - T.speedFrom);
    const height = T.height + (T.heightTop - T.height) * sp + this.ch * T.airFollow;

    const cs = s - back;
    const p = path.place(cs, this.cx, 0, this.p);
    const k = p.k;
    // lift direction: straight up leaning toward the normal in the open, the normal in a tube
    const lean = T.leanOpen + (1 - T.leanOpen) * k;
    let ux = p.nx * lean, uy = 1 - lean + p.ny * lean, uz = p.nz * lean;
    let l = Math.hypot(ux, uy, uz) || 1;
    ux /= l; uy /= l; uz /= l;
    const cam = this.camera;
    cam.position.set(p.x + ux * height, p.y + uy * height, p.z + uz * height);

    // roll about the forward axis
    let roll = p.tilt * (T.rollOpen + (1 - T.rollOpen) * k);
    if (this.reduceMotion) roll = Math.max(-T.rollReduced, Math.min(T.rollReduced, roll));
    this.roll = roll;
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    // right = (cos yaw, 0, sin yaw); up = cos(roll) * Y - sin(roll) * right
    cam.up.set(-Math.sin(roll) * cy, Math.cos(roll), -Math.sin(roll) * sy);

    // look ahead at the followed line, a little off the water
    const lookX = this.cx + (this.lx - this.cx) * T.lookRider;
    const q = path.place(s + T.lookAhead, lookX, 0, this.q);
    const lu = T.lookUp + this.ch * T.lookAir;
    ux = q.nx * lean; uy = 1 - lean + q.ny * lean; uz = q.nz * lean;
    l = Math.hypot(ux, uy, uz) || 1;
    let tx = q.x + (ux / l) * lu, ty = q.y + (uy / l) * lu, tz = q.z + (uz / l) * lu;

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
      cam.fov += (fov - cam.fov) * Math.min(1, 6 * dt);
      if (Math.abs(cam.fov - fov) < 0.05) cam.fov = fov;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }

  /** Snap the field of view (after a resize or on the first frame). */
  snapFov(aspect: number, boost: boolean): void {
    const T = CAMERA_TUNING;
    this.camera.fov = T.fov + (aspect < 0.8 ? T.fovPortrait : 0) + (boost ? T.fovBoost : 0);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
