// Copy of shared/multi-photo.ts. Vercel cannot import ../../shared at runtime.
// Keep this copy in sync with shared/multi-photo.ts.

/**
 * One read from up to three photos of the same buck.
 *
 * Each photo contributes only the body cues it can actually show. Pose and the
 * engine's visibility flags decide that. A cue no photo shows stays "Not visible"
 * and is not counted. The age is the overlap of the body photos' engine ranges.
 * When those ranges do not overlap, the age stays the clearest body's own range.
 * Nothing here averages ages or invents a confidence percent.
 */

export const READ_PHOTO_CAP = 3;

/**
 * Shipping is off. Each photo is today's single-photo read.
 * The combiner below stays for tests and is not on the call path.
 */
export const MULTI_PHOTO_COMBINE_ENABLED = false;

/** A multi-photo read is still one scan. The cap only limits the photos. */
export const SCANS_PER_MULTI_READ = 1;

export type CueId = "neck" | "chest" | "belly" | "legs";

export type PartFlag = "visible" | "hidden";

export const CUE_IDS: readonly CueId[] = ["neck", "chest", "belly", "legs"];

const CUE_WORD: Record<CueId, string> = {
  neck: "Neck",
  chest: "Chest",
  belly: "Belly",
  legs: "Legs",
};

export type PhotoCue = {
  name?: string | null;
  featureId?: string | null;
  area?: string | null;
  text?: string | null;
  pattern?: string | null;
  detectedPattern?: string | null;
  explanation?: string | null;
  shortCue?: string | null;
  detail?: string | null;
  label?: string | null;
  displayName?: string | null;
  lean?: string | null;
  ageWeight?: number | null;
  visible?: boolean | null;
};

export type PhotoRead = {
  id: string;
  viewAngle?: string | null;
  headPosition?: string | null;
  parts?: Partial<Record<CueId, PartFlag | null>> | null;
  cues?: readonly PhotoCue[] | null;
  low?: number | null;
  high?: number | null;
  ageLabel?: string | null;
  isRange?: boolean | null;
  hunterCue?: string | null;
  reason?: string | null;
};

export type CueSource = {
  cue: CueId;
  /** Two to five words. "Neck · side shot" or "Legs · not visible". */
  label: string;
  photoId: string | null;
  visible: boolean;
};

export type CombinedAge = {
  low: number;
  high: number;
  label: string;
  isRange: boolean;
};

export type FieldCallName = "SHOOTER" | "LET WALK" | "BORDERLINE";

export type CombinedRead = {
  photoCount: number;
  cues: PhotoCue[];
  sources: CueSource[];
  age: CombinedAge | null;
  /** Set when the body photos disagreed and the clearest body's own range was kept. */
  keptPhotoId: string | null;
  hunterCue: string;
  reason: string;
};

const STEPS = [1.5, 2.5, 3.5, 4.5, 5.5, 6.5];

export function classStep(years: number): number {
  let picked = STEPS[0];
  for (const step of STEPS) {
    if (years + 0.001 >= step) picked = step;
  }
  return picked;
}

