import type { TraitDef } from "./offline-age-guide";

/**
 * stickyHeaderIndices for the offline guide ScrollView.
 *
 * Child order in OfflineAgeGuideScreen, which this must match:
 *   0 intro
 *   then each trait: its picture card when it has one, then its options
 *   then a 1pt release header
 *   then the tips
 *
 * A ScrollView keeps its last sticky child pinned for the rest of the scroll.
 * The release header is that last child, so the final picture scrolls away
 * before the tips instead of staying painted over them.
 */
export function stickyHeaderIndices(traits: readonly TraitDef[]): number[] {
  const indices: number[] = [];
  let index = 1;
  for (const trait of traits) {
    if (trait.picture) indices.push(index);
    index += trait.picture ? 2 : 1;
  }
  indices.push(index);
  return indices;
}
