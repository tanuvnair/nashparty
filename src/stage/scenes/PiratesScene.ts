import * as THREE from 'three/webgpu';

import { damp, makeTable, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, seatedPlayers } from './common';

const COINS = 100;
const COLUMN = 10;
const COIN_HEIGHT = 0.045;

/** One hundred instanced coins that flow into a pile for each pirate. */
export class PiratesScene extends BaseScene {
  readonly camera = { position: [0, 4.6, 7.4], target: [0, 0.2, 0.4] } as const;
  private readonly ring = new TokenRing(2.9);
  private readonly coins: THREE.InstancedMesh;
  private readonly positions = new Float32Array(COINS * 3);
  private readonly dummy = new THREE.Object3D();
  private readonly light = new THREE.PointLight(COLORS.gold, 24, 12, 1.5);
  private ready = false;

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    this.coins = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.035, 18),
      new THREE.MeshStandardMaterial({
        color: COLORS.gold,
        emissive: COLORS.amber,
        emissiveIntensity: 0.45,
        metalness: 0.55,
        roughness: 0.3,
      }),
      COINS,
    );
    this.coins.frustumCulled = false;
    this.light.position.set(0, 3, 1);
    this.group.add(makeTable(3.6), this.ring.group, this.coins, this.light);
  }

  /** The split that should be visualised right now, if any. */
  private allocation(frame: StageFrame): { ids: string[]; amounts: Record<string, number> } | null {
    const { match, results } = frame.snap;
    const alive = match.pirates?.alive ?? [];
    if (alive.length === 0) {
      return null;
    }
    if (results !== null) {
      const total = Object.values(results.outcome.deltas).reduce((sum, v) => sum + Math.max(v, 0), 0);
      if (total > 0) {
        return { ids: alive, amounts: results.outcome.deltas };
      }
    }
    const draft = match.phase === 'PROPOSE' ? frame.hints.draft : null;
    const split = draft ?? match.pirates?.proposal ?? null;
    return split === null ? null : { ids: alive, amounts: split };
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced, snap } = frame;
    const players = seatedPlayers(frame);
    this.ring.sync(players, dt, time, reduced);

    const eliminated = new Set(snap.match.pirates?.eliminated ?? []);
    for (const id of this.ring.ids()) {
      this.ring.setShattered(id, eliminated.has(id));
    }

    // Assign each coin to a pile: a player id, or the central hoard.
    const owners: (string | null)[] = new Array<string | null>(COINS).fill(null);
    const allocation = this.allocation(frame);
    if (allocation !== null) {
      let cursor = 0;
      for (const id of allocation.ids) {
        const amount = Math.max(Math.round(allocation.amounts[id] ?? 0), 0);
        for (let n = 0; n < amount && cursor < COINS; n += 1) {
          owners[cursor] = id;
          cursor += 1;
        }
      }
    }

    const taken = new Map<string | null, number>();
    for (let i = 0; i < COINS; i += 1) {
      const owner = owners[i] ?? null;
      const slot = taken.get(owner) ?? 0;
      taken.set(owner, slot + 1);
      const level = slot % COLUMN;
      const column = Math.floor(slot / COLUMN);
      const base = owner === null ? undefined : this.ring.positionOf(owner);
      const cx = base === undefined ? 0 : base.x * 0.55;
      const cz = base === undefined ? 0 : base.z * 0.55;
      const tx = cx + ((column % 3) - 1) * 0.3 + (owner === null ? Math.sin(i * 1.7) * 0.12 : 0);
      const tz = cz + Math.floor(column / 3) * 0.3 + (owner === null ? Math.cos(i * 2.3) * 0.12 : 0);
      const ty = 0.03 + level * COIN_HEIGHT;

      const ix = i * 3;
      if (!this.ready) {
        this.positions[ix] = tx;
        this.positions[ix + 1] = ty;
        this.positions[ix + 2] = tz;
      }
      const lambda = reduced ? 30 : 4 + (i % 7) * 0.7;
      const px = damp(this.positions[ix] ?? tx, tx, lambda, dt);
      const pz = damp(this.positions[ix + 2] ?? tz, tz, lambda, dt);
      const remaining = Math.hypot(tx - px, tz - pz);
      this.positions[ix] = px;
      const py = damp(this.positions[ix + 1] ?? ty, ty, lambda, dt);
      this.positions[ix + 1] = py;
      this.positions[ix + 2] = pz;
      this.dummy.position.set(px, py + Math.min(remaining * 0.6, 1.2), pz);
      this.dummy.rotation.set(Math.min(remaining, 1) * 2 + (i % 3) * 0.02, 0, 0);
      this.dummy.updateMatrix();
      this.coins.setMatrixAt(i, this.dummy.matrix);
    }
    this.ready = true;
    this.coins.instanceMatrix.needsUpdate = true;
    this.light.intensity = 18 + (reduced ? 0 : Math.sin(time * 2) * 3);
  }

  override dispose(): void {
    this.ring.dispose();
    super.dispose();
  }
}
