import * as THREE from 'three/webgpu';

import { damp, glowMaterial, makeTable, metalMaterial, TokenRing } from '../kit';
import { COLORS } from '../palette';
import type { StageFrame } from '../types';
import { BaseScene, drumSpin, playEmotes, seatedPlayers } from './common';

interface Orbiter {
  mesh: THREE.Mesh;
  radius: number;
  speed: number;
  tilt: number;
  phase: number;
}

/** Home and lobby: a glowing table, a token per player, and orbiting solids. */
export class HomeScene extends BaseScene {
  readonly camera = { position: [0, 5.1, 11.4], target: [0, 1.7, 0] } as const;
  private readonly ring = new TokenRing(2.4);
  private readonly core: THREE.Mesh;
  private readonly orbiters: Orbiter[] = [];
  private readonly light = new THREE.PointLight(COLORS.gold, 18, 14, 1.6);

  constructor(ctx: ConstructorParameters<typeof BaseScene>[0]) {
    super(ctx);
    const table = makeTable(3.4);
    this.core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 1),
      new THREE.MeshStandardMaterial({
        color: COLORS.graphite,
        metalness: 0.9,
        roughness: 0.18,
        emissive: COLORS.gold,
        emissiveIntensity: 0.18,
        flatShading: true,
      }),
    );
    this.core.position.y = 1.15;
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.9, 1),
      new THREE.MeshBasicMaterial({ color: COLORS.gold, wireframe: true, transparent: true, opacity: 0.35 }),
    );
    this.core.add(shell);

    const geometries: THREE.BufferGeometry[] = [
      new THREE.TetrahedronGeometry(0.34),
      new THREE.OctahedronGeometry(0.32),
      new THREE.DodecahedronGeometry(0.32),
      new THREE.IcosahedronGeometry(0.3),
      new THREE.TorusKnotGeometry(0.22, 0.07, 64, 8),
      new THREE.BoxGeometry(0.4, 0.4, 0.4),
    ];
    const tints = [COLORS.crimson, COLORS.cobalt, COLORS.gold, COLORS.cyan, COLORS.crimson, COLORS.cobalt];
    geometries.forEach((geometry, index) => {
      const mesh = new THREE.Mesh(
        geometry,
        index % 2 === 0
          ? metalMaterial(tints[index] ?? COLORS.gold, 0.2)
          : glowMaterial(tints[index] ?? COLORS.gold, 0.8),
      );
      this.orbiters.push({
        mesh,
        radius: 4.2 + (index % 3) * 0.55,
        speed: 0.12 + index * 0.025,
        tilt: (index - 2.5) * 0.12,
        phase: (index / geometries.length) * Math.PI * 2,
      });
      this.group.add(mesh);
    });

    this.light.position.set(0, 3.2, 1);
    this.group.add(table, this.core, this.ring.group, this.light);
  }

  update(frame: StageFrame): void {
    const { dt, time, reduced } = frame;
    const t = reduced ? 0 : time;
    this.ring.sync(seatedPlayers(frame), dt, time, reduced);
    playEmotes(this.ring, frame);
    const spin = drumSpin(frame);
    this.core.rotation.y = t * 0.35 * spin;
    this.core.rotation.x = t * 0.18 * spin;
    this.core.position.y = 1.15 + (reduced ? 0 : Math.sin(time * 0.9) * 0.08);
    for (const orbiter of this.orbiters) {
      const angle = t * orbiter.speed + orbiter.phase;
      orbiter.mesh.position.set(
        Math.cos(angle) * orbiter.radius,
        1.4 + Math.sin(angle * 1.7 + orbiter.phase) * 0.7 + orbiter.tilt,
        Math.sin(angle) * orbiter.radius * 0.7 - 1,
      );
      orbiter.mesh.rotation.x = t * 0.5 + orbiter.phase;
      orbiter.mesh.rotation.y = t * 0.4;
    }
    const waiting = frame.snap.players.length < 2 ? 0.6 : 1;
    this.light.intensity = damp(this.light.intensity, 18 * waiting, 3, dt);
  }

  override dispose(): void {
    this.ring.dispose();
    super.dispose();
  }
}
