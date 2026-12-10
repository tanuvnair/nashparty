import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

const SPRING = { type: 'spring', stiffness: 420, damping: 26 } as const;

/** Gives a control a tactile spring press. */
export function Pressable({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion() === true;
  return (
    <motion.div
      whileTap={reduced ? undefined : { scale: 0.96 }}
      transition={SPRING}
    >
      {children}
    </motion.div>
  );
}

interface FlipProps {
  children: ReactNode;
  /** Position in a staggered sequence, 0 first. */
  index?: number;
}

/** Flips content in like a card being turned over, staggered by `index`. */
export function Flip({ children, index = 0 }: FlipProps) {
  const reduced = useReducedMotion() === true;
  if (reduced) {
    return <span>{children}</span>;
  }
  return (
    <motion.span
      initial={{ rotateX: -90, opacity: 0, scale: 0.8 }}
      animate={{ rotateX: 0, opacity: 1, scale: 1 }}
      transition={{ ...SPRING, delay: 0.25 + index * 0.12 }}
    >
      {children}
    </motion.span>
  );
}
