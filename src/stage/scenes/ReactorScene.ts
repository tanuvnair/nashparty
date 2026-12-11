import * as THREE from 'three/webgpu';

import { REACTOR_VISUAL_MAX } from '@/games/resolvers/overclock';

import { Burst, damp, glowMaterial, makeTable, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin, playEmotes, seatedPlayers } from './common';

const COOL = new THREE.Color(COLORS.gold);
const WARM = new THREE.Color(COLORS.orange);
const HOT = new THREE.Color(COLORS.crimson);

/** A reactor that fills against the highest possible cap, never the real one. */
export class ReactorScene extends BaseScene {
  readonly camera = { position: [0, 3.4, 7.6], target: [0, 1, 0] } as const;
  private readonly ring = new TokenRing(2.8);
  private readonly core: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly gauge: THREE.Mesh;
  private readonly gaugeMaterial: THREE.MeshBasicMaterial;
  private readonly blast = new Burst(160, COLORS.crimson, 0.08);
  private readonly light = new THREE.PointLight(COLORS.gold, 12, 12, 1.6);
  private readonly tint = new THREE.Color(COLORS.gold);
  private fill = 0;
  private level = 0;
  private tripped = false;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.material = new THREE.MeshStandardMaterial({
      color: COLORS.graphite,
      emissive: COLORS.gold,
      emissiveIntensity: 0.6,
      roughness: 0.28,
      metalness: 0.4,
      flatShading: true,
    });
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), this.material);
    this.core.position.y = 1.15;
    this.gaugeMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.gold,
      transparent: true,
      opacity: 0.85,
    });
    this.gauge = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 10, 64), this.gaugeMaterial);
    this.gauge.rotation.x = Math.PI / 2;
    this.gauge.position.y = 0.35;
    const shell = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.02, 8, 64),
      glowMaterial(COLORS.steel, 0.4),
    );
    shell.rotation.x = Math.PI / 2;
    shell.position.y = 0.35;
    this.light.position.set(0, 2.2, 0.2);
    this.group.add(makeTable(3.4), this.core, this.gauge, shell, this.ring.group, this.blast.mesh, this.light);
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap } = frame;
    const live = snap.match.live?.kind === 'reactor' ? snap.match.live : null;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);
    playEmotes(this.ring, frame);
    const charge = live?.charge ?? 0;
    const ratio = live === null ? 0 : Math.min(1, charge / REACTOR_VISUAL_MAX);
    const danger = charge <= 65 ? 0 : Math.min(1, (charge - 65) / (REACTOR_VISUAL_MAX - 65));
    this.fill = damp(this.fill, danger, 4, dt);
    this.tint.copy(COOL).lerp(WARM, Math.min(1, this.fill * 1.6)).lerp(HOT, Math.max(0, this.fill - 0.35) / 0.65);
    this.material.emissive.copy(this.tint);
    this.gaugeMaterial.color.copy(this.tint);
    this.light.color.copy(this.tint);
    this.level = damp(this.level, ratio, 4, dt);
    this.gauge.scale.setScalar(0.55 + this.level * 0.7);

    const busted = live?.busted ?? null;
    if (this.consumeResults(frame) && busted !== null) {
      this.tripped = true;
      this.blast.emit(this.core.position, 120, 4.5);
      this.ctx.shake(0.7);
      this.ring.setAccent(busted, COLORS.crimson);
    } else if (snap.match.phase !== 'RESULTS') {
      this.tripped = false;
    }

    this.core.visible = !this.tripped;
    const spin = drumSpin(frame);
    this.core.rotation.y += dt * (reduced ? 0 : (0.6 + this.fill * 3) * spin);
    this.material.emissiveIntensity = 0.45 + this.fill * 1.8;
    this.light.intensity = this.tripped ? damp(this.light.intensity, 2, 3, dt) : 8 + this.level * 10 + this.fill * 16;
    const swell = 1 + this.fill * 0.55;
    const buzz = reduced || this.fill === 0 ? 0 : Math.sin(time * (18 + this.fill * 36)) * this.fill * 0.07;
    this.core.position.x = buzz;
    this.core.scale.setScalar(swell);
    this.blast.update(dt);
  }
}
