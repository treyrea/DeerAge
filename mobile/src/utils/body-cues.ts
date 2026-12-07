/**
 * Short cues for the age-result body list.
 * Old payloads only have a label (often a filler-heavy, cut-off sentence).
 * A newer payload may add optional shortCue, detail, lean, ageWeight, or anchor.
 */

import { snippetsForTraits, stripMarkdown, withoutOpenParen } from "../../../shared/trait-text";
import type { BodyFeatureOverlay } from "../types/deer-scoring";

export type AgeLean = "older" | "younger" | "neutral";

export const LEAN_WORD: Record<AgeLean, string> = {
  older: "Older",
  younger: "Younger",
  neutral: "Neutral",
};

const LEADING_FILLER = [
  /^the recorded\b(?:(?!\bis described as\b).){0,120}?\bis described as\b[\s,.:;-]*/i,
  /^the recorded\b[\s,.:;-]*/i,
  /^is described as\b[\s,.:;-]*/i,
];

const DANGLING = /^(a|an|the|and|or|of|to|with|into|as|in|on|for|from)$/i;

export interface BodyRegionInput {
  featureId: string;
  name: string;
  label?: string;
  boundingBox: { x: number; y: number; width: number; height: number };
  shortCue?: string;
  detail?: string;
  lean?: string;
  direction?: string;
  ageWeight?: number;
  cue?: { ageWeight?: number };
  anchor?: { x?: number; y?: number };
}

export interface BodyRegionRow {
  featureId: string;
  number: number;
  name: string;
  cue: string;
  detail: string;
  lean?: AgeLean;
  anchor: { x: number; y: number };
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** Drops leading "The recorded … is described as", "The recorded", and "is described as". */
export function stripFiller(text: string): string {
  let value = clean(text);
  for (let pass = 0; pass < 4; pass += 1) {
    const next = LEADING_FILLER.reduce((current, pattern) => current.replace(pattern, ""), value).trim();
    if (next === value) break;
    value = next;
  }
  return value.replace(/^[,.:;-]+\s*/, "").trim();
}

export function plainExplanation(text: string): string {
  return stripFiller(stripMarkdown(clean(text)).replace(/[…]+$/g, "").replace(/\s+/g, " ").trim());
}

/** A plain cue of at most `maxWords` words. Trailing joining words are dropped. */
export function shortCue(text: string, maxWords = 8): string {
  const plain = plainExplanation(text);
  if (!plain) return "";
  const words = plain.split(" ");
  if (words.length <= maxWords) return withoutOpenParen(plain.replace(/[.,;:]+$/g, ""));
  const kept = words.slice(0, maxWords);
  while (kept.length > 1 && DANGLING.test(kept[kept.length - 1].replace(/[.,;:]+$/g, ""))) {
    kept.pop();
  }
  return withoutOpenParen(kept.join(" ").replace(/[.,;:]+$/g, ""));
}

export function ageLean(row: {
  lean?: string;
  direction?: string;
  ageWeight?: number;
  cue?: { ageWeight?: number };
}): AgeLean | undefined {
  const named = leanWord(row.lean) ?? leanWord(row.direction);
  if (named) return named;
  const weight = typeof row.ageWeight === "number" ? row.ageWeight : row.cue?.ageWeight;
  if (typeof weight !== "number" || !Number.isFinite(weight)) return undefined;
  if (weight > 0) return "older";
  if (weight < 0) return "younger";
  return "neutral";
}

function leanWord(value: unknown): AgeLean | undefined {
  if (value === "older" || value === "younger" || value === "neutral") return value;
  return undefined;
}

function withoutName(label: string, name: string): string {
  const text = clean(label);
  if (!text || (name && text.toLowerCase() === name.toLowerCase())) return "";
  const prefix = `${name}:`;
  if (name && text.toLowerCase().startsWith(prefix.toLowerCase())) return text.slice(prefix.length).trim();
  return text;
}

function anchorOf(row: BodyRegionInput): { x: number; y: number } {
  const x = row.anchor?.x;
  const y = row.anchor?.y;
  if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) {
    return { x: clampPct(x), y: clampPct(y) };
  }
  return {
    x: clampPct(row.boundingBox.x + row.boundingBox.width / 2),
    y: clampPct(row.boundingBox.y + row.boundingBox.height / 2),
  };
}

