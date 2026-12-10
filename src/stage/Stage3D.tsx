import { useEffect, useRef } from 'react';

import { Stage } from './Stage';

/**
 * Mounts the single persistent Three.js canvas. A fresh canvas is created per
 * effect run so React StrictMode's double mount never shares a GPU context.
 * If WebGPU and WebGL2 are both unavailable, the CSS fallback behind it stays.
 */
export function Stage3D() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = host.current;
    if (container === null) {
      return undefined;
    }
    let disposed = false;
    let stage: Stage | null = null;
    const canvas = document.createElement('canvas');
    canvas.className = 'block size-full';
    container.append(canvas);

    Stage.create(canvas)
      .then((created) => {
        if (disposed) {
          created.dispose();
          return;
        }
        stage = created;
        if (import.meta.env.DEV) {
          (window as unknown as { __stage: Stage }).__stage = created;
        }
        created.start();
      })
      .catch((error: unknown) => {
        console.warn('3D stage unavailable, using the CSS backdrop.', error);
        canvas.remove();
      });

    return () => {
      disposed = true;
      stage?.dispose();
      canvas.remove();
    };
  }, []);

  return <div ref={host} className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />;
}
