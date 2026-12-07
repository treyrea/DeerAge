/**
 * A burst still sends one sharp frame. This flag is set only when the hunter
 * picked 2 or 3 photos. Combining those photos is a separate, hard-off switch.
 */

import type { OwnAgeRead } from "../types/deer-scoring";

let pending = false;
let kept: OwnAgeRead[] = [];

export function beginMultiPhoto(known: readonly OwnAgeRead[] = []): void {
  pending = true;
  kept = [...known];
}

export function consumeMultiPhoto(): boolean {
  const next = pending;
  pending = false;
  return next;
}

/** Photos that already have their own read. They are not sent through the age pipeline again. */
export function consumeKeptReads(): OwnAgeRead[] {
  const next = kept;
  kept = [];
  return next;
}