/**
 * Notes that are not already the line under the photo.
 * A shortened on-photo label does not hide a longer note.
 */
export function extraBodyNotes(notes: string[], overlays: BodyRegionInput[]): string[] {
  // The short line under the photo. A longer explanation is a different line and stays.
  const shown = regionRows(overlays).flatMap((row) => (row.cue ? [foldLine(row.cue)] : []));
  const out: string[] = [];
  for (const note of notes) {
    const plain = plainExplanation(note);
    if (!plain) continue;
    const key = foldLine(plain);
    if (!key || shown.includes(key) || out.some((line) => foldLine(line) === key)) continue;
    out.push(plain);
  }
  return out;
}

function foldLine(value: string): string {
  return value.toLowerCase().replace(/[.!?]+$/g, "");
}

/**
 * When the read is a describe-once note, replace each dot's cue with that
 * trait's own observation. A trait the note does not mention keeps its name
 * and drops a cue that belonged to a different trait.
 */
export function withDescribeCues<T extends BodyRegionInput>(overlays: T[], source: string): T[] {
  const snippets = snippetsForTraits(source);
  if (snippets.length === 0) {
    return overlays.map((row) => ({
      ...row,
      ...(row.label ? { label: plain(row.label) } : {}),
      ...(row.shortCue ? { shortCue: plain(row.shortCue) } : {}),
      ...(row.detail ? { detail: plain(row.detail) } : {}),
    }));
  }
  const byId = new Map(snippets.map((item) => [item.id, item]));
  return overlays.map((row) => {
    const found = byId.get(row.featureId);
    const name = clean(row.name) || row.featureId;
    if (!found) return { ...row, label: name, shortCue: undefined, detail: undefined };
    return { ...row, label: `${name}: ${found.cue}`, shortCue: found.cue, detail: found.detail };
  });
}

function plain(value: string): string {
  return stripMarkdown(value).replace(/\s+/g, " ").trim();
}

export type MethodChipId = "neck" | "chest" | "belly" | "legs";

const METHOD_CHIP_IDS: MethodChipId[] = ["neck", "chest", "belly", "legs"];

/**
 * A finished chip word, not a clipped sentence. Each label is 1–3 words.
 * The first matching phrase wins. Nothing here slices the source text.
 */
const CHIP_PHRASES: { part: MethodChipId; test: RegExp; label: string }[] = [
  { part: "neck", test: /\b(thick|muscular|swollen|swelling)\b/i, label: "Thick" },
  { part: "neck", test: /\b(blend|blends|blending)\b/i, label: "Blends in" },
  { part: "neck", test: /\b(thin|slender|slight)\b/i, label: "Thin" },
  { part: "chest", test: /\b(deep|deeper|prominent|heavy|heavier|broad)\b/i, label: "Deep" },
  { part: "chest", test: /\b(slim|thin)\b/i, label: "Slim" },
  { part: "belly", test: /\bstraight\b|\blevel\b|\bno sag|\bnot sag/i, label: "Straight" },
  { part: "belly", test: /\btuck/i, label: "Tucked" },
  { part: "belly", test: /\bsag/i, label: "Sagging" },
  { part: "belly", test: /\bfull\b|\bas deep\b|\bnearly as deep\b/i, label: "Full" },
  { part: "belly", test: /\blean\b/i, label: "Lean" },
  { part: "legs", test: /\b(short|shorter)\b/i, label: "Short-looking" },
  { part: "legs", test: /\b(long|longer)\b/i, label: "Long-looking" },
  { part: "legs", test: /\b(proportion|equal)\b/i, label: "Proportional" },
];

export const CHIP_NOT_VISIBLE = "Not visible";

