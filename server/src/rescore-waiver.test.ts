import assert from "node:assert/strict";
import test from "node:test";
import { setKvForTests, type Kv } from "./kv.js";
import {
  claimFollowUpWaiver,
  fingerprintsCover,
  FOLLOW_UP_TTL_MS,
  releaseFollowUpWaiver,
  saveFollowUpTicket,
} from "./rescore-waiver.js";

const SAME = "0123456789abcdef";
const CLOSE = "0123456789abcdee";
const OTHER = "ffffffffffffffff";
const JOB = "job_abcdef0123456789";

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

test("one follow-up of the same photo is free, and a second one is not", async () => {
  setKvForTests(memoryKv());
  try {
    await saveFollowUpTicket({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME] });
    const first = await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [CLOSE] });
    const second = await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME] });
    assert.equal(first, true);
    assert.equal(second, false);
    await releaseFollowUpWaiver(JOB);
    const again = await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME] });
    assert.equal(again, true);
  } finally {
    setKvForTests(null);
  }
});

test("another hunter, a different photo, a late try, or a missing ticket still charges", async () => {
  setKvForTests(memoryKv());
  const now = 1_700_000_000_000;
  try {
    await saveFollowUpTicket({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME], now });
    assert.equal(await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-2", imageHashes: [SAME], now: now + 1000 }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [OTHER], now: now + 1000 }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME, OTHER], now: now + 1000 }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME], now: now + FOLLOW_UP_TTL_MS }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: "job_missing00000000", appUserId: "hunter-1", imageHashes: [SAME], now: now + 1000 }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: "not-a-job", appUserId: "hunter-1", imageHashes: [SAME], now: now + 1000 }), false);
    assert.equal(await claimFollowUpWaiver({ jobId: JOB, appUserId: "hunter-1", imageHashes: [SAME], now: now + 1000 }), true);
  } finally {
    setKvForTests(null);
  }
});

test("a follow-up photo has to resemble the original", () => {
  assert.equal(fingerprintsCover([SAME], [CLOSE]), true);
  assert.equal(fingerprintsCover([SAME], [OTHER]), false);
  assert.equal(fingerprintsCover([SAME], [SAME, OTHER]), false);
  assert.equal(fingerprintsCover([], [SAME]), false);
});
