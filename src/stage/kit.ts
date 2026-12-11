/** Small procedural building blocks shared by every scene. */

import * as THREE from 'three/webgpu';

import type { EmoteId } from '@/types/game';

import { COLORS, playerHsl } from './palette';

const EMOTE_GLYPH: Record<EmoteId, string> = {
  skull: '💀',
  clown: '🤡',
  fire: '🔥',
  eyes: '👀',
};

const glyphTextures = new Map<EmoteId, THREE.Texture>();

function glyphTexture(emote: EmoteId): THREE.Texture {
  const cached = glyphTextures.get(emote);
  if (cached !== undefined) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context !== null) {
    context.font = '96px serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(EMOTE_GLYPH[emote], 64, 72);
  }
  const texture = new THREE.CanvasTexture(canvas);
  glyphTextures.set(emote, texture);
  return texture;
}

/** Frame-rate independent exponential smoothing. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
      object.geometry.dispose();
      const material = object.material as THREE.Material | THREE.Material[];
      for (const m of Array.isArray(material) ? material : [material]) {
        m.dispose();
      }
    }
  });
}

export function glowMaterial(color: number, intensity = 1.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    metalness: 0.2,
    roughness: 0.35,
  });
}

export function metalMaterial(color: number, roughness = 0.25): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness });
}

/** The shared game table: dark metal disc with a thin emissive rim. */
export function makeTable(radius = 3.4): THREE.Group {
  const group = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.15, 0.2, 72),
    metalMaterial(COLORS.graphite, 0.4),
  );
  top.position.y = -0.1;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.03, 12, 96),
    glowMaterial(COLORS.gold, 1.2),
  );
  rim.rotation.x = Math.PI / 2;
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.55, 0.012, 8, 96),
    glowMaterial(COLORS.steel, 0.5),
  );
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.002;
  group.add(top, rim, inner);
  return group;
}

/** Slow drifting dust that gives the void some depth. */
export class Dust {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds: Float32Array;
  private readonly dummy = new THREE.Object3D();

