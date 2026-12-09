/**
 * How a saved score shows its point count.
 * A new read carries the server pointCount. An older scan does not, and keeps the single number.
 */

export interface StoredPointCount {
  angle?: string;
  left?: string;
  right?: string;
  seen?: number;
  leftSeen?: number;
  rightSeen?: number;
  range?: { min?: number; max?: number } | null;
  note?: string;
}

function whole(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

/** At most 2 wide. A wider payload keeps the high end. */
export function cappedPointRange(range: { min?: number; max?: number } | null | undefined): { min: number; max: number } | null {
  const min = whole(range?.min);
  const max = whole(range?.max);
  if (min == null || max == null || max < min) return null;
  if (max === min) return { min, max };
  if (max - min <= 2) return { min, max };
  return { min: max - 2, max };
}

export function showsPointRange(count: StoredPointCount | null | undefined): boolean {
  const range = cappedPointRange(count?.range);
  return Boolean(range && range.max > range.min);
}

export function pointHeadline(count: StoredPointCount | null | undefined, fallback: number | null): string | null {
  const range = cappedPointRange(count?.range);
  if (range && range.max > range.min) return `${range.min}–${range.max} points`;
  const left = whole(count?.leftSeen);
  const right = whole(count?.rightSeen);
  if (count && !range && left != null && right != null && left > 0 && right > 0 && count.left !== "hidden" && count.right !== "hidden") {
    return `${left + right} points (${left}x${right})`;
  }
  if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0) return String(Math.round(fallback));
  return null;
}

export function pointNote(count: StoredPointCount | null | undefined, manual: boolean): string | null {
  if (manual || !count) return null;
  const note = count.note?.trim();
  return note ? note : null;
}

/** Short label for a history row. */
export function pointHistoryLabel(count: StoredPointCount | null | undefined, fallback: number | null): string | null {
  const range = cappedPointRange(count?.range);
  if (range && range.max > range.min) return `${range.min}–${range.max} pt`;
  const left = whole(count?.leftSeen);
  const right = whole(count?.rightSeen);
  if (count && !range && left != null && right != null && left > 0 && right > 0) return `${left}x${right}`;
  if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0) return `${Math.round(fallback)} pt`;
  return null;
}
