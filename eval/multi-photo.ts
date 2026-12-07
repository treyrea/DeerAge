/**
 * Paid accuracy entry for a multi-photo read.
 *
 * Dry run combines stored reads. It does not call a model:
 *
 *   node --experimental-strip-types eval/multi-photo.ts
 *
 * Live run, after the proxy is up. This spends Gemini calls. Unit tests never take this path.
 *
 *   DEERAGE_EVAL_TOKEN=... PROXY_URL=http://localhost:3000 \
 *     node --experimental-strip-types eval/multi-photo.ts --live --photos a.jpg --photos b.jpg
 */

import { readFileSync } from "node:fs";
import { combinePhotoReads, cuesFromNote, type PhotoRead } from "../shared/multi-photo.ts";

const STORED: PhotoRead[] = [
  {
    id: "0",
    viewAngle: "BROADSIDE",
    headPosition: "DOWN_FEEDING",
    parts: { neck: "hidden", chest: "visible", belly: "visible", legs: "visible" },
    low: 3.5,
    high: 4.5,
    ageLabel: "3.5–4.5",
    isRange: true,
    hunterCue: "A deeper chest would age it up.",
    reason: "Deep chest, lean waist.",
    cues: cuesFromNote("Swollen, still distinct neck. Deep chest, lean waist."),
  },
  {
    id: "1",
    viewAngle: "BROADSIDE",
    headPosition: "UP",
    parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "hidden" },
    low: 3.5,
    high: 4.5,
    ageLabel: "3.5–4.5",
    isRange: true,
    hunterCue: "",
    reason: "Swollen, still distinct.",
    cues: cuesFromNote("The neck is swollen, still distinct."),
  },
];

function arg(name: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === name && process.argv[i + 1]) values.push(process.argv[i + 1]);
  }
  return values;
}

async function live(photos: string[]): Promise<void> {
  const token = process.env.DEERAGE_EVAL_TOKEN?.trim() ?? "";
  const proxy = (process.env.PROXY_URL ?? "http://localhost:3000").replace(/\/$/, "");
  if (!token) {
    console.error("Set DEERAGE_EVAL_TOKEN and PROXY_URL. This path calls the model.");
    process.exit(1);
  }
  if (photos.length < 2 || photos.length > 3) {
    console.error("Pass 2 or 3 --photos files.");
    process.exit(1);
  }
  const images = photos.map((file) => readFileSync(file).toString("base64"));
  const response = await fetch(`${proxy}/api/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-deerage-eval-token": token,
    },
    body: JSON.stringify({
      mode: "age",
      appUserId: "eval-multi-photo",
      appVersion: "1.0.12",
      images,
      minimumShooterAge: 4.5,
    }),
  });
  const body = await response.json() as { result?: { ageLabel?: string; photoCount?: number; cueSources?: unknown } };
  console.log(JSON.stringify({
    status: response.status,
    ageLabel: body.result?.ageLabel,
    photoCount: body.result?.photoCount,
    cueSources: body.result?.cueSources,
  }, null, 2));
}

async function main(): Promise<void> {
  if (process.argv.includes("--live")) {
    await live(arg("--photos"));
    return;
  }
  const combined = combinePhotoReads(STORED);
  console.log(JSON.stringify({
    ageLabel: combined.age?.label ?? null,
    photoCount: combined.photoCount,
    cueSources: combined.sources,
    keptPhotoId: combined.keptPhotoId,
  }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
