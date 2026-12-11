import * as THREE from 'three/webgpu';

import { switchHeat } from '@/games/resolvers/deadSwitch';

import { Burst, damp, makeTable, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin, playEmotes, seatedPlayers } from './common';

const CALM = new THREE.Color(COLORS.cobalt);
const HOT = new THREE.Color(COLORS.crimson);

/** Shared plasma core. It climbs with the round, and the pop stays a secret. */
export class SwitchScene extends BaseScene {
  readonly camera = { position: [0, 3.3, 7.2], target: [0, 1.1, 0] } as const;
  private readonly ring = new TokenRing(2.9);
  private readonly core: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly blast = new Burst(200, COLORS.cobalt, 0.08);
  private readonly light = new THREE.PointLight(COLORS.cobalt, 14, 14, 1.5);
  private readonly tint = new THREE.Color(COLORS.cobalt);
  private heat = 0;
  private exploded = false;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.material = new THREE.MeshStandardMaterial({
      color: COLORS.graphite,
      emissive: COLORS.cobalt,
      emissiveIntensity: 0.7,
      roughness: 0.22,
      metalness: 0.15,
      flatShading: true,
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), this.material);
    this.core.position.y = 1.2;
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1, 1),
      new THREE.MeshBasicMaterial({ color: COLORS.ivory, wireframe: true, transparent: true, opacity: 0.28 }),
    );
    this.core.add(cage);
    this.light.position.set(0, 2.1, 0);
    this.group.add(makeTable(3.4), this.core, this.ring.group, this.blast.mesh, this.light);
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hostNow } = frame;
    const live = snap.match.live?.kind === 'switch' ? snap.match.live : null;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);
    playEmotes(this.ring, frame);
    const elapsed = live === null ? 0 : hostNow - live.startedAt;
    const holders = live === null ? 0 : Object.values(live.grips).filter((grip) => grip.holding).length;
    const target = snap.match.phase === 'RESULTS' ? 1 : switchHeat(elapsed);
    this.heat = damp(this.heat, target, 5, dt);
    this.tint.copy(CALM).lerp(HOT, this.heat);
    this.material.emissive.copy(this.tint);
    this.light.color.copy(this.tint);

    if (live !== null && snap.match.phase !== 'RESULTS') {
      for (const id of this.ring.ids()) {
        this.ring.setAccent(id, live.grips[id]?.holding === true ? COLORS.crimson : null);
      }
    }

    if (this.consumeResults(frame)) {
      this.exploded = true;
      this.blast.emit(this.core.position, 150, 5.2);
      this.ctx.shake(0.8);
    } else if (snap.match.phase !== 'RESULTS') {
      this.exploded = false;
    }

    const beat = reduced ? 1 : 1 + Math.sin(time * (3 + this.heat * 14)) * (0.03 + holders * 0.02);
    this.core.visible = !this.exploded;
    this.core.scale.setScalar((0.85 + this.heat * 0.35) * beat);
    this.core.rotation.y += dt * (reduced ? 0 : (0.5 + this.heat) * drumSpin(frame));
    this.material.emissiveIntensity = 0.5 + this.heat * 1.4;
    this.light.intensity = this.exploded ? damp(this.light.intensity, 0, 4, dt) : 10 + this.heat * 20;
    if (holders > 0 && this.heat > 0.4 && !reduced && snap.match.phase === 'TIMER') {
      this.ctx.shake((this.heat - 0.4) * 0.05);
    }
    this.blast.update(dt);
  }
}
