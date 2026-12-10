/**
 * Ephemeral, local-only hints from the HUD to the 3D stage (for example the
 * button a player is hovering before locking in). Nothing here is networked.
 */

export interface StageHints {
  /** The move the local player has selected but not yet locked in. */
  selection: string | number | null;
  /** Pirate captain's draft: coins by player id. */
  draft: Record<string, number> | null;
}

export const hints: StageHints = {
  selection: null,
  draft: null,
};

export function setSelection(selection: StageHints['selection']): void {
  hints.selection = selection;
}

export function setDraft(draft: StageHints['draft']): void {
  hints.draft = draft;
}
