/**
 * Photo URL and read JSON for the confidence preview.
 * Both arrive on the page query. The photo file is never imported, so a
 * known-age picture served for a screenshot stays out of the app bundle.
 */

export type PreviewFinding = {
  part: string;
  text?: string;
  x?: number;
  y?: number;
  visible?: boolean;
};

export type PreviewCue = {
  name?: string | null;
  featureId?: string | null;
  text?: string | null;
  lean?: string | null;
  visible?: boolean | null;
};

export type PreviewRead = {
  age?: string;
  call?: string;
  sure?: number;
  isRange?: boolean;
  freeRetake?: boolean;
  photoSize?: { width: number; height: number };
  pose?: { viewAngle?: string | null; headPosition?: string | null };
  findings?: PreviewFinding[];
  cues?: PreviewCue[];
  rack?: {
    min?: number;
    max?: number;
    score?: number;
    quality?: "excellent" | "good" | "fair" | "poor";
    angle?: "straight_on" | "angled" | "poor";
  };
};

function queryValue(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

/** Photo URL from --photo. Falls back to the bundled sample only when none was passed. */
export function previewPhoto(fallback: string): string {
  return queryValue("photo") || fallback;
}

/** Extra angles passed as photo2 and photo3. */
export function previewAlbum(fallback: string): string[] {
  const first = previewPhoto(fallback);
  const extras = ["photo2", "photo3"].map(queryValue).filter((value): value is string => Boolean(value));
  return [first, ...extras];
}

type FixtureCue = {
  id?: string;
  label?: string;
  finding?: string;
  lean?: string;
  visible?: boolean;
  x?: number;
  y?: number;
};

type FixtureFile = {
  read?: {
    ageLabel?: string;
    isRange?: boolean;
    verdict?: string;
    percentSure?: number | null;
  } | null;
  pose?: { viewAngle?: string | null; headPosition?: string | null };
  cues?: FixtureCue[];
  rack?: {
    min?: number | null;
    max?: number | null;
    engineRead?: { grossScore?: number };
  } | null;
};

function percentOf(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return value <= 1 ? value * 100 : value;
}

/** A fixture file uses read.ageLabel and cue findings. A hand read is already flat. */
export function normalizePreviewRead(raw: unknown): PreviewRead | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as FixtureFile & { age?: string; photoSize?: number[] };
  const nested = row.read;
  if (row.rack && "engineRead" in row.rack && (!nested || typeof nested !== "object" || !("ageLabel" in nested))) {
    const rack = row.rack;
    return {
      pose: row.pose,
      rack: {
        min: typeof rack.min === "number" ? rack.min : undefined,
        max: typeof rack.max === "number" ? rack.max : undefined,
        score: rack.engineRead?.grossScore,
      },
    };
  }
  if (nested && typeof nested === "object" && "ageLabel" in nested) {
    const cues = Array.isArray(row.cues) ? row.cues : [];
    const pose = row.pose;
    const rack = row.rack;
    return {
      age: nested.ageLabel,
      call: nested.verdict,
      sure: typeof nested.percentSure === "number" ? nested.percentSure : undefined,
      isRange: nested.isRange,
      pose,
      findings: cues.map((cue) => ({
        part: cue.id ?? cue.label ?? "",
        text: cue.finding,
        x: percentOf(cue.x),
        y: percentOf(cue.y),
        visible: cue.visible !== false,
      })),
      cues: cues.map((cue) => ({
        name: cue.label ?? cue.id,
        featureId: cue.id,
        text: cue.finding,
        lean: cue.lean,
        visible: cue.visible,
      })),
      photoSize: Array.isArray(row.photoSize) && row.photoSize.length >= 2
        ? { width: Number(row.photoSize[0]), height: Number(row.photoSize[1]) }
        : undefined,
      rack: rack ? {
        min: typeof rack.min === "number" ? rack.min : undefined,
        max: typeof rack.max === "number" ? rack.max : undefined,
        score: rack.engineRead?.grossScore,
      } : undefined,
    };
  }
  return raw as PreviewRead;
}

/** Read JSON from the page, or from a script the preview command writes beside it. */
export function previewRead(): PreviewRead | null {
  const injected = (globalThis as { __CONFIDENCE_READ__?: unknown }).__CONFIDENCE_READ__;
  if (injected) return normalizePreviewRead(injected);
  const raw = queryValue("read");
  if (!raw) return null;
  try {
    return normalizePreviewRead(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function previewCoachOpen(): boolean {
  return queryValue("coach") === "open";
}

export function previewReadUrl(): string | null {
  return queryValue("readUrl");
}
