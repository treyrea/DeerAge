/**
 * A burst still sends one sharp frame. This flag is set only when the hunter
 * picked 2 or 3 photos for one read.
 */

let pending = false;

export function beginMultiPhoto(): void {
  pending = true;
}

export function consumeMultiPhoto(): boolean {
  const next = pending;
  pending = false;
  return next;
}
