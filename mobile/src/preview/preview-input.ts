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

/** Read JSON from --read. Null when the page is using the built-in sample frame. */
export function previewRead(): PreviewRead | null {
  const raw = queryValue("read");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PreviewRead;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
