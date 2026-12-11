import * as THREE from 'three/webgpu';

import type { TokenRing } from '../kit';
import { disposeObject } from '../kit';
import type { CameraPreset, StageContext, StageFrame, StageScene } from '../types';

export interface SeatedPlayer {
  id: string;
  hue: number;
  isSelf: boolean;
}

/** Players who are in the current match, or everyone in the lobby. */
export function drumSpin(frame: StageFrame): number {
  return frame.snap.match.phase === 'DRUM' && !frame.reduced ? 6 : 1;
}

export function playEmotes(ring: TokenRing, frame: StageFrame): void {
  if (frame.reduced) {
    return;
  }
  for (const event of frame.emotes) {
    ring.emit(event.playerId, event.emote);
  }
}

export function seatedPlayers(frame: StageFrame): SeatedPlayer[] {
  const { players, match } = frame.snap;
  const inMatch = match.phase !== 'LOBBY' && match.roster.length > 0;
  return players
    .filter((p) => !inMatch || match.roster.includes(p.id))
    .map((p) => ({ id: p.id, hue: p.hue, isSelf: p.isSelf }));
}

export abstract class BaseScene implements StageScene {
  readonly group = new THREE.Group();
  abstract readonly camera: CameraPreset;
  private lastResultsRound = -1;

  constructor(protected readonly ctx: StageContext) {}

  abstract update(frame: StageFrame): void;

  /** True exactly once per round, on the first frame that shows results. */
  protected consumeResults(frame: StageFrame): boolean {
    const { match } = frame.snap;
    if (match.phase !== 'RESULTS' || frame.snap.results === null) {
      if (match.phase !== 'RESULTS') {
        this.lastResultsRound = -1;
      }
      return false;
    }
    if (this.lastResultsRound === match.round) {
      return false;
    }
    this.lastResultsRound = match.round;
    return true;
  }

  /** True while the room is showing a finished round. */
  protected showingResults(frame: StageFrame): boolean {
    return frame.snap.match.phase === 'RESULTS' && frame.snap.results !== null;
  }

  dispose(): void {
    disposeObject(this.group);
  }
}
