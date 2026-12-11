import type * as THREE from 'three/webgpu';

import type { RoomSnapshot } from '@/stores/roomStore';

import type { EmoteEvent } from './emoteBus';
import type { StageHints } from './hints';

/** Everything a scene may read each frame. Nothing here causes a React render. */
export interface StageFrame {
  snap: RoomSnapshot;
  /** Host wall-clock estimate in milliseconds. */
  hostNow: number;
  /** Seconds since the previous frame (clamped). */
  dt: number;
  /** Seconds since the stage started. */
  time: number;
  hints: StageHints;
  reduced: boolean;
  emotes: readonly EmoteEvent[];
}

/** Services the stage offers to scenes. */
export interface StageContext {
  shake: (amount: number) => void;
  reduced: boolean;
}

export interface CameraPreset {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export interface StageScene {
  readonly group: THREE.Group;
  readonly camera: CameraPreset;
  update: (frame: StageFrame) => void;
  dispose: () => void;
}
