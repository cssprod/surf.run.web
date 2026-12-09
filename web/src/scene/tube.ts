// Tube extras (ART_DIRECTION "Tube interior"): the glowing ring of daylight
// at the exit, drips from the roof and mist at the exit. The tube's shape is
// the water mesh itself (cross-section rows at k up to 1), and its darker,
// greener look with moving light bands is in the water shader; this file
// finds the tube around the rider and feeds the shader its ends.
import * as THREE from 'three';
import type { Course } from '@sim/types';
import { tubeRadius } from '@sim/lateral';
import { newPlaced, type ChannelPath } from './profile';
import type { Spray } from './spray';

/** View-only constants of the tube. */
export const TUBE_TUNING = {
  /** look this far ahead for a tube to light */
  ahead: 260,
  /** drips per second inside a tube */
  drips: 5,
  /** mist puffs per second near the exit */
  mist: 40,
  ringColor: 0xfff4d0,
};

function ringTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.15)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TubeFx {
  readonly group = new THREE.Group();
  private ring: THREE.Mesh;
  /** s of the current or next tube's entry and exit (-1e6 when none) */
  enterS = -1e6;
  exitS = -1e6;
  private p = newPlaced();
  private dripAcc = 0;
  private mistAcc = 0;
  private seed = 1;

  constructor() {
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        map: ringTexture(), color: TUBE_TUNING.ringColor, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
      }),
    );
    this.ring.renderOrder = 6;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  private rnd(): number {
    // view-only scatter (not gameplay): a small LCG so nothing allocates
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Find the tube around s, place the exit ring, spawn drips and mist. */
  update(c: Course, path: ChannelPath, s: number, riderX: number, dt: number, spray: Spray, time: number): void {
    this.enterS = this.exitS = -1e6;
    const t = path.t;
    const segs = c.segs;
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i]!;
      if (sg.close0 < 0) continue;
      if (sg.close1 + t.tubeLead < s) continue;
      if (sg.close0 - t.tubeLead > s + TUBE_TUNING.ahead) break;
      this.enterS = sg.close0; this.exitS = sg.close1;
      break;
    }
    const has = this.exitS > -1e5 && this.exitS > s - 5;
    this.ring.visible = has;
    if (!has) return;
    const p = path.place(this.exitS, 0, 0, this.p, 1);
    const sc = p.scale;
    const Rt = tubeRadius(t) * sc;
    // ring centre: the middle of the tube circle at the exit, facing down the channel
    path.centre(this.exitS, p);
    this.ring.position.set(p.x, Rt, p.z);
    this.ring.rotation.set(0, -p.yaw, 0);
    const pulse = 1 + Math.sin(time * 3) * 0.03;
    this.ring.scale.setScalar(Rt * 1.12 * pulse);

    const k = path.kAt(s);
    if (k < 0.6) return;
    // drips from the roof ahead of the rider (the side of the circle opposite him)
    this.dripAcc += dt * TUBE_TUNING.drips;
    const W = path.W;
    while (this.dripAcc >= 1) {
      this.dripAcc -= 1;
      let x = riderX + W + (this.rnd() - 0.5) * W * 1.2;
      if (x > W) x -= 2 * W;
      const ds = 6 + this.rnd() * 40;
      const q = path.place(s + ds, x, 0.1, this.p);
      spray.emit(q.x, q.y, q.z, q.nx * 4, q.ny * 4, q.nz * 4, 0.05 + this.rnd() * 0.04, 1.0, 0xd8fff6, 1, -0.3);
    }
    // mist at the exit
    if (this.exitS - s < 70) {
      this.mistAcc += dt * TUBE_TUNING.mist;
      while (this.mistAcc >= 1) {
        this.mistAcc -= 1;
        const x = (this.rnd() * 2 - 1) * W;
        const q = path.place(this.exitS + (this.rnd() - 0.5) * 6, x, 0.4 + this.rnd(), this.p, 1);
        spray.emit(q.x, q.y, q.z, (this.rnd() - 0.5) * 2, 0.5, 0, 0.6 + this.rnd() * 0.6, 1.4, 0xffffff, 0.05, 1.5);
      }
    }
  }
}
