import * as THREE from 'three/webgpu';

import { guessTarget } from '@/games/resolvers/guessTwoThirds';

import { damp, disposeObject, glowMaterial, metalMaterial } from '../kit';
import { COLORS, playerHsl } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin } from './common';

const HALF_WIDTH = 4;

function lineX(value: number): number {
  return (value / 100) * HALF_WIDTH * 2 - HALF_WIDTH;
}

interface Pin {
  group: THREE.Group;
  head: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  x: number;
  delay: number;
  winner: boolean;
}

function makePin(color: THREE.Color): { group: THREE.Group; head: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1,
    metalness: 0.4,
    roughness: 0.3,
  });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 8), material);
  stem.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), material);
  head.position.y = 0.7;
  group.add(stem, head);
  return { group, head, material };
}

/** A number line from 0 to 100. A laser sweeps to two thirds of the average. */
export class GuessScene extends BaseScene {
  readonly camera = { position: [0, 3.6, 8.6], target: [0, 0.2, 0] } as const;
  private readonly pins = new Map<string, Pin>();
  private readonly preview = makePin(new THREE.Color(COLORS.ivory));
  private readonly laser: THREE.Mesh;
  private readonly average: THREE.Mesh;
  private readonly laserMaterial: THREE.MeshStandardMaterial;
  private previewX = 0;
  private sweepStart = 0;
  private sweepFrom = -HALF_WIDTH - 0.6;
  private sweepTo = -HALF_WIDTH - 0.6;
  private laserX = -HALF_WIDTH - 0.6;
  private laserAlpha = 0;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2 + 0.6, 0.08, 0.5), metalMaterial(COLORS.graphite, 0.35));
    rail.position.y = -0.04;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, 0.02, 0.04), glowMaterial(COLORS.gold, 1.2));
    glow.position.y = 0.01;
    this.group.add(rail, glow);

    const ticks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.03, 0.03, 0.3),
      glowMaterial(COLORS.steel, 0.8),
      11,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i <= 10; i += 1) {
      dummy.position.set(lineX(i * 10), 0.02, 0.28);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(ticks);

    this.laserMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.crimson,
      emissive: COLORS.crimson,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.laser = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.8, 0.9), this.laserMaterial);
    this.laser.position.y = 1.2;
    this.average = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 1.6, 0.025),
      new THREE.MeshBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.6 }),
    );
    this.average.position.y = 0.8;
    this.average.visible = false;
    this.preview.group.visible = false;
    this.group.add(this.laser, this.average, this.preview.group);
  }

  private clearPins(): void {
    for (const pin of this.pins.values()) {
      this.group.remove(pin.group);
      disposeObject(pin.group);
    }
    this.pins.clear();
  }

  private reveal(frame: StageFrame, time: number): void {
    const results = frame.snap.results;
    if (results === null) {
      return;
    }
    this.clearPins();
    const guesses: number[] = [];
    let order = 0;
    for (const [id, move] of Object.entries(results.moves)) {
      if (typeof move !== 'number') {
        continue;
      }
      guesses.push(move);
      const player = frame.snap.players.find((p) => p.id === id);
      const [h, s, l] = playerHsl(player?.hue ?? order);
      const parts = makePin(new THREE.Color().setHSL(h, s, l));
      const pin: Pin = {
        ...parts,
        x: lineX(move),
        delay: order * 0.12,
        winner: (results.outcome.deltas[id] ?? 0) > 0,
      };
      pin.group.position.set(pin.x, 5, (order % 3) * 0.16 - 0.16);
      this.group.add(pin.group);
      this.pins.set(id, pin);
      order += 1;
    }
    const { average, target } = guessTarget(guesses);
    this.average.position.x = lineX(average);
    this.average.visible = guesses.length > 0;
    this.sweepStart = time;
    this.sweepFrom = -HALF_WIDTH - 0.6;
    this.sweepTo = lineX(target);
    this.laserAlpha = guesses.length > 0 ? 1 : 0;
    this.ctx.shake(0.1);
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap, hints } = frame;
    const results = this.showingResults(frame);

    if (this.consumeResults(frame)) {
      this.reveal(frame, time);
    } else if (!results && this.pins.size > 0) {
      this.clearPins();
      this.average.visible = false;
      this.laserAlpha = 0;
      this.laserX = -HALF_WIDTH - 0.6;
    }

    const selection = snap.myMove ?? hints.selection;
    const showPreview = !results && typeof selection === 'number';
    this.preview.group.visible = showPreview;
    if (showPreview) {
      this.previewX = damp(this.previewX, lineX(selection), 14, dt);
      this.preview.group.position.set(this.previewX, 0, 0.6);
      this.preview.head.rotation.y += dt * 2 * drumSpin(frame);
    }

    const sinceSweep = time - this.sweepStart;
    if (results) {
      const progress = reduced ? 1 : THREE.MathUtils.clamp((sinceSweep - 1) / 1.6, 0, 1);
      const eased = 1 - (1 - progress) ** 3;
      this.laserX = THREE.MathUtils.lerp(this.sweepFrom, this.sweepTo, eased);
      for (const pin of this.pins.values()) {
        const fall = reduced ? 1 : THREE.MathUtils.clamp((sinceSweep - pin.delay) / 0.7, 0, 1);
        pin.group.position.y = damp(pin.group.position.y, fall >= 1 ? (pin.winner && progress >= 1 ? 0.35 : 0) : 5 - fall * 5, 10, dt);
        pin.material.emissiveIntensity = pin.winner && progress >= 1 ? 2.6 : 0.9;
        if (pin.winner && progress >= 1) {
          pin.material.emissive.set(COLORS.gold);
        }
        pin.head.rotation.y += dt * (pin.winner ? 3 : 0.5);
      }
    }
    this.laser.position.x = this.laserX;
    this.laserMaterial.opacity = damp(this.laserMaterial.opacity, results ? 0.55 * this.laserAlpha : 0, 6, dt);
  }

  override dispose(): void {
    this.clearPins();
    super.dispose();
  }
}
