/**
 * Body cues that separate the two ends of a one-year age range.
 *
 * A range is the engine label, not the display band. The Hydrogen result sets
 * ageLabel ("3.5–4.5" or "4.5") and isRange. Quick Check sends the same pair,
 * and estimatedAgeClass only when the span is one class. estimatedAge and
 * formatAgeClass stay a class bucket even for an exact age, so they are not a range.
 *
 * Every line is copied from the Offline Aging Guide: the on-the-hoof score
 * label, or the picture caption when that is the short line under the drawing.
 * Those traits are the app's copy of the NDA/QDMA age-on-the-hoof criteria.
 * This module does not add biology.
 */

import { TRAITS, type TraitId } from "./offline-age-guide";
import { PICTURE_CAPTIONS, type IllustratedTraitId } from "./offline-age-guide-art";
import { poseRead, type HiddenPart } from "./pose-why";

export type LeanSide = "younger" | "older";

export type ReportedCue = {
  name?: string | null;
  area?: string | null;
  featureId?: string | null;
  displayName?: string | null;
  text?: string | null;
  pattern?: string | null;
  detectedPattern?: string | null;
  explanation?: string | null;
  shortCue?: string | null;
  detail?: string | null;
  label?: string | null;
  lean?: string | null;
  ageWeight?: number | null;
  /** False when this photo cannot show the part. The row is not counted. */
  visible?: boolean | null;
};

export type RangeSlot = "neck" | "chest" | "belly" | "legs";

export const NO_CHANGE = "No change";

export type RangeCueRow = {
  /** Same index on both columns. Waist and belly share the belly slot. */
  slot: RangeSlot;
  trait: IllustratedTraitId;
  level: 1 | 2 | 3 | 4 | 5;
  /** "Neck: swollen, distinct". The part is first so the two columns compare. */
  text: string;
  /** The Offline Guide line these words were taken from. Empty for "No change". */
  guide: string;
  side: LeanSide;
  seen: boolean;
  /** Hatched. The photo cannot show this part, so it is not a check and not in the tally. */
  notVisible: boolean;
  /** This side has no guide line for the slot. It still holds the row so the other side does not shift up. */
  neutral: boolean;
};

export type RangeLeanColumn = {
  bound: number;
  title: string;
  side: LeanSide;
  rows: RangeCueRow[];
};

export type RangeLeanBlock = {
  low: number;
  high: number;
  columns: [RangeLeanColumn, RangeLeanColumn];
  /** "Leans 4.5 · 2 of 3 cues", or "Too close to call" when the visible checks tie. No percent. */
  summary: string;
};

export const TOO_CLOSE_TO_CALL = "Too close to call";

const SLOTS: RangeSlot[] = ["neck", "chest", "belly", "legs"];
type LeanTrait = RangeSlot;

type LineFrom = "label" | "caption";

/** One body part. The slot, not the phrase, decides which row it occupies. */
type Glance = {
  slot: RangeSlot;
  /** Guide source. A waist comparison can come from the chest score and still sit on the waist row. */
  trait: IllustratedTraitId;
  part: "Neck" | "Chest" | "Waist" | "Belly" | "Legs";
  /** Guide words after the colon. The part name is not repeated here. */
  phrase: string;
  from: LineFrom;
};

const BOUNDS: { low: number; high: number }[] = [
  { low: 1.5, high: 2.5 },
  { low: 2.5, high: 3.5 },
  { low: 3.5, high: 4.5 },
  { low: 4.5, high: 5.5 },
];

/**
 * Neck, chest, waist/belly, then legs. The same slot is the same row on both
 * sides. A chest score that only describes the waist sits on the waist row,
 * and that year's chest row is "No change".
 */
