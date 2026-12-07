import assert from "node:assert/strict";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import {
  claimRetakePass,
  nextFreeCharge,
  qualifiesForFreeRetake,
  releaseRetakePass,
  RETAKE_PASS_MS,
  saveRetakePass,
} from "./retake-pass.js";

function memoryKv(): Kv {
  const strings = new Map<string, string>();
  return {
    async command(args) {
      const [opRaw, keyRaw, value] = args;
      const op = String(opRaw).toUpperCase();
      const key = String(keyRaw ?? "");
      if (op === "GET") return strings.get(key) ?? null;
      if (op === "SET") {
        const nx = args.slice(3).some((part) => String(part).toUpperCase() === "NX");
        if (nx && strings.has(key)) return null;
        strings.set(key, String(value ?? ""));
        return "OK";
      }
      if (op === "DEL") {
        strings.delete(key);
        return 1;
      }
      return null;
    },
    async pipeline() {
      return [];
    },
  };
}

const age = (extra: Record<string, unknown>) => ({ ageYears: 3.5, ageClass: "3.5", ...extra });

test("a weak pose or a wide range qualifies, a percent does not", () => {
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "QUARTERING", confidence: 80 })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "HEAD_ON", overallConfidence: 0 })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "QUARTERING", ageClass: "3.5–4.5", overallConfidence: null })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "QUARTERING", ageLabel: "3.5-4.5" })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", ageLabel: "2.5–3.5", overallConfidence: null })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", isRange: true, overallConfidence: 0 })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", headPosition: "DOWN_FEEDING", confidence: null })), true);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", confidence: 42 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "SIDEWAYS", confidence: 42 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", confidence: 80 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", confidence: 51 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", confidence: 0 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "BROADSIDE", overallConfidence: null })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "SIDEWAYS", confidence: 80 })), false);
  assert.equal(qualifiesForFreeRetake(age({ viewAngle: "CANT_TELL", headPosition: "UP" })), false);
  assert.equal(qualifiesForFreeRetake({ viewAngle: "QUARTERING" }), false);
  assert.equal(qualifiesForFreeRetake(null), false);
});

test("a credit is spent before a free retake, and the pass skips a used-up free quota", () => {
  assert.equal(nextFreeCharge({ spentCredit: true, claimedRetake: true, freeUsesRemaining: 2 }), "credit");
  assert.equal(nextFreeCharge({ spentCredit: false, claimedRetake: true, freeUsesRemaining: 0 }), "retake");
  assert.equal(nextFreeCharge({ spentCredit: false, claimedRetake: true, freeUsesRemaining: 2 }), "retake");
  assert.equal(nextFreeCharge({ spentCredit: false, claimedRetake: false, freeUsesRemaining: 0 }), "quota");
  assert.equal(nextFreeCharge({ spentCredit: false, claimedRetake: false, freeUsesRemaining: 2 }), "free");
});

test("one pass works once inside 10 minutes, and a rejection gives it back", async () => {
  setKvForTests(memoryKv());
  const start = 1_700_000_000_000;
  await saveRetakePass("hunter-1", start);
  assert.equal(await claimRetakePass("hunter-1", start + 1000), true);
  assert.equal(await claimRetakePass("hunter-1", start + 2000), false);
  await releaseRetakePass("hunter-1", start + 3000);
  assert.equal(await claimRetakePass("hunter-1", start + 4000), true);
  await saveRetakePass("hunter-2", start);
  assert.equal(await claimRetakePass("hunter-2", start + RETAKE_PASS_MS + 1), false);
  assert.equal(await claimRetakePass("other", start + 1000), false);
  setKvForTests(null);
});
