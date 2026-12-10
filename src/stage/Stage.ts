/**
 * The one persistent Three.js stage. It owns the renderer and canvas, reads the
 * room store inside its render loop, and cross-fades between scenes. React never
 * re-renders because of anything that happens in here.
 */

import { pass } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

import { getHostNow, getSnapshot } from '@/stores/roomStore';
import type { GameId } from '@/types/game';

import { hints } from './hints';
import { COLORS } from './palette';
import { BombScene } from './scenes/BombScene';
import { DinersScene } from './scenes/DinersScene';
import { GuessScene } from './scenes/GuessScene';
import { HomeScene } from './scenes/HomeScene';
import { PiratesScene } from './scenes/PiratesScene';
import { ReactorScene } from './scenes/ReactorScene';
import { RedBlueScene } from './scenes/RedBlueScene';
import { SplitStealScene } from './scenes/SplitStealScene';
import { SwitchScene } from './scenes/SwitchScene';
import { VolunteersScene } from './scenes/VolunteersScene';
import { Dust, damp } from './kit';
import type { StageContext, StageFrame, StageScene } from './types';

export type SceneId = 'home' | GameId;

const FACTORIES: Record<SceneId, (ctx: StageContext) => StageScene> = {
  home: (ctx) => new HomeScene(ctx),
  'pass-the-bomb': (ctx) => new BombScene(ctx),
  'dead-switch': (ctx) => new SwitchScene(ctx),
  overclock: (ctx) => new ReactorScene(ctx),
  'red-blue': (ctx) => new RedBlueScene(ctx),
  'guess-two-thirds': (ctx) => new GuessScene(ctx),
  'pirates-gold': (ctx) => new PiratesScene(ctx),
  'split-or-steal': (ctx) => new SplitStealScene(ctx),
  'diners-dilemma': (ctx) => new DinersScene(ctx),
  'volunteers-dilemma': (ctx) => new VolunteersScene(ctx),
};

interface Slot {
  scene: StageScene;
  mix: number;
}

interface PostPipeline {
  render: () => void;
  dispose: () => void;
}

type NetworkInformationNavigator = Navigator & { connection?: { saveData?: boolean } };

function sceneIdFor(game: GameId | null, phase: string): SceneId {
  return phase === 'LOBBY' || game === null ? 'home' : game;
}

