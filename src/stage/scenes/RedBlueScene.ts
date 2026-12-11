import * as THREE from 'three/webgpu';

import { Burst, damp, glowMaterial, makeTable, metalMaterial, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin, playEmotes, seatedPlayers } from './common';

interface ArcadeButton {
  group: THREE.Group;
  cap: THREE.Mesh;
  capMaterial: THREE.MeshStandardMaterial;
  press: number;
}

function makeButton(color: number, x: number): ArcadeButton {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.3, 40), metalMaterial(COLORS.graphite, 0.35));
  base.position.y = 0.15;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 12, 48), glowMaterial(color, 0.6));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.32;
  const capMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.55,
    metalness: 0.3,
    roughness: 0.12,
  });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.7, 0.38, 40), capMaterial);
  cap.position.y = 0.52;
  group.add(base, collar, cap);
  group.position.x = x;
  return { group, cap, capMaterial, press: 0 };
}

/** Two pedestal buttons. Blue holders are shielded or shattered on reveal. */
export class RedBlueScene extends BaseScene {
  readonly camera = { position: [0, 3.9, 7.6], target: [0, 0.5, 0.6] } as const;
  private readonly ring = new TokenRing(2.7);
  private readonly red = makeButton(COLORS.crimson, -1.5);
  private readonly blue = makeButton(COLORS.cobalt, 1.5);
  private readonly shield: THREE.Mesh;
  private readonly shards = new Burst(160, COLORS.cobalt);
  private readonly sparks = new Burst(80, COLORS.crimson);
  private readonly light = new THREE.PointLight(COLORS.ivory, 14, 12, 1.6);
  private shieldAmount = 0;
  private shieldTarget = 0;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: COLORS.cobalt,
        emissive: COLORS.cobalt,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.shield.scale.setScalar(0.001);
    this.light.position.set(0, 3, 2);
    this.group.add(
      makeTable(3.4),
      this.red.group,
      this.blue.group,
      this.ring.group,
      this.shield,
      this.shards.mesh,
      this.sparks.mesh,
      this.light,
    );
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hints } = frame;
    const players = seatedPlayers(frame);
    this.ring.sync(players, dt, time, reduced);
    playEmotes(this.ring, frame);

    const choice = this.showingResults(frame) ? null : snap.myMove ?? hints.selection;
    this.red.press = damp(this.red.press, choice === 'RED' ? 1 : 0, 14, dt);
    this.blue.press = damp(this.blue.press, choice === 'BLUE' ? 1 : 0, 14, dt);
    for (const button of [this.red, this.blue]) {
      button.cap.position.y = 0.52 - button.press * 0.16;
      button.capMaterial.emissiveIntensity = 0.45 + button.press * 0.7;
    }
    const tint = choice === 'RED' ? COLORS.crimson : choice === 'BLUE' ? COLORS.cobalt : COLORS.ivory;
    this.light.color.lerp(new THREE.Color(tint), 1 - Math.exp(-6 * dt));

    if (this.consumeResults(frame) && snap.results !== null) {
      this.reveal(frame);
    } else if (!this.showingResults(frame)) {
      this.shieldTarget = 0;
      for (const id of this.ring.ids()) {
        this.ring.setAccent(id, null);
        this.ring.setShattered(id, false);
      }
    }

    this.shieldAmount = damp(this.shieldAmount, this.shieldTarget, 5, dt);
    this.shield.scale.setScalar(Math.max(this.shieldAmount, 0.001));
    this.shield.rotation.y += reduced ? 0 : dt * 0.2 * drumSpin(frame);
    this.shards.update(dt);
    this.sparks.update(dt);
  }

  private reveal(frame: StageFrame): void {
    const results = frame.snap.results;
    if (results === null) {
      return;
    }
    const blueCount = Object.values(results.moves).filter((m) => m === 'BLUE').length;
    const total = Object.values(results.moves).filter((m) => m !== null).length;
    const held = total > 0 && blueCount * 2 >= total;
    for (const [id, move] of Object.entries(results.moves)) {
      if (move === 'RED') {
        this.ring.setAccent(id, COLORS.crimson);
      } else if (move === 'BLUE') {
        this.ring.setAccent(id, COLORS.cobalt);
        if (!held) {
          const at = this.ring.positionOf(id);
          if (at !== undefined) {
            this.shards.emit(at.setY(0.6), 24, 3.2);
          }
          this.ring.setShattered(id, true);
        }
      }
    }
    if (held) {
      this.shieldTarget = 1;
    } else {
      this.sparks.emit(new THREE.Vector3(0, 0.8, 0), 50, 4);
      this.ctx.shake(0.35);
    }
  }
}