  constructor(private readonly count = 140) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.025, 0),
      new THREE.MeshBasicMaterial({ color: COLORS.ivory, transparent: true, opacity: 0.55 }),
      count,
    );
    this.seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      this.seeds[i * 4] = (Math.random() - 0.5) * 26;
      this.seeds[i * 4 + 1] = Math.random() * 9 - 1.5;
      this.seeds[i * 4 + 2] = -Math.random() * 22 + 6;
      this.seeds[i * 4 + 3] = Math.random() * 6.28;
    }
  }

  update(time: number, reduced: boolean): void {
    const t = reduced ? 0 : time;
    for (let i = 0; i < this.count; i += 1) {
      const x = this.seeds[i * 4] ?? 0;
      const y = this.seeds[i * 4 + 1] ?? 0;
      const z = this.seeds[i * 4 + 2] ?? 0;
      const phase = this.seeds[i * 4 + 3] ?? 0;
      this.dummy.position.set(
        x + Math.sin(t * 0.1 + phase) * 0.4,
        y + Math.sin(t * 0.15 + phase * 2) * 0.3,
        z,
      );
      this.dummy.rotation.set(t * 0.2 + phase, t * 0.3, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Instanced shards that fly out, fall, and fade. Cheap on phones. */
export class Burst {
  readonly mesh: THREE.InstancedMesh;
  private readonly position: Float32Array;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly dummy = new THREE.Object3D();
  private cursor = 0;

  constructor(
    private readonly count: number,
    color: number,
    size = 0.07,
  ) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.TetrahedronGeometry(size, 0),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      count,
    );
    this.mesh.frustumCulled = false;
    this.position = new Float32Array(count * 3);
    this.velocity = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i += 1) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
  }

  emit(origin: THREE.Vector3, amount: number, speed = 3): void {
    for (let n = 0; n < amount; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.position[i * 3] = origin.x;
      this.position[i * 3 + 1] = origin.y;
      this.position[i * 3 + 2] = origin.z;
      const theta = Math.random() * Math.PI * 2;
      const lift = Math.random() * 0.9 + 0.2;
      const force = speed * (0.4 + Math.random() * 0.8);
      this.velocity[i * 3] = Math.cos(theta) * force;
      this.velocity[i * 3 + 1] = lift * force;
      this.velocity[i * 3 + 2] = Math.sin(theta) * force;
      this.life[i] = 1;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.count; i += 1) {
      const life = this.life[i] ?? 0;
      if (life <= 0) {
        continue;
      }
      const next = life - dt * 0.9;
      this.life[i] = next;
      this.velocity[i * 3 + 1] = (this.velocity[i * 3 + 1] ?? 0) - 6 * dt;
      for (let axis = 0; axis < 3; axis += 1) {
        this.position[i * 3 + axis] =
          (this.position[i * 3 + axis] ?? 0) + (this.velocity[i * 3 + axis] ?? 0) * dt;
      }
      this.dummy.position.set(
        this.position[i * 3] ?? 0,
        this.position[i * 3 + 1] ?? 0,
        this.position[i * 3 + 2] ?? 0,
      );
      this.dummy.scale.setScalar(Math.max(next, 0));
      this.dummy.rotation.set(next * 9, next * 7, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface TokenPlayer {
  id: string;
  hue: number;
  isSelf: boolean;
}

interface Token {
  group: THREE.Group;
  ring: THREE.Mesh;
  orb: THREE.Mesh;
  ringMaterial: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  appear: number;
  shatter: number;
  shattered: boolean;
  isSelf: boolean;
}

/** Glowing player tokens seated around the table. */
interface FlyingGlyph {
  sprite: THREE.Sprite;
  life: number;
  velocity: THREE.Vector3;
}

export class TokenRing {
  readonly group = new THREE.Group();
  private readonly tokens = new Map<string, Token>();
  private readonly flying: FlyingGlyph[] = [];

  constructor(
    private radius: number,
    private readonly y = 0.14,
  ) {}

  setRadius(radius: number): void {
    this.radius = radius;
  }

  sync(players: TokenPlayer[], dt: number, time: number, reduced: boolean): void {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, token] of this.tokens) {
      if (!ids.has(id)) {
        this.group.remove(token.group);
        disposeObject(token.group);
        this.tokens.delete(id);
      }
    }

    const selfIndex = Math.max(
      players.findIndex((p) => p.isSelf),
      0,
    );
    players.forEach((player, index) => {
      let token = this.tokens.get(player.id);
      if (token === undefined) {
        token = this.create(player);
        this.tokens.set(player.id, token);
        this.group.add(token.group);
      }
      const angle =
        Math.PI / 2 + ((index - selfIndex + players.length) % players.length) * ((Math.PI * 2) / players.length);
      const tx = Math.cos(angle) * this.radius;
      const tz = Math.sin(angle) * this.radius;
      token.group.position.x = damp(token.group.position.x, tx, 6, dt);
      token.group.position.z = damp(token.group.position.z, tz, 6, dt);
      token.appear = damp(token.appear, 1, 5, dt);
      token.shatter = damp(token.shatter, token.shattered ? 1 : 0, 7, dt);
      const bob = reduced ? 0 : Math.sin(time * 1.6 + index) * 0.03;
      token.group.position.y = this.y + bob - token.shatter * 0.3;
      token.group.scale.setScalar(
        Math.max(token.appear * (1 - token.shatter * 0.97), 0.001) * (token.isSelf ? 1.12 : 1),
      );
      token.ring.rotation.z += dt * (reduced ? 0 : 0.8);
      token.orb.position.y = 0.34 + (reduced ? 0 : Math.sin(time * 2 + index) * 0.04);
    });
    this.stepGlyphs(dt);
  }

  /** A short burst of glyphs out of one pawn. */
  emit(id: string, emote: EmoteId): void {
    const token = this.tokens.get(id);
    if (token === undefined) {
      return;
    }
    const map = glyphTexture(emote);
    for (let i = 0; i < 8; i += 1) {
      const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(token.group.position);
      sprite.position.y += 0.55;
      sprite.scale.setScalar(0.28);
      this.group.add(sprite);
      const angle = (i / 8) * Math.PI * 2;
      this.flying.push({
        sprite,
        life: 0.85,
        velocity: new THREE.Vector3(Math.cos(angle) * 1.5, 1.8, Math.sin(angle) * 1.5),
      });
    }
  }

  private stepGlyphs(dt: number): void {
    for (let i = this.flying.length - 1; i >= 0; i -= 1) {
      const glyph = this.flying[i];
      if (glyph === undefined) {
        continue;
      }
      glyph.life -= dt;
      glyph.sprite.position.addScaledVector(glyph.velocity, dt);
      glyph.velocity.y -= dt * 2.2;
      const material = glyph.sprite.material;
      material.opacity = Math.max(glyph.life, 0);
      if (glyph.life <= 0) {
        this.group.remove(glyph.sprite);
        material.dispose();
        this.flying.splice(i, 1);
      }
    }
  }

  private create(player: TokenPlayer): Token {
    const [h, s, l] = playerHsl(player.hue);
    const color = new THREE.Color().setHSL(h, s, l);
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.34, 0.14, 28),
      new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.3 }),
    );
    const ringMaterial = glowMaterial(color.getHex(), 1.1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 10, 40), ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), glowMaterial(color.getHex(), 0.9));
    orb.position.y = 0.34;
    group.add(body, ring, orb);
    group.scale.setScalar(0.001);
    return {
      group,
      ring,
      orb,
      ringMaterial,
      baseColor: color,
      appear: 0,
      shatter: 0,
      shattered: false,
      isSelf: player.isSelf,
    };
  }

  positionOf(id: string): THREE.Vector3 | undefined {
    const token = this.tokens.get(id);
    return token === undefined ? undefined : token.group.position.clone();
  }

  setAccent(id: string, color: number | null): void {
    const token = this.tokens.get(id);
    if (token === undefined) {
      return;
    }
    const target = color === null ? token.baseColor : new THREE.Color(color);
    token.ringMaterial.color.copy(target);
    token.ringMaterial.emissive.copy(target);
    token.ringMaterial.emissiveIntensity = color === null ? 1.1 : 2.2;
  }

  setShattered(id: string, shattered: boolean): void {
    const token = this.tokens.get(id);
    if (token !== undefined) {
      token.shattered = shattered;
    }
  }

  ids(): string[] {
    return [...this.tokens.keys()];
  }

  dispose(): void {
    disposeObject(this.group);
    this.tokens.clear();
  }
}
