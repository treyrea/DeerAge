/**
 * Multi-photo combination. Stored walks only. No model call.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { emptyUsage } from "../cost.js";
import { createScanBudget } from "./budget.js";
import { defaultAgingConfig } from "./aging.js";
import { MULTI_PHOTO_COMBINE_ENABLED, combinePhotoReads, cuesFromNote, walksHeld, SCANS_PER_MULTI_READ, wordCount, type PhotoRead } from "./multi-photo.js";
import { combineWalks, resolveMultiPhotoAge } from "./multi-age.js";
import type { WalkResult } from "./pipeline.js";

test("combining stays off while the combiner code remains", () => {
  assert.equal(MULTI_PHOTO_COMBINE_ENABLED, false);
});

test("the server copy of the combiner matches shared/multi-photo.ts", () => {
  const shared = readFileSync(new URL("../../../shared/multi-photo.ts", import.meta.url), "utf8");
  const copy = readFileSync(new URL("./multi-photo.ts", import.meta.url), "utf8");
  assert.equal(copy.includes(shared), true);
  assert.equal(copy.includes("from \"../../shared/"), false);
});

function age(id: string, extra: Partial<PhotoRead>): PhotoRead {
  return {
    id,
    viewAngle: "BROADSIDE",
    headPosition: "UP",
    parts: { neck: "visible", chest: "visible", belly: "visible", legs: "visible" },
    low: 3.5,
    high: 4.5,
    ageLabel: "3.5–4.5",
    isRange: true,
    cues: [],
    ...extra,
  };
}

test("each cue comes from the photo that shows it, and a hidden cue is not counted", () => {
  const combined = combinePhotoReads([
    age("head-down", {
      headPosition: "DOWN_FEEDING",
      parts: { neck: "hidden", chest: "visible", belly: "hidden", legs: "hidden" },
      cues: [{ name: "chest", text: "Deep chest, lean waist" }, { name: "neck", text: "Thin, no swelling" }],
    }),
    age("side", {
      cues: [{ name: "neck", text: "Swollen, still distinct" }, { name: "legs", text: "Legs look long" }],
      parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "visible" },
    }),
  ]);
  const neck = combined.sources.find((row) => row.cue === "neck");
  const chest = combined.sources.find((row) => row.cue === "chest");
  const belly = combined.sources.find((row) => row.cue === "belly");
  const legs = combined.sources.find((row) => row.cue === "legs");
  assert.equal(neck?.photoId, "side");
  assert.equal(neck?.visible, true);
  assert.equal(chest?.photoId, "head-down");
  assert.equal(belly?.visible, false);
  assert.equal(belly?.label, "Belly · not visible");
  assert.equal(legs?.photoId, "side");
  assert.equal(combined.cues.some((cue) => cue.name === "belly" && cue.visible === false), true);
  assert.equal(combined.cues.some((cue) => cue.name === "neck" && cue.text === "Thin, no swelling"), false);
  for (const source of combined.sources) {
    const words = wordCount(source.label);
    assert.equal(words >= 2 && words <= 5, true, source.label);
  }
});

test("overlapping ranges eliminate to the shared year and never invent a percent", () => {
  const outcome = combineWalks({
    minimum: 4.5,
    walks: [
      walk({ low: 3.5, high: 4.5, label: "3.5–4.5", viewAngle: "BROADSIDE", headPosition: "UP", observations: "Deep chest, lean waist." }),
      walk({ low: 4.5, high: 5.5, label: "4.5–5.5+", viewAngle: "BROADSIDE", headPosition: "UP", observations: "Neck blends into shoulders." }),
    ],
  });
  assert.equal(outcome.kind, "age");
  if (outcome.kind !== "age") return;
  assert.equal(outcome.result.ageLabel, "4.5");
  assert.equal(outcome.result.isRange, false);
  assert.equal(outcome.result.overallConfidence, 0);
  assert.equal(outcome.result.confidence, 0);
  assert.equal(JSON.stringify(outcome.result).includes("%"), false);
  assert.equal(outcome.result.photoCount, 2);
});

test("ranges that do not overlap keep the clearest body instead of averaging", () => {
  const combined = combinePhotoReads([
    age("far", {
      low: 2.5,
      high: 3.5,
      ageLabel: "2.5–3.5",
      parts: { neck: "visible", chest: "visible", belly: "hidden", legs: "hidden" },
    }),
    age("side", {
      low: 4.5,
      high: 5.5,
      ageLabel: "4.5–5.5+",
      cues: [
        { name: "neck", text: "Blends into shoulders" },
        { name: "chest", text: "Waist as deep as chest" },
        { name: "belly", text: "Full, no sag" },
      ],
    }),
  ]);
  assert.equal(combined.keptPhotoId, "side");
  assert.equal(combined.age?.label, "4.5–5.5+");
  assert.equal(combined.age?.low, 4.5);
});

test("a fourth photo is ignored and the read is still one scan", () => {
  const combined = combinePhotoReads([
    age("a", { low: 3.5, high: 3.5 }),
    age("b", { low: 3.5, high: 3.5 }),
    age("c", { low: 3.5, high: 3.5 }),
    age("d", { low: 5.5, high: 5.5 }),
  ]);
  assert.equal(combined.photoCount, 3);
  assert.equal(combined.age?.label, "3.5");
  assert.equal(walksHeld(1), 1);
  assert.equal(walksHeld(3), 3);
  assert.equal(walksHeld(4), 3);
  assert.equal(SCANS_PER_MULTI_READ, 1);
});

test("notes become one cue per named part", () => {
  const cues = cuesFromNote("The neck is swollen, still distinct. Legs look long.");
  assert.deepEqual(cues.map((cue) => cue.name), ["neck", "legs"]);
});

test("resolveMultiPhotoAge uses the stub walker and does not ask for a key", async () => {
  const previous = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const seen: string[] = [];
  const outcome = await resolveMultiPhotoAge({
    images: ["aaa", "bbb"],
    usage: emptyUsage(),
    minimum: 4.5,
    aging: defaultAgingConfig(),
    budget: createScanBudget(20_000),
    readWalk: async (image) => {
      seen.push(image);
      return walk({
        low: 4.5,
        high: 4.5,
        label: "4.5",
        isRange: false,
        viewAngle: "BROADSIDE",
        headPosition: "UP",
        observations: "Deep chest.",
      });
    },
  });
  if (previous === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previous;
  assert.deepEqual(seen, ["aaa", "bbb"]);
  assert.equal(outcome.kind, "age");
  if (outcome.kind === "age") assert.equal(outcome.result.ageLabel, "4.5");
});

function walk(extra: Partial<Extract<WalkResult, { kind: "age" }>>): WalkResult {
  return {
    kind: "age",
    label: "3.5–4.5",
    low: 3.5,
    high: 4.5,
    isRange: true,
    hunterCue: "",
    reason: "Deep chest.",
    viewAngle: "BROADSIDE",
    headPosition: "UP",
    parts: { neck: "visible", chest: "visible", belly: "visible", legs: "visible" },
    ...extra,
  };
}
