import * as THREE from 'three/webgpu';

import { damp, glowMaterial, makeTable, metalMaterial, TokenRing, Burst } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, seatedPlayers } from './common';

const SALAD_PRICE = 4;
const STEAK_PRICE = 28;

interface Dish {
  group: THREE.Group;
  glow: THREE.MeshStandardMaterial;
  lift: number;
}

function plate(): { group: THREE.Group; glow: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const glow = glowMaterial(COLORS.ivory, 0.2);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.7, 0.07, 40), metalMaterial(COLORS.ivory, 0.2));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.03, 8, 48), glow);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  group.add(dish, rim);
  return { group, glow };
}

function makeSalad(): Dish {
  const { group, glow } = plate();
  const leaf = glowMaterial(COLORS.emerald, 0.5);
  for (let i = 0; i < 7; i += 1) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2 + (i % 3) * 0.04, 0), leaf);
    const angle = (i / 7) * Math.PI * 2;
    mesh.position.set(Math.cos(angle) * 0.28, 0.18 + (i % 2) * 0.1, Math.sin(angle) * 0.28);
    group.add(mesh);
  }
  return { group, glow, lift: 0 };
}

function makeSteak(): Dish {
  const { group, glow } = plate();
  const meat = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 24, 16),
    new THREE.MeshStandardMaterial({ color: COLORS.ember, emissive: COLORS.crimson, emissiveIntensity: 0.4, roughness: 0.5 }),
  );
  meat.scale.set(1, 0.38, 0.72);
  meat.position.y = 0.2;
  const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), metalMaterial(COLORS.ivory, 0.4));
  bone.rotation.z = Math.PI / 2;
  bone.position.set(0.52, 0.22, 0);
  group.add(meat, bone);
  return { group, glow, lift: 0 };
}

/** Salad against steak, with a growing bill tower in the middle. */
export class DinersScene extends BaseScene {
  readonly camera = { position: [0, 4.2, 7], target: [0, 0.4, 0.3] } as const;
  private readonly ring = new TokenRing(2.9);
  private readonly salad = makeSalad();
  private readonly steak = makeSteak();
  private readonly tower: THREE.Mesh;
  private readonly burst = new Burst(90, COLORS.crimson, 0.08);
  private towerHeight = 0.05;
  private towerTarget = 0.05;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.salad.group.position.set(-1.5, 0.05, 0.8);
    this.steak.group.position.set(1.5, 0.05, 0.8);
    this.tower = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.5), glowMaterial(COLORS.gold, 0.7));
    this.tower.position.set(0, 0, -0.6);
    this.tower.scale.y = 0.05;
    this.group.add(
      makeTable(3.5),
      this.salad.group,
      this.steak.group,
      this.tower,
      this.ring.group,
      this.burst.mesh,
    );
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hints } = frame;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);
    const results = this.showingResults(frame);

    const choice = results ? null : snap.myMove ?? hints.selection;
    this.salad.lift = damp(this.salad.lift, choice === 'SALAD' ? 1 : 0, 12, dt);
    this.steak.lift = damp(this.steak.lift, choice === 'STEAK' ? 1 : 0, 12, dt);
    this.salad.group.position.y = 0.05 + this.salad.lift * 0.3;
    this.steak.group.position.y = 0.05 + this.steak.lift * 0.3;
    this.salad.glow.emissiveIntensity = 0.2 + this.salad.lift * 2;
    this.steak.glow.emissiveIntensity = 0.2 + this.steak.lift * 2;
    this.salad.group.rotation.y += dt * (reduced ? 0 : 0.3);
    this.steak.group.rotation.y += dt * (reduced ? 0 : 0.3);

    if (this.consumeResults(frame) && snap.results !== null) {
      let bill = 0;
      let steaks = 0;
      let diners = 0;
      for (const [id, move] of Object.entries(snap.results.moves)) {
        if (move === 'SALAD') {
          bill += SALAD_PRICE;
          diners += 1;
          this.ring.setAccent(id, COLORS.emerald);
        } else if (move === 'STEAK') {
          bill += STEAK_PRICE;
          steaks += 1;
          diners += 1;
          this.ring.setAccent(id, COLORS.crimson);
        }
      }
      this.towerTarget = Math.min(Math.max(bill / 40, 0.05), 4);
      if (steaks * 2 >= Math.max(diners, 1)) {
        this.burst.emit(new THREE.Vector3(0, this.towerTarget, -0.6), 40, 3);
        this.ctx.shake(0.15);
      }
    } else if (!results) {
      this.towerTarget = 0.05;
      for (const id of this.ring.ids()) {
        this.ring.setAccent(id, null);
      }
    }

    this.towerHeight = damp(this.towerHeight, this.towerTarget, 4, dt);
    this.tower.scale.y = this.towerHeight;
    this.tower.position.y = this.towerHeight / 2;
    this.burst.update(dt);
  }

  override dispose(): void {
    this.ring.dispose();
    super.dispose();
  }
}