/** One complete finding for a method chip. Null when the sentence names no known cue. */
export function chipFinding(part: MethodChipId, text: string, visible?: boolean): string | null {
  if (visible === false || /\bnot visible\b|\bhidden\b|\bforeshortened\b/i.test(text)) return CHIP_NOT_VISIBLE;
  const phrase = CHIP_PHRASES.find((row) => row.part === part && row.test.test(text));
  return phrase?.label ?? null;
}

/** One to three words from the read, keyed to the four method parts. */
export function methodChipFindings(rows: { featureId: string; name?: string; cue?: string; visible?: boolean }[]): Partial<Record<MethodChipId, string>> {
  const out: Partial<Record<MethodChipId, string>> = {};
  for (const row of rows) {
    const number = methodPartNumber(row.featureId, row.name ?? "");
    if (!number) continue;
    const id = METHOD_CHIP_IDS[number - 1];
    if (!id || out[id]) continue;
    const finding = chipFinding(id, row.cue ?? "", row.visible);
    if (finding) out[id] = finding;
  }
  return out;
}

/** Neck 1, chest 2, belly 3, legs 4. Other parts stay unnumbered by this map. */
export function methodPartNumber(featureId: string, name = ""): 1 | 2 | 3 | 4 | null {
  const id = featureId.trim().toLowerCase();
  if (id === "neck" || id.includes("neck")) return 1;
  if (id === "chest" || id.includes("chest")) return 2;
  if (id === "belly" || id.includes("belly") || id.includes("flank") || id.includes("waist")) return 3;
  if (id === "legs" || id === "leg" || id.includes("leg")) return 4;
  const label = name.trim().toLowerCase();
  if (label.startsWith("neck")) return 1;
  if (label.startsWith("chest")) return 2;
  if (label.startsWith("belly") || label.startsWith("waist") || label.startsWith("flank")) return 3;
  if (label.startsWith("leg")) return 4;
  return null;
}

/**
 * Numbered rows. Neck, chest, belly, and legs keep 1–4 so the method chips
 * match the dots. Any other part takes the next free number.
 */
export function regionRows(overlays: BodyRegionInput[]): BodyRegionRow[] {
  const parts = overlays.map((row) => methodPartNumber(row.featureId, clean(row.name) || row.featureId));
  const used = new Set<number>(parts.filter((part): part is 1 | 2 | 3 | 4 => part != null));
  let next = 1;
  const numbers = parts.map((part) => {
    if (part != null) return part;
    while (used.has(next)) next += 1;
    const number = next;
    used.add(number);
    next += 1;
    return number;
  });
  return overlays.map((row, index) => {
    const name = clean(row.name) || row.featureId;
    const provided = row.shortCue ? shortCue(row.shortCue) : "";
    const source = plainExplanation(row.detail || withoutName(row.label ?? "", name));
    const cue = provided || shortCue(source);
    const detail = source || provided;
    const lean = ageLean(row);
    return {
      featureId: row.featureId,
      number: numbers[index] ?? index + 1,
      name,
      cue,
      detail,
      ...(lean ? { lean } : {}),
      anchor: anchorOf(row),
    };
  });
}

/** Optional fields from a server overlay. Missing fields stay missing so an old payload is unchanged. */
export function optionalOverlayFields(row: Record<string, unknown>): Partial<BodyFeatureOverlay> {
  const extra: Partial<BodyFeatureOverlay> = {};
  const detail = clean(row.detail);
  const cue = clean(row.shortCue);
  const lean = leanWord(row.lean) ?? leanWord(row.direction);
  const anchor = row.anchor;
  if (detail) extra.detail = detail;
  if (cue) extra.shortCue = cue;
  if (lean) extra.lean = lean;
  if (row.ageWeight != null && row.ageWeight !== "" && Number.isFinite(Number(row.ageWeight))) {
    extra.ageWeight = Number(row.ageWeight);
  }
  if (anchor && typeof anchor === "object") {
    const point = anchor as { x?: unknown; y?: unknown };
    const x = typeof point.x === "number" ? point.x : Number(point.x);
    const y = typeof point.y === "number" ? point.y : Number(point.y);
    if (Number.isFinite(x) && Number.isFinite(y)) extra.anchor = { x, y };
  }
  return extra;
}
