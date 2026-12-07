/**
 * A named buck and the reads saved to him. All of this stays on the phone.
 * Saving or adding a photo does not spend a scan.
 */

import { callForRange, combinePhotoReads, classStep, type CueId, type FieldCallName, type PartFlag, type PhotoCue, type PhotoRead } from "../../../shared/multi-photo";

export type StoredRead = {
  ageLabel: string;
  isRange: boolean;
  low: number;
  high: number;
  viewAngle?: string | null;
  headPosition?: string | null;
  parts?: Partial<Record<CueId, PartFlag | null>> | null;
  cues: PhotoCue[];
  hunterCue?: string | null;
  reason?: string | null;
};

export type Sighting = {
  id: string;
  uris: string[];
  seenAt: number;
  read: StoredRead | null;
};

export type Buck = {
  id: string;
  name: string;
  createdAt: number;
  sightings: Sighting[];
};

export function cleanBuckName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 40);
}

export function buckPhoto(sighting: Sighting): string {
  return sighting.uris[sighting.uris.length - 1] ?? "";
}

/** The latest sighting's photo. That is the buck as last seen. */
export function heroUri(buck: Buck): string {
  const latest = [...buck.sightings].sort((a, b) => b.seenAt - a.seenAt)[0];
  return latest ? buckPhoto(latest) : "";
}

/** The picture that belongs to the current age. An un-aged photo does not replace it. */
export function agedHero(buck: Buck): string {
  const aged = [...buck.sightings].filter((sighting) => sighting.read).sort((a, b) => b.seenAt - a.seenAt);
  if (aged[0]) return buckPhoto(aged[0]);
  return heroUri(buck);
}

export function lastSeenAt(buck: Buck): number | null {
  if (buck.sightings.length === 0) return null;
  return Math.max(...buck.sightings.map((sighting) => sighting.seenAt));
}

export function shortDate(seenAt: number, now = new Date()): string {
  const date = new Date(seenAt);
  const month = date.toLocaleString("en-US", { month: "short" });
  return date.getFullYear() === now.getFullYear() ? `${month} ${date.getDate()}` : `${month} ${date.getFullYear()}`;
}

export function lastSeenLabel(seenAt: number | null, now = new Date()): string {
  if (seenAt == null) return "Not seen yet";
  return `Seen ${shortDate(seenAt, now)}`;
}

function asRead(sighting: Sighting): PhotoRead | null {
  if (!sighting.read) return null;
  const read = sighting.read;
  return {
    id: sighting.id,
    viewAngle: read.viewAngle,
    headPosition: read.headPosition,
    parts: read.parts,
    cues: read.cues,
    low: read.low,
    high: read.high,
    ageLabel: read.ageLabel,
    isRange: read.isRange,
    hunterCue: read.hunterCue,
    reason: read.reason,
  };
}

export type TrailMark = {
  id: string;
  label: string;
  date: string;
  current: boolean;
};

export type BuckPhoto = {
  id: string;
  uri: string;
  dateLabel: string;
  aged: boolean;
  /** Age from this photo's read. Absent when the photo has not been aged. */
  ageLabel?: string;
};

export type BuckGlance = {
  hero: string;
  ageLabel: string;
  call: FieldCallName | null;
  /** SHOOTER, LET WALK, or BORDERLINE. */
  callLabel: string;
  minimumLabel: string;
  lastSeen: string;
  trail: TrailMark[];
  photos: BuckPhoto[];
  unaged: number;
};

export function buckGlance(buck: Buck, minimum: number, now = new Date()): BuckGlance {
  const ordered = [...buck.sightings].sort((a, b) => a.seenAt - b.seenAt);
  const reads = ordered.map(asRead).filter((read): read is PhotoRead => read != null);
  const combined = combinePhotoReads(reads);
  const age = combined.age;
  const call = age ? callForRange(age.low, age.high, minimum) : null;
  const newestFirst = [...buck.sightings].sort((a, b) => b.seenAt - a.seenAt);
  const trail = newestFirst.filter((sighting) => sighting.read).map((sighting) => ({
    id: sighting.id,
    label: sighting.read?.ageLabel || "Read",
    date: shortDate(sighting.seenAt, now),
    current: false,
  }));
  if (trail.length > 0) trail[0].current = true;
  const photos = newestFirst.map((sighting) => ({
      id: sighting.id,
      uri: buckPhoto(sighting),
      dateLabel: shortDate(sighting.seenAt, now),
      aged: sighting.read != null,
      ...(sighting.read?.ageLabel ? { ageLabel: sighting.read.ageLabel } : {}),
    }));
  return {
    hero: agedHero(buck),
    ageLabel: age?.label ?? "",
    call,
    callLabel: call ?? "No read yet",
    minimumLabel: minimumWord(minimum),
    lastSeen: lastSeenLabel(lastSeenAt(buck), now),
    trail: trail.slice(0, 4),
    photos,
    unaged: photos.filter((photo) => !photo.aged).length,
  };
}

export function minimumWord(minimum: number): string {
  const step = classStep(minimum);
  const text = step >= 6.5 ? "6.5+" : step.toFixed(1);
  return `Min ${text}`;
}

export function addSighting(buck: Buck, sighting: Sighting): Buck {
  return { ...buck, sightings: [...buck.sightings, sighting] };
}
