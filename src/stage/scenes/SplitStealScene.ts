import * as THREE from 'three/webgpu';

import { Burst, damp, glowMaterial, makeTable, metalMaterial } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene } from './common';

class Briefcase {
  readonly group = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly trim: THREE.MeshStandardMaterial;
  private readonly latch: THREE.Mesh;
  readonly light: THREE.PointLight;
  private open = 0;
  private openTarget = 0;
  private tremble = 0;

  constructor(x: number, facing: number) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1), metalMaterial(COLORS.graphite, 0.35));
    body.position.y = 0.25;
    this.trim = new THREE.MeshStandardMaterial({
      color: COLORS.steel,
      emissive: COLORS.steel,
      emissiveIntensity: 0.4,
      metalness: 0.7,
      roughness: 0.3,
    });
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.06, 1.04), this.trim);
    band.position.y = 0.5;
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1), metalMaterial(COLORS.graphite, 0.3));
    lidMesh.position.set(0, 0.11, 0.5);
    this.lid.position.set(0, 0.53, -0.5);
    this.lid.add(lidMesh);
    this.latch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.06), glowMaterial(COLORS.crimson, 2));
    this.latch.position.set(0, 0.12, 1.02);
    this.latch.visible = false;
    this.lid.add(this.latch);
    this.light = new THREE.PointLight(COLORS.gold, 0, 6, 1.5);
    this.light.position.set(0, 0.8, 0);
    this.group.add(body, band, this.lid, this.light);
    this.group.position.x = x;
    this.group.rotation.y = facing;
  }

  setSelection(choice: string | number | null): void {
    const color = choice === 'SPLIT' ? COLORS.gold : choice === 'STEAL' ? COLORS.crimson : COLORS.steel;
    this.trim.color.set(color);
    this.trim.emissive.set(color);
    this.trim.emissiveIntensity = choice === null ? 0.4 : 1.6;
  }

  reveal(move: string | null): void {
    if (move === 'SPLIT') {
      this.openTarget = 1;
      this.light.color.set(COLORS.gold);
      this.light.intensity = 24;
      this.latch.visible = false;
    } else if (move === 'STEAL') {
      this.openTarget = 0;
      this.latch.visible = true;
      this.light.color.set(COLORS.crimson);
      this.light.intensity = 12;
      this.tremble = 1;
    }
  }

  reset(): void {
    this.openTarget = 0;
    this.latch.visible = false;
    this.light.intensity = 0;
  }

  get mouth(): THREE.Vector3 {
    return this.group.localToWorld(new THREE.Vector3(0, 0.7, 0));
  }

  update(dt: number, reduced: boolean): void {
    this.open = damp(this.open, this.openTarget, 7, dt);
    this.lid.rotation.x = -this.open * 1.9;
    this.tremble = damp(this.tremble, 0, 3, dt);
    this.group.position.y = reduced ? 0 : (Math.random() - 0.5) * this.tremble * 0.05;
  }
}

/** Two briefcases: split opens the lid on gold, steal slams it shut. */
export class SplitStealScene extends BaseScene {
  readonly camera = { position: [0, 3.2, 6.6], target: [0, 0.4, 0] } as const;
  private readonly mine = new Briefcase(-1.7, 0.4);
  private readonly theirs = new Briefcase(1.7, -0.4);
  private readonly gold = new Burst(140, COLORS.gold, 0.08);
  private readonly sparks = new Burst(60, COLORS.crimson, 0.07);

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.group.add(
      makeTable(3.4),
      this.mine.group,
      this.theirs.group,
      this.gold.mesh,
      this.sparks.mesh,
    );
  }

  update(frame: StageFrame): void {
    const { dt, reduced, snap, hints } = frame;
    const results = this.showingResults(frame);

    if (!results) {
      this.mine.setSelection(snap.myMove ?? hints.selection);
      this.theirs.setSelection(null);
    }

    if (this.consumeResults(frame) && snap.results !== null) {
      const pair =
        snap.match.pairs.find(([a, b]) => a === snap.selfId || b === snap.selfId) ?? snap.match.pairs[0];
      if (pair !== undefined) {
        const [a, b] = pair;
        const meId = a === snap.selfId || b === snap.selfId ? snap.selfId : a;
        const partnerId = meId === a ? b : a;
        const read = (id: string | null): string | null => {
          const move = id === null ? null : (snap.results?.moves[id] ?? null);
          return typeof move === 'string' ? move : null;
        };
        const mine = read(meId);
        const theirs = read(partnerId);
        this.mine.reveal(mine);
        this.theirs.reveal(theirs);
        for (const [move, briefcase] of [
          [mine, this.mine],
          [theirs, this.theirs],
        ] as const) {
          if (move === 'SPLIT') {
            this.gold.emit(briefcase.mouth, 50, 3.4);
          } else if (move === 'STEAL') {
            this.sparks.emit(briefcase.mouth, 30, 3);
            this.ctx.shake(0.2);
          }
        }
      }
    } else if (!results) {
      this.mine.reset();
      this.theirs.reset();
    }

    this.mine.update(dt, reduced);
    this.theirs.update(dt, reduced);
    this.gold.update(dt);
    this.sparks.update(dt);
  }
}