const GLANCE: Record<number, Glance[]> = {
  1.5: [
    { slot: "neck", trait: "neck", part: "Neck", phrase: "thin, no swelling", from: "label" },
    { slot: "chest", trait: "chest", part: "Chest", phrase: "slim", from: "label" },
    { slot: "belly", trait: "belly", part: "Waist", phrase: "tucked up", from: "label" },
    { slot: "legs", trait: "legs", part: "Legs", phrase: "long and thin", from: "label" },
  ],
  2.5: [
    { slot: "neck", trait: "neck", part: "Neck", phrase: "slight swelling", from: "label" },
    { slot: "chest", trait: "chest", part: "Chest", phrase: "shoulder muscle", from: "label" },
    { slot: "belly", trait: "belly", part: "Waist", phrase: "thin", from: "label" },
    { slot: "legs", trait: "legs", part: "Legs", phrase: "long and lanky", from: "label" },
  ],
  3.5: [
    { slot: "neck", trait: "neck", part: "Neck", phrase: "swollen, distinct", from: "caption" },
    { slot: "chest", trait: "chest", part: "Chest", phrase: "deep", from: "label" },
    { slot: "belly", trait: "belly", part: "Waist", phrase: "lean", from: "label" },
    { slot: "legs", trait: "legs", part: "Legs", phrase: "right length", from: "label" },
  ],
  4.5: [
    { slot: "neck", trait: "neck", part: "Neck", phrase: "blends into shoulders", from: "label" },
    { slot: "belly", trait: "chest", part: "Waist", phrase: "deep as chest", from: "label" },
    { slot: "legs", trait: "legs", part: "Legs", phrase: "in proportion", from: "label" },
  ],
  5.5: [
    { slot: "neck", trait: "neck", part: "Neck", phrase: "brisket as one", from: "caption" },
    { slot: "chest", trait: "chest", part: "Chest", phrase: "one large mass", from: "label" },
    { slot: "belly", trait: "belly", part: "Belly", phrase: "often sags", from: "label" },
    { slot: "legs", trait: "legs", part: "Legs", phrase: "look short", from: "label" },
  ],
};

const LEVEL_FOR: Record<number, 1 | 2 | 3 | 4 | 5> = {
  1.5: 1,
  2.5: 2,
  3.5: 3,
  4.5: 4,
  5.5: 5,
};

export function boundWord(years: number): string {
  return years >= 5.5 ? "5.5+" : years.toFixed(1);
}

export function leansTitle(years: number): string {
  return `Leans ${boundWord(years)}`;
}

function levelFor(years: number): 1 | 2 | 3 | 4 | 5 {
  return LEVEL_FOR[years] ?? 1;
}

function scoreLabel(trait: TraitId, level: 1 | 2 | 3 | 4 | 5): string {
  const def = TRAITS.find((row) => row.id === trait);
  const choice = def?.scores.find((row) => row.value === level);
  return choice?.label ?? "";
}

function guideLine(trait: IllustratedTraitId, level: 1 | 2 | 3 | 4 | 5, from: LineFrom): string {
  if (from === "caption") return PICTURE_CAPTIONS[trait][level];
  return scoreLabel(trait, level);
}

/** Guide lines for this drawing. A reported cue matches these, not the short label. */
function matchPhrases(trait: IllustratedTraitId, level: 1 | 2 | 3 | 4 | 5): string[] {
  const phrases = [scoreLabel(trait, level), PICTURE_CAPTIONS[trait][level]];
  const unique: string[] = [];
  for (const phrase of phrases) {
    if (phrase && !unique.includes(phrase)) unique.push(phrase);
  }
  return unique;
}

function glanceText(row: Glance): string {
  return `${row.part}: ${row.phrase}`;
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 1.5–2.5, 2.5–3.5, 3.5–4.5, or 4.5–5.5+. Anything else, including an exact age, is not a block. */
export function oneYearBounds(label: string | null | undefined): { low: number; high: number } | null {
  const text = (label ?? "").trim();
  const match = text.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)(\+)?/);
  if (!match) return null;
  const low = Number(match[1]);
  const high = Number(match[2]);
  const pair = BOUNDS.find((row) => row.low === low && row.high === high);
  if (!pair) return null;
  if (match[3] && high !== 5.5) return null;
  return { low: pair.low, high: pair.high };
}

function traitFrom(cue: ReportedCue): IllustratedTraitId | null {
  const raw = `${cue.name ?? ""} ${cue.featureId ?? ""} ${cue.area ?? ""}`.toLowerCase();
  const id = raw.trim();
  if (!id || id === "body") return null;
  if (id.includes("neck")) return "neck";
  if (id.includes("chest") || id.includes("brisket")) return "chest";
  if (id.includes("belly") || id.includes("flank") || id.includes("waist")) return "belly";
  if (id.includes("leg")) return "legs";
  if (id.includes("build") || id.includes("muscle") || id.includes("torso")) return "build";
  return null;
}

function sideFrom(cue: ReportedCue): LeanSide | null {
  const lean = (cue.lean ?? "").toLowerCase();
  if (lean === "younger") return "younger";
  if (lean === "older") return "older";
  if (typeof cue.ageWeight === "number" && Number.isFinite(cue.ageWeight)) {
    if (cue.ageWeight < 0) return "younger";
    if (cue.ageWeight > 0) return "older";
  }
  return null;
}

