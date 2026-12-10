import * as THREE from 'three/webgpu';

import { VOLUNTEER_BOMB_MS } from '@/games/resolvers/volunteersDilemma';

import { Burst, damp, makeTable, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, seatedPlayers } from './common';

const CALM = new THREE.Color(COLORS.cyan);
const WARM = new THREE.Color(COLORS.amber);
const HOT = new THREE.Color(COLORS.crimson);

/** A plasma core that goes cyan, amber, red as the 15 second fuse burns. */
export class VolunteersScene extends BaseScene {
  readonly camera = { position: [0, 3.4, 7.4], target: [0, 1.1, 0] } as const;
  private readonly ring = new TokenRing(3);
  private readonly core: THREE.Mesh;
  private readonly coreMaterial: THREE.MeshStandardMaterial;
  private readonly cage: THREE.Mesh;
  private readonly wave: THREE.Mesh;
  private readonly waveMaterial: THREE.MeshBasicMaterial;
  private readonly blast = new Burst(220, COLORS.amber, 0.1);
  private readonly embers = new Burst(120, COLORS.crimson, 0.08);
  private readonly light = new THREE.PointLight(COLORS.cyan, 10, 14, 1.5);
  private readonly tint = new THREE.Color(COLORS.cyan);
  private waveAge = 1;
  private exploded = false;
  private heat = 0;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.coreMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.graphite,
      emissive: COLORS.cyan,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      metalness: 0.1,
      flatShading: true,
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 2), this.coreMaterial);
    this.core.position.y = 1.2;
    this.cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshBasicMaterial({ color: COLORS.ivory, wireframe: true, transparent: true, opacity: 0.25 }),
    );
    this.core.add(this.cage);
    this.waveMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.cyan,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 72), this.waveMaterial);
    this.wave.rotation.x = Math.PI / 2;
    this.wave.position.y = 0.3;
    this.light.position.set(0, 2, 0);
    this.group.add(
      makeTable(3.6),
      this.core,
      this.ring.group,
      this.wave,
      this.blast.mesh,
      this.embers.mesh,
      this.light,
    );
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hostNow } = frame;
    const { match } = snap;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);

    const results = this.showingResults(frame);
    let urgency = 0;
    if (match.phase === 'TIMER' && match.endsAt !== null) {
      urgency = THREE.MathUtils.clamp(1 - (match.endsAt - hostNow) / VOLUNTEER_BOMB_MS, 0, 1);
    } else if (results) {
      urgency = match.defusedBy === null ? 1 : 0;
    }
    this.heat = damp(this.heat, urgency, 8, dt);

    if (this.heat < 0.5) {
      this.tint.copy(CALM).lerp(WARM, this.heat * 2);
    } else {
      this.tint.copy(WARM).lerp(HOT, (this.heat - 0.5) * 2);
    }
        this.coreMaterial.emissive.copy(this.tint);
    this.light.color.copy(this.tint);

    if (this.consumeResults(frame)) {
      if (match.defusedBy === null) {
        this.exploded = true;
        this.blast.emit(this.core.position, 160, 5.5);
        this.embers.emit(this.core.position, 90, 7);
        this.ctx.shake(0.9);
      } else {
        this.waveAge = 0;
        this.waveMaterial.color.set(COLORS.cyan);
        this.ring.setAccent(match.defusedBy, COLORS.cyan);
        this.ctx.shake(0.12);
      }
    } else if (match.phase !== 'RESULTS') {
      this.exploded = false;
      for (const id of this.ring.ids()) {
        this.ring.setAccent(id, null);
      }
    }

    const beat = reduced ? 1 : 1 + Math.sin(time * (3 + this.heat * 16)) * (0.03 + this.heat * 0.07);
    this.core.visible = !this.exploded;
    this.core.scale.setScalar((results && !this.exploded ? 0.65 : 1) * beat);
    this.core.rotation.y += dt * (reduced ? 0 : 0.5 + this.heat * 3);
    this.core.rotation.x += dt * (reduced ? 0 : 0.3 + this.heat * 1.5);
    this.coreMaterial.emissiveIntensity = 0.6 + this.heat * 0.8;
    this.light.intensity = this.exploded ? damp(this.light.intensity, 0, 4, dt) : 10 + this.heat * 18;

    if (match.phase === 'TIMER' && this.heat > 0.6 && !reduced) {
      this.ctx.shake((this.heat - 0.6) * 0.06);
    }

    if (this.waveAge < 1) {
      this.waveAge = Math.min(this.waveAge + dt * 0.8, 1);
      this.wave.scale.setScalar(0.5 + this.waveAge * 5);
      this.waveMaterial.opacity = (1 - this.waveAge) * 0.8;
    }
    this.blast.update(dt);
    this.embers.update(dt);
  }
}
