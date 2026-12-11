/** A tiny procedural synth. No audio files are shipped. */

import { useSyncExternalStore } from 'react';

const MUTE_KEY = 'nashparty.muted';

let context: AudioContext | null = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
const listeners = new Set<() => void>();

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  for (const listener of listeners) {
    listener();
  }
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    isMuted,
    isMuted,
  );
}

function audio(): AudioContext | null {
  if (muted) {
    return null;
  }
  if (context === null) {
    const Ctor = window.AudioContext;
    context = new Ctor();
  }
  if (context.state === 'suspended') {
    void context.resume();
  }
  return context;
}

interface ToneOptions {
  freq: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
}

function tone({ freq, duration, type = 'sine', gain = 0.18, slideTo, delay = 0 }: ToneOptions): void {
  const ctx = audio();
  if (ctx === null) {
    return;
  }
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise(duration: number, gain: number, delay = 0): void {
  const ctx = audio();
  if (ctx === null) {
    return;
  }
  const frames = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const source = ctx.createBufferSource();
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.buffer = buffer;
  source.connect(amp).connect(ctx.destination);
  source.start(ctx.currentTime + delay);
}

export const sfx = {
  /** Mechanical click on lock-in. */
  click(): void {
    tone({ freq: 1800, duration: 0.03, type: 'square', gain: 0.07, slideTo: 600 });
    noise(0.04, 0.05);
  },
  select(): void {
    tone({ freq: 520, duration: 0.07, type: 'triangle', gain: 0.09, slideTo: 760 });
  },
  /** Heartbeat tick. `urgency` runs from 0 to 1 as the bomb nears zero. */
  heartbeat(urgency: number): void {
    const base = 70 + urgency * 40;
    tone({ freq: base, duration: 0.12, type: 'sine', gain: 0.3, slideTo: base * 0.5 });
    tone({ freq: base * 1.1, duration: 0.1, type: 'sine', gain: 0.22, slideTo: base * 0.5, delay: 0.14 });
  },
  /** Bass drop on reveal. */
  reveal(): void {
    tone({ freq: 180, duration: 0.6, type: 'sawtooth', gain: 0.16, slideTo: 38 });
    noise(0.25, 0.06);
  },
  win(): void {
    [523, 659, 784, 1047].forEach((freq, i) => {
      tone({ freq, duration: 0.18, type: 'triangle', gain: 0.12, delay: i * 0.07 });
    });
  },
  lose(): void {
    tone({ freq: 220, duration: 0.5, type: 'sawtooth', gain: 0.12, slideTo: 80 });
  },
  boom(): void {
    tone({ freq: 90, duration: 0.9, type: 'sawtooth', gain: 0.3, slideTo: 24 });
    noise(0.7, 0.22);
  },
  coin(): void {
    tone({ freq: 2400, duration: 0.05, type: 'square', gain: 0.04 });
    tone({ freq: 3200, duration: 0.09, type: 'square', gain: 0.035, delay: 0.04 });
  },
  /** Rising tone for the drumroll before a result lands. */
  riser(): void {
    tone({ freq: 180, duration: 1.5, type: 'sawtooth', gain: 0.08, slideTo: 880 });
  },
};
