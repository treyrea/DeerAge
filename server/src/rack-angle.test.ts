import assert from "node:assert/strict";
import test from "node:test";
import { modelFor, type ModelCall } from "./gateway.js";
import { scorePromptPlain } from "./prompts.js";
import {
  RACK_ANGLE_EFFORT,
  RACK_ANGLE_MAX_TOKENS,
  RACK_ANGLE_PROMPT,
  RACK_ANGLE_ROLE,
  RACK_ANGLE_TIMEOUT_MS,
  qualityFromAngleText,
  readRackAngle,
} from "./rack-angle.js";
import { runScoreCall, setRackAngleCallerForTests, setScoreCallerForTests } from "./score-pipeline.js";

const GROSS = `FINAL {"deer_present":"YES","gross":195,"spread":18,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}}}`;

function reply(text: string, usd = 0.01): ModelCall {
  return { role: "fast", model: "openai/gpt-5.6-sol", text, usd, ms: 20, promptTokens: 8, completionTokens: 6 };
}

test("the score prompt is main's text, with no angle question", () => {
  const prompt = scorePromptPlain();
  assert.equal(prompt.includes("view.angle"), false);
  assert.equal(prompt.includes("Also set"), false);
  assert.match(prompt, /FINAL \{"deer_present":"YES","gross":150,"spread":16,"beams":\{"left":22,"right":21\},"tines":\{"left":\{"g1":4,"g2":8\},"right":\{"g1":4,"g2":8\}\},"mass":\{"left":\{"h1":4\},"right":\{"h1":4\}\}\}$/);
});

test("the angle check uses the fast model, low reasoning, a 12s cap, and a small reply", () => {
  assert.equal(RACK_ANGLE_ROLE, "fast");
  assert.equal(RACK_ANGLE_EFFORT, "low");
  assert.equal(RACK_ANGLE_TIMEOUT_MS, 12_000);
  assert.equal(RACK_ANGLE_MAX_TOKENS, 512);
  assert.equal(RACK_ANGLE_PROMPT.endsWith('Reply with JSON only: {"angle":"eye-level"|"quartering"|"overhead"|"side-lying"}'), true);
  assert.match(RACK_ANGLE_PROMPT, /side-lying: the deer is on its side with one antler hidden or blocked\./);
  assert.match(RACK_ANGLE_PROMPT, /both antlers visible at eye level is not side-lying/);
  const saved = process.env.FAST_MODEL;
  delete process.env.FAST_MODEL;
  try {
    assert.equal(modelFor("fast"), "openai/gpt-5.6-sol");
  } finally {
    if (saved === undefined) delete process.env.FAST_MODEL;
    else process.env.FAST_MODEL = saved;
  }
});

test("overhead and side-lying are poor, other reads are good, and a bad reply is unknown", () => {
  assert.equal(qualityFromAngleText('{"angle":"overhead"}').quality, "poor");
  assert.equal(qualityFromAngleText('{"angle":"side-lying"}').quality, "poor");
  assert.match(qualityFromAngleText('{"angle":"side-lying"}').reason ?? "", /lying/);
  assert.equal(qualityFromAngleText('{"angle":"eye-level"}').quality, "good");
  assert.equal(qualityFromAngleText('{"angle":"quartering"}').quality, "good");
  assert.equal(qualityFromAngleText('{"angle":"somewhere"}').quality, "good");
  assert.equal(qualityFromAngleText("").quality, "unknown");
  assert.equal(qualityFromAngleText("no json here").quality, "unknown");
});

test("a failed or hung angle check is unknown and returns inside its timeout", async () => {
  const failed = await readRackAngle("img", async () => {
    throw new Error("402");
  });
  assert.equal(failed.quality, "unknown");
  assert.equal(failed.cost, null);

  const started = Date.now();
  const hung = await readRackAngle("img", () => new Promise(() => {}), 40);
  assert.equal(hung.quality, "unknown");
  assert.ok(Date.now() - started < 400);
});

test("the angle check runs beside the score and only a poor angle widens the band", async () => {
  let scoreStarted = 0;
  let angleStarted = 0;
  setScoreCallerForTests(async () => {
    scoreStarted = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 40));
    return { role: "score", model: "score-model", text: GROSS, usd: 0.2, ms: 40, promptTokens: 10, completionTokens: 10 };
  });
  setRackAngleCallerForTests(async (prompt) => {
    angleStarted = Date.now();
    assert.equal(prompt, RACK_ANGLE_PROMPT);
    await new Promise((resolve) => setTimeout(resolve, 40));
    return reply('{"angle":"overhead"}');
  });
  try {
    const poor = await runScoreCall(["jpeg"]);
    assert.ok(Math.abs(scoreStarted - angleStarted) < 100);
    assert.equal(poor.result?.grossScore, 195);
    assert.equal(poor.result?.angleQuality, "poor");
    assert.deepEqual(poor.result?.scoreRange, { low: 156, high: 234 });
    assert.equal(poor.costs.length, 2);
    assert.equal(poor.costs[1]?.role, "fast");

    setRackAngleCallerForTests(async () => reply('{"angle":"eye-level"}'));
    const good = await runScoreCall(["jpeg"]);
    assert.equal(good.result?.angleQuality, "good");
    assert.deepEqual(good.result?.scoreRange, { low: 183, high: 222 });

    setRackAngleCallerForTests(async () => null);
    const missed = await runScoreCall(["jpeg"]);
    assert.equal(missed.result?.angleQuality, "unknown");
    assert.deepEqual(missed.result?.scoreRange, { low: 183, high: 222 });
    assert.equal(missed.costs.length, 1);
  } finally {
    setScoreCallerForTests(null);
    setRackAngleCallerForTests(null);
  }
});