/** How many Hydrogen walks a read holds. The hunter is still charged once. */
export function walksHeld(imageCount: number): number {
  if (!Number.isFinite(imageCount) || imageCount <= 1) return 1;
  return Math.min(READ_PHOTO_CAP, Math.floor(imageCount));
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function token(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

/** Parts this camera angle cannot show. A missing angle hides nothing. */
export function hiddenByPose(viewAngle?: string | null, headPosition?: string | null): Set<CueId> {
  const hidden = new Set<CueId>();
  const angle = token(viewAngle);
  const head = token(headPosition);
  if (angle === "QUARTERING_AWAY" || angle === "AWAY") hidden.add("chest");
  if (
    angle === "QUARTERING"
    || angle === "HEAD_ON"
    || angle === "HEADON"
    || angle === "FRONT"
  ) {
    hidden.add("chest");
    hidden.add("belly");
    hidden.add("legs");
  }
  if (angle === "REAR" || angle === "FROM_REAR") {
    hidden.add("chest");
    hidden.add("legs");
  }
  if (head === "DOWN_FEEDING" || head === "HEAD_DOWN" || head === "DOWN") hidden.add("neck");
  return hidden;
}

function traitOf(cue: PhotoCue): CueId | null {
  const raw = `${cue.name ?? ""} ${cue.featureId ?? ""} ${cue.area ?? ""}`.toLowerCase();
  if (!raw.trim()) return null;
  if (raw.includes("neck")) return "neck";
  if (raw.includes("chest") || raw.includes("brisket")) return "chest";
  if (raw.includes("belly") || raw.includes("flank") || raw.includes("waist")) return "belly";
  if (raw.includes("leg")) return "legs";
  return null;
}

function textOf(cue: PhotoCue): string {
  return [cue.text, cue.pattern, cue.detectedPattern, cue.explanation, cue.shortCue, cue.detail, cue.label]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

function cueSaysHidden(cue: PhotoCue): boolean {
  if (cue.visible === false) return true;
  return /\bnot visible\b/i.test(textOf(cue));
}

/** True when this photo can show the cue. Pose hides a part even if a flag said yes. */
export function cueShown(photo: PhotoRead, cue: CueId): boolean {
  if (hiddenByPose(photo.viewAngle, photo.headPosition).has(cue)) return false;
  const flag = photo.parts?.[cue];
  if (flag === "hidden") return false;
  const named = (photo.cues ?? []).filter((item) => traitOf(item) === cue);
  if (named.some((item) => cueSaysHidden(item))) return false;
  return true;
}

function poseRank(viewAngle?: string | null): number {
  const angle = token(viewAngle);
  if (!angle || angle === "BROADSIDE" || angle === "SIDE" || angle === "SIDE_ON") return 3;
  if (angle.startsWith("QUARTERING") || angle === "AWAY" || angle === "TOWARD" || angle === "TOWARDS") return 2;
  return 1;
}

function hasNamedCue(photo: PhotoRead, cue: CueId): boolean {
  return (photo.cues ?? []).some((item) => traitOf(item) === cue && textOf(item).trim().length > 0 && !cueSaysHidden(item));
}

function bestPhoto(photos: readonly PhotoRead[], cue: CueId): PhotoRead | null {
  let best: PhotoRead | null = null;
  let bestScore = -1;
  photos.forEach((photo, index) => {
    if (!cueShown(photo, cue)) return;
    const score = (hasNamedCue(photo, cue) ? 10 : 0) + poseRank(photo.viewAngle);
    const better = score > bestScore || (score === bestScore && best != null && index < photos.indexOf(best));
    if (!best || better) {
      best = photo;
      bestScore = score;
    }
  });
  return best;
}

function angleWord(viewAngle?: string | null): string {
  const rank = poseRank(viewAngle);
  if (rank >= 3) return "side shot";
  if (rank === 2) return "quarter view";
  return "other angle";
}

function sourceLabel(cue: CueId, photo: PhotoRead | null): string {
  const name = CUE_WORD[cue];
  if (!photo) return `${name} · not visible`;
  return `${name} · ${angleWord(photo.viewAngle)}`;
}

function sideLabel(years: number): string {
  return years >= 5.5 ? "5.5+" : String(years);
}

export function formatSpan(low: number, high: number): CombinedAge {
  if (Math.abs(low - high) < 0.001) {
    return { low, high: low, label: sideLabel(low), isRange: false };
  }
  return { low, high, label: `${sideLabel(low)}–${sideLabel(high)}`, isRange: true };
}

function boundsOf(photo: PhotoRead): { low: number; high: number } | null {
  if (typeof photo.low === "number" && typeof photo.high === "number" && Number.isFinite(photo.low) && Number.isFinite(photo.high) && photo.high + 0.001 >= photo.low) {
    return { low: photo.low, high: photo.high };
  }
  const label = (photo.ageLabel ?? "").trim();
  const pair = label.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)(\+)?/);
  if (pair) return { low: Number(pair[1]), high: Number(pair[2]) };
  if (photo.isRange === false) {
    const one = label.match(/(\d+(?:\.\d+)?)/);
    if (one) {
      const years = Number(one[1]);
      return { low: years, high: years };
    }
  }
  return null;
}

function visibleCount(photo: PhotoRead): number {
  return CUE_IDS.filter((cue) => cueShown(photo, cue)).length;
}

function bodyVote(photo: PhotoRead): boolean {
  return cueShown(photo, "chest") || cueShown(photo, "belly");
}

function noteFrom(photo: PhotoRead | null): { hunterCue: string; reason: string } {
  return {
    hunterCue: (photo?.hunterCue ?? "").trim(),
    reason: (photo?.reason ?? "").trim(),
  };
}

/**
 * Same shooter rule as the Hydrogen result. The low end has to clear the
 * minimum. A range that crosses it is borderline. No percent is involved.
 */
export function callForRange(low: number, high: number, minimum: number): FieldCallName {
  const floor = classStep(minimum);
  if (classStep(low) >= floor) return "SHOOTER";
  if (classStep(high) < floor) return "LET WALK";
  return "BORDERLINE";
}

export function callWord(call: FieldCallName): string {
  if (call === "SHOOTER") return "Take him";
  if (call === "BORDERLINE") return "Let him walk";
  return "Let him walk";
}

export function combinePhotoReads(photos: readonly PhotoRead[]): CombinedRead {
  const used = photos.slice(0, READ_PHOTO_CAP);
  const cues: PhotoCue[] = [];
  const sources: CueSource[] = [];
  for (const cue of CUE_IDS) {
    const photo = bestPhoto(used, cue);
    const visible = photo != null;
    sources.push({
      cue,
      label: sourceLabel(cue, photo),
      photoId: photo?.id ?? null,
      visible,
    });
    if (!photo) {
      cues.push({ name: cue, featureId: cue, visible: false, text: "Not visible" });
      continue;
    }
    const named = (photo.cues ?? []).filter((item) => traitOf(item) === cue && !cueSaysHidden(item));
    if (named.length === 0) continue;
    for (const item of named) cues.push({ ...item, name: item.name || cue, featureId: item.featureId || cue, visible: true });
  }

  const voters = used
    .map((photo, index) => ({ photo, index, bounds: boundsOf(photo) }))
    .filter((item): item is { photo: PhotoRead; index: number; bounds: { low: number; high: number } } => item.bounds != null && bodyVote(item.photo));
  const anyAged = used
    .map((photo, index) => ({ photo, index, bounds: boundsOf(photo) }))
    .filter((item): item is { photo: PhotoRead; index: number; bounds: { low: number; high: number } } => item.bounds != null);

  let age: CombinedAge | null = null;
  let kept: PhotoRead | null = null;
  let keptPhotoId: string | null = null;
  const pool = voters.length > 0 ? voters : anyAged;
  if (pool.length === 1) {
    age = formatSpan(pool[0].bounds.low, pool[0].bounds.high);
    kept = pool[0].photo;
  } else if (pool.length > 1) {
    const low = Math.max(...pool.map((item) => item.bounds.low));
    const high = Math.min(...pool.map((item) => item.bounds.high));
    if (low <= high + 0.001) {
      age = formatSpan(low, high);
      kept = [...pool].sort((a, b) => visibleCount(b.photo) - visibleCount(a.photo) || a.index - b.index)[0]?.photo ?? null;
    } else {
      const winner = [...pool].sort((a, b) => visibleCount(b.photo) - visibleCount(a.photo) || poseRank(b.photo.viewAngle) - poseRank(a.photo.viewAngle) || a.index - b.index)[0];
      if (winner) {
        age = formatSpan(winner.bounds.low, winner.bounds.high);
        kept = winner.photo;
        keptPhotoId = winner.photo.id;
      }
    }
  }
  const note = noteFrom(kept);
  return {
    photoCount: used.length,
    cues,
    sources,
    age,
    keptPhotoId,
    hunterCue: note.hunterCue,
    reason: note.reason,
  };
}

const TRAIT_WORD: { cue: CueId; pattern: RegExp }[] = [
  { cue: "neck", pattern: /\bneck\b/i },
  { cue: "chest", pattern: /\b(chest|brisket)\b/i },
  { cue: "belly", pattern: /\b(belly|waist|flank)\b/i },
  { cue: "legs", pattern: /\blegs?\b/i },
];

/** Split a stored note into one cue per body part it actually names. */
export function cuesFromNote(text: string | null | undefined): PhotoCue[] {
  const raw = (text ?? "").replace(/\r/g, "").trim();
  if (!raw) return [];
  const sentences = raw.split(/\n+/).flatMap((line) => {
    const cleaned = line.replace(/^[\s*\-•]+/, "").trim();
    if (!cleaned) return [];
    return cleaned.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  });
  const cues: PhotoCue[] = [];
  for (const sentence of sentences) {
    const named = TRAIT_WORD.filter((row) => row.pattern.test(sentence)).map((row) => row.cue);
    if (named.length === 0) continue;
    for (const cue of named) cues.push({ name: cue, featureId: cue, text: sentence, visible: true });
  }
  return cues;
}