function blobOf(cue: ReportedCue): string {
  const parts = [
    cue.text,
    cue.pattern,
    cue.detectedPattern,
    cue.explanation,
    cue.shortCue,
    cue.detail,
    cue.label,
    cue.displayName,
  ];
  return norm(parts.filter((part): part is string => typeof part === "string" && part.trim().length > 0).join(" "));
}

function phraseHit(blob: string, phrase: string, otherPhrases: string[]): boolean {
  const needle = norm(phrase);
  if (!needle || !blob.includes(needle)) return false;
  const covered = otherPhrases.some((other) => {
    const longer = norm(other);
    return longer !== needle && longer.includes(needle) && blob.includes(longer);
  });
  return !covered;
}

function rowTextHit(blob: string, phrases: string[], otherPhrases: string[]): boolean {
  return phrases.some((phrase) => phraseHit(blob, phrase, otherPhrases));
}

type DraftRow = Omit<RangeCueRow, "seen" | "notVisible" | "neutral"> & { phrases: string[] };

/** Pose parts that hide a lean cue. A quartering side does not hide a cue the read could see. */
const HIDDEN_TRAIT: Partial<Record<HiddenPart, readonly LeanTrait[]>> = {
  neck: ["neck"],
  chest: ["chest"],
};

export function hiddenLeanTraits(input: {
  viewAngle?: string | null;
  headPosition?: string | null;
  cues?: readonly ReportedCue[] | null;
}): Set<LeanTrait> {
  const hidden = new Set<LeanTrait>();
  const read = poseRead({ viewAngle: input.viewAngle, headPosition: input.headPosition, confidence: null });
  for (const mark of read?.marks ?? []) {
    for (const part of mark.hidden) {
      for (const trait of HIDDEN_TRAIT[part] ?? []) hidden.add(trait);
    }
  }
  for (const cue of input.cues ?? []) {
    const trait = traitFrom(cue);
    if (trait !== "neck" && trait !== "chest" && trait !== "belly") continue;
    if (cue.visible === false || /\bnot visible\b/i.test(blobOf(cue))) hidden.add(trait);
  }
  return hidden;
}

/** Checks on the visible cues. A "No change" cell is not a cue. A tie does not pick a year. */
export function leanTally(columns: readonly RangeLeanColumn[], low: number, high: number): {
  summary: string;
  leanYears: number | null;
  checks: number;
  visible: number;
} {
  const hidden = new Set(columns.flatMap((column) => column.rows).filter((row) => row.notVisible).map((row) => row.trait));
  let younger = 0;
  let older = 0;
  let visible = 0;
  for (const slot of SLOTS) {
    const rows = columns.flatMap((column) => column.rows).filter((row) => row.slot === slot);
    if (rows.length === 0 || rows.every((row) => row.neutral)) continue;
    if (hidden.has(slot)) continue;
    visible += 1;
    for (const row of rows) {
      if (!row.seen || row.neutral) continue;
      if (row.side === "younger") younger += 1;
      else older += 1;
    }
  }
  if (younger === older) {
    return { summary: TOO_CLOSE_TO_CALL, leanYears: null, checks: younger, visible };
  }
  const leanOlder = older > younger;
  const checks = leanOlder ? older : younger;
  const years = leanOlder ? high : low;
  return { summary: `Leans ${boundWord(years)} · ${checks} of ${visible} cues`, leanYears: years, checks, visible };
}

function markSeen(rows: DraftRow[], cues: readonly ReportedCue[]): Omit<RangeCueRow, "notVisible" | "neutral">[] {
  const phrasesOf = new Map(rows.map((row) => [row, row.phrases]));
  return rows.map((row) => {
    const others = rows.filter((item) => item !== row).flatMap((item) => phrasesOf.get(item) ?? []);
    const seen = cues.some((cue) => {
      const blob = blobOf(cue);
      const hit = rowTextHit(blob, row.phrases, others);
      const otherHit = rows.some((item) => item !== row && rowTextHit(blob, item.phrases, row.phrases));
      const lean = sideFrom(cue);
      if (hit && lean && lean !== row.side) return false;
      if (hit && (!lean || lean === row.side)) return true;
      return !hit && traitFrom(cue) === row.trait && lean === row.side && !otherHit;
    });
    return { slot: row.slot, trait: row.trait, level: row.level, text: row.text, guide: row.guide, side: row.side, seen };
  });
}

