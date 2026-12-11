import * as THREE from 'three/webgpu';

import { bombHeat } from '@/games/resolvers/passTheBomb';

import { Burst, damp, glowMaterial, makeTable, metalMaterial, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin, playEmotes, seatedPlayers } from './common';

/** A cartoon bomb that heats up the longer the current holder has had it. */
export class BombScene extends BaseScene {
  readonly camera = { position: [0, 3.2, 7.2], target: [0, 1.15, 0] } as const;
  private readonly ring = new TokenRing(2.8);
  private readonly bomb = new THREE.Group();
  private readonly spark: THREE.Mesh;
  private readonly sparkMaterial: THREE.MeshStandardMaterial;
  private readonly blast = new Burst(180, COLORS.amber, 0.09);
  private readonly light = new THREE.PointLight(COLORS.amber, 12, 12, 1.6);
  private heat = 0;
  private exploded = false;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 28, 18), metalMaterial(COLORS.graphite, 0.42));
    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8),
      metalMaterial(COLORS.ivory, 0.55),
    );
    fuse.position.y = 0.85;
    this.sparkMaterial = glowMaterial(COLORS.amber, 1.6);
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), this.sparkMaterial);
    this.spark.position.y = 1.18;
    this.bomb.add(body, fuse, this.spark);
    this.bomb.position.y = 1.05;
    this.light.position.set(0, 2.2, 0.4);
    this.group.add(makeTable(3.4), this.bomb, this.ring.group, this.blast.mesh, this.light);
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hostNow } = frame;
    const live = snap.match.live?.kind === 'bomb' ? snap.match.live : null;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);
    playEmotes(this.ring, frame);
    const held = live === null ? 0 : hostNow - live.heldAt;
    const target = snap.match.phase === 'RESULTS' ? 1 : bombHeat(held);
    this.heat = damp(this.heat, target, 6, dt);

    if (live !== null && snap.match.phase !== 'RESULTS') {
      for (const id of this.ring.ids()) {
        this.ring.setAccent(id, id === live.holder ? COLORS.crimson : null);
      }
    }

    if (this.consumeResults(frame)) {
      this.exploded = true;
      this.blast.emit(this.bomb.position, 140, 5);
      this.ctx.shake(0.85);
    } else if (snap.match.phase !== 'RESULTS') {
      this.exploded = false;
    }

    const beat = reduced ? 1 : 1 + Math.sin(time * (4 + this.heat * 18)) * (0.02 + this.heat * 0.08);
    this.bomb.visible = !this.exploded;
    this.bomb.scale.setScalar(beat);
    this.bomb.rotation.y += dt * (reduced ? 0 : (0.4 + this.heat * 2) * drumSpin(frame));
    this.sparkMaterial.emissive.set(this.heat > 0.55 ? COLORS.crimson : COLORS.amber);
    this.sparkMaterial.emissiveIntensity = 1.2 + this.heat * 2;
    this.light.color.set(this.heat > 0.55 ? COLORS.crimson : COLORS.amber);
    this.light.intensity = this.exploded ? damp(this.light.intensity, 0, 4, dt) : 8 + this.heat * 22;
    if (snap.match.phase === 'TIMER' && this.heat > 0.45 && !reduced) {
      this.ctx.shake((this.heat - 0.45) * 0.08);
    }
    this.blast.update(dt);
  }
}
