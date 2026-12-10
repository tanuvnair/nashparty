import { useEffect, useRef } from 'react';

/** True when a shortcut would interrupt typing, a modifier chord, or a dialog. */
export function shortcutBlocked(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return true;
  }
  if (document.querySelector('[role="dialog"], [role="alertdialog"]') !== null) {
    return true;
  }
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function keyMatches(event: KeyboardEvent, key: string): boolean {
  if (key === 'Space') {
    return event.code === 'Space';
  }
  if (key.length === 1) {
    return event.key.toLowerCase() === key.toLowerCase();
  }
  return event.key === key;
}

/**
 * Runs `onFire` when `key` is pressed.
 * `key` is a KeyboardEvent.key name (`Enter`, `Escape`, `a`, `1`), or `Space`.
 * Enter and Space on a focused button are left to the button itself.
 */
export function useKey(key: string, onFire: () => void, enabled = true, repeat = false): void {
  const fire = useRef(onFire);
  useEffect(() => {
    fire.current = onFire;
  });

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    function onKey(event: KeyboardEvent): void {
      if ((!repeat && event.repeat) || shortcutBlocked(event) || !keyMatches(event, key)) {
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const onToggle = target?.closest('[data-slot="toggle"]') !== null;
      const onButton =
        !onToggle && target?.closest('button, a, [role="button"]') !== null;
      if ((key === 'Enter' || key === 'Space') && onButton) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      fire.current();
    }
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [enabled, key, repeat]);
}