export function rangeLeanBlock(input: {
  ageLabel?: string | null;
  isRange?: boolean | null;
  cues?: readonly ReportedCue[] | null;
  viewAngle?: string | null;
  headPosition?: string | null;
}): RangeLeanBlock | null {
  if (input.isRange === false) return null;
  const bounds = oneYearBounds(input.ageLabel);
  if (!bounds) return null;
  const pair = BOUNDS.find((row) => row.low === bounds.low && row.high === bounds.high);
  if (!pair) return null;
  const cues = input.cues ?? [];
  const hidden = hiddenLeanTraits({ viewAngle: input.viewAngle, headPosition: input.headPosition, cues });
  const draft: DraftRow[] = (["younger", "older"] as const).flatMap((side) => {
    const years = side === "younger" ? pair.low : pair.high;
    const level = levelFor(years);
    return (GLANCE[years] ?? []).map((item) => ({
      slot: item.slot,
      trait: item.trait,
      level,
      text: glanceText(item),
      guide: guideLine(item.trait, level, item.from),
      side,
      phrases: matchPhrases(item.trait, level),
    }));
  });
  const marked = markSeen(draft, cues).map((row) => {
    const notVisible = hidden.has(row.slot);
    return notVisible
      ? { ...row, seen: false, notVisible: true, neutral: false }
      : { ...row, notVisible: false, neutral: false };
  });
  const column = (side: LeanSide, years: number): RangeLeanColumn => {
    const own = marked.filter((row) => row.side === side);
    const level = levelFor(years);
    const rows = SLOTS.map((slot) => {
      const found = own.find((row) => row.slot === slot);
      if (found) return found;
      return {
        slot,
        trait: slot,
        level,
        text: NO_CHANGE,
        guide: "",
        side,
        seen: false,
        notVisible: hidden.has(slot),
        neutral: !hidden.has(slot),
      };
    });
    return { bound: years, title: leansTitle(years), side, rows };
  };
  const columns: [RangeLeanColumn, RangeLeanColumn] = [column("younger", pair.low), column("older", pair.high)];
  return {
    low: pair.low,
    high: pair.high,
    columns,
    summary: leanTally(columns, pair.low, pair.high).summary,
  };
}

type LeanOverlay = {
  name?: string;
  featureId?: string;
  shortCue?: string;
  detail?: string;
  label?: string;
  lean?: string;
  ageWeight?: number;
  cue?: { ageWeight?: number };
};

type CueSource = {
  detectedCues?: {
    name?: string;
    featureId?: string;
    displayName?: string;
    detectedPattern?: string;
    explanation?: string;
    ageWeight?: number;
    visible?: boolean;
  }[] | null;
  cueBullets?: {
    area?: string;
    text?: string;
    name?: string;
    pattern?: string;
    displayName?: string;
    ageWeight?: number;
    lean?: string;
  }[] | null;
  bodyFeatureOverlays?: LeanOverlay[] | null;
  overlays?: LeanOverlay[] | null;
  topCues?: readonly string[] | null;
};

/** Explainable cues the engine actually returned. Missing fields stay missing. */
export function cuesForLean(source: CueSource | null | undefined): ReportedCue[] {
  if (!source) return [];
  const out: ReportedCue[] = [];
  for (const cue of source.detectedCues ?? []) {
    out.push({
      name: cue.name,
      featureId: cue.featureId,
      displayName: cue.displayName,
      detectedPattern: cue.detectedPattern,
      explanation: cue.explanation,
      text: cue.explanation,
      pattern: cue.detectedPattern,
      ageWeight: cue.ageWeight,
      visible: cue.visible,
    });
  }
  for (const bullet of source.cueBullets ?? []) {
    out.push({
      area: bullet.area,
      text: bullet.text,
      name: bullet.name,
      pattern: bullet.pattern,
      displayName: bullet.displayName,
      ageWeight: bullet.ageWeight,
      lean: bullet.lean,
    });
  }
  for (const overlay of [...(source.bodyFeatureOverlays ?? []), ...(source.overlays ?? [])]) {
    out.push({
      name: overlay.name,
      featureId: overlay.featureId,
      area: overlay.featureId,
      text: overlay.shortCue || overlay.detail || overlay.label,
      shortCue: overlay.shortCue,
      detail: overlay.detail,
      label: overlay.label,
      lean: overlay.lean,
      ageWeight: overlay.ageWeight ?? overlay.cue?.ageWeight,
    });
  }
  for (const line of source.topCues ?? []) {
    if (typeof line === "string" && line.trim()) out.push({ text: line });
  }
  return out;
}