export class Stage {
  readonly backend: string;
  private readonly renderer: THREE.WebGPURenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);
  private readonly dust = new Dust();
  private readonly slots = new Map<SceneId, Slot>();
  private readonly lookAt = new THREE.Vector3(0, 0.6, 0);
  private readonly desired = new THREE.Vector3(0, 3.6, 8.6);
  private readonly desiredLook = new THREE.Vector3(0, 0.6, 0);
  private readonly reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly context: StageContext;
  private pipeline: PostPipeline | null = null;
  private pixelRatio = 1;
  private pointer = { x: 0, y: 0 };
  private tilt = { x: 0, y: 0 };
  private parallax = { x: 0, y: 0 };
  private shakeAmount = 0;
  private last = 0;
  private elapsed = 0;
  private slowFrames = 0;
  private sampled = 0;
  private running = false;
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    renderer: THREE.WebGPURenderer,
  ) {
    this.renderer = renderer;
    this.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true ? 'webgpu' : 'webgl2';
    canvas.dataset['backend'] = this.backend;
    this.context = {
      shake: (amount) => {
        if (!this.reducedQuery.matches) {
          this.shakeAmount = Math.max(this.shakeAmount, amount);
        }
      },
      reduced: this.reducedQuery.matches,
    };

    this.scene.background = new THREE.Color(COLORS.obsidian);
    this.scene.fog = new THREE.FogExp2(COLORS.obsidian, 0.032);
    this.scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a0d0d, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 7, 5);
    const cobalt = new THREE.PointLight(COLORS.cobalt, 40, 22, 1.6);
    cobalt.position.set(-7, 3, -2);
    const crimson = new THREE.PointLight(COLORS.crimson, 40, 22, 1.6);
    crimson.position.set(7, 3, -2);
    this.scene.add(key, cobalt, crimson, this.dust.mesh);

    this.camera.position.copy(this.desired);
  }

  static async create(canvas: HTMLCanvasElement): Promise<Stage> {
    const renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    await renderer.init();
    const stage = new Stage(canvas, renderer);
    stage.configure();
    return stage;
  }

  private configure(): void {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.pixelRatio = Math.min(window.devicePixelRatio, coarse ? 1.5 : 2);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.resize();

    const fine = window.matchMedia('(pointer: fine)').matches;
    const saveData = (navigator as NetworkInformationNavigator).connection?.saveData === true;
    if (fine && !saveData) {
      this.enableBloom();
    }

    window.addEventListener('resize', this.resize);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    window.addEventListener('deviceorientation', this.onTilt, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private enableBloom(): void {
    try {
      const pipeline = new THREE.RenderPipeline(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      const color = scenePass.getTextureNode('output');
      pipeline.outputNode = color.add(bloom(color, 0.55, 0.45, 0.85));
      this.pipeline = pipeline;
    } catch {
      this.pipeline = null;
    }
  }

  private readonly resize = (): void => {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    if (this.camera.aspect < 1) {
      // Portrait: nudge the scene into the upper part of the screen, above the HUD.
      this.camera.setViewOffset(width, height, 0, height * 0.16, width, height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  };

  private readonly onPointer = (event: PointerEvent): void => {
    this.pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  private readonly onTilt = (event: DeviceOrientationEvent): void => {
    if (event.gamma === null || event.beta === null) {
      return;
    }
    this.tilt.x = THREE.MathUtils.clamp(event.gamma / 30, -1, 1);
    this.tilt.y = THREE.MathUtils.clamp((event.beta - 45) / 30, -1, 1);
  };

  private readonly onVisibility = (): void => {
    this.last = 0;
    if (document.hidden) {
      this.renderer.setAnimationLoop(null);
    } else if (this.running) {
      this.renderer.setAnimationLoop(this.frame);
    }
  };

  start(): void {
    this.running = true;
    if (!document.hidden) {
      this.renderer.setAnimationLoop(this.frame);
    }
  }

  private slotFor(id: SceneId): Slot {
    let slot = this.slots.get(id);
    if (slot === undefined) {
      const scene = FACTORIES[id](this.context);
      scene.group.visible = false;
      scene.group.scale.setScalar(0.001);
      this.scene.add(scene.group);
      slot = { scene, mix: 0 };
      this.slots.set(id, slot);
    }
    return slot;
  }

  private readonly frame = (timestamp: number): void => {
    if (this.disposed) {
      return;
    }
    const dt = this.last === 0 ? 0.016 : Math.min((timestamp - this.last) / 1000, 0.05);
    this.last = timestamp;
    this.elapsed += dt;
    this.context.reduced = this.reducedQuery.matches;
    this.watchPerformance(dt);

    const snap = getSnapshot();
    const activeId = sceneIdFor(snap.match.game, snap.match.phase);
    this.slotFor(activeId);

    const frame: StageFrame = {
      snap,
      hostNow: getHostNow(),
      dt,
      time: this.elapsed,
      hints,
      reduced: this.context.reduced,
    };

    const fadeSpeed = this.context.reduced ? 12 : 2.4;
    for (const [id, slot] of this.slots) {
      const target = id === activeId ? 1 : 0;
      slot.mix = THREE.MathUtils.clamp(slot.mix + Math.sign(target - slot.mix) * dt * fadeSpeed, 0, 1);
      const settled = slot.mix === 0 && target === 0;
      slot.scene.group.visible = !settled;
      if (settled) {
        continue;
      }
      const eased = slot.mix * slot.mix * (3 - 2 * slot.mix);
      slot.scene.group.scale.setScalar(Math.max(eased, 0.001));
      slot.scene.update(frame);
    }

    this.dust.update(this.elapsed, this.context.reduced);
    this.updateCamera(activeId, dt);

    if (this.pipeline === null) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.pipeline.render();
    }
  };

  private updateCamera(activeId: SceneId, dt: number): void {
    const preset = this.slots.get(activeId)?.scene.camera;
    if (preset !== undefined) {
      const pull = this.camera.aspect < 1 ? 1 + (1 - this.camera.aspect) * 0.85 : 1;
      this.desired.set(preset.position[0] * pull, preset.position[1] * pull, preset.position[2] * pull);
      this.desiredLook.set(...preset.target);
    }
    const reduced = this.context.reduced;
    const aimX = reduced ? 0 : this.pointer.x * 0.5 + this.tilt.x * 0.6;
    const aimY = reduced ? 0 : this.pointer.y * 0.3 + this.tilt.y * 0.3;
    this.parallax.x = damp(this.parallax.x, aimX, 3, dt);
    this.parallax.y = damp(this.parallax.y, aimY, 3, dt);

    this.shakeAmount *= Math.exp(-4 * dt);
    const jitter = this.shakeAmount < 0.002 ? 0 : this.shakeAmount;

    this.camera.position.x = damp(this.camera.position.x, this.desired.x + this.parallax.x, 2.6, dt);
    this.camera.position.y = damp(this.camera.position.y, this.desired.y - this.parallax.y, 2.6, dt);
    this.camera.position.z = damp(this.camera.position.z, this.desired.z, 2.6, dt);
    this.lookAt.x = damp(this.lookAt.x, this.desiredLook.x, 3, dt);
    this.lookAt.y = damp(this.lookAt.y, this.desiredLook.y, 3, dt);
    this.lookAt.z = damp(this.lookAt.z, this.desiredLook.z, 3, dt);
    this.camera.lookAt(this.lookAt);
    if (jitter > 0) {
      this.camera.position.x += (Math.random() - 0.5) * jitter;
      this.camera.position.y += (Math.random() - 0.5) * jitter;
    }
  }

  /** Drop resolution, then bloom, if the device cannot hold roughly 40 fps. */
  private watchPerformance(dt: number): void {
    this.sampled += 1;
    if (dt > 0.026) {
      this.slowFrames += 1;
    }
    if (this.sampled < 90) {
      return;
    }
    const slow = this.slowFrames > 45;
    this.sampled = 0;
    this.slowFrames = 0;
    if (!slow) {
      return;
    }
    if (this.pipeline !== null) {
      this.pipeline.dispose();
      this.pipeline = null;
    } else if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('deviceorientation', this.onTilt);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const slot of this.slots.values()) {
      slot.scene.dispose();
    }
    this.pipeline?.dispose();
    this.dust.mesh.geometry.dispose();
    (this.dust.mesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
