import assert from "node:assert/strict";
import test from "node:test";
import { RANGE_HIGH_PCT, RANGE_LOW_PCT, RANGE_PCT_ROUGH, angleGateFrom, inchBand } from "./score-range.js";
import { scoreFrom } from "./score-pipeline.js";

test("a good or unknown angle is -6% / +14%", () => {
  assert.equal(RANGE_LOW_PCT, 0.06);
  assert.equal(RANGE_HIGH_PCT, 0.14);
  assert.equal(RANGE_PCT_ROUGH, 0.2);
  const band = inchBand(195, "good");
  assert.deepEqual(band, {
    low: Math.round(195 * (1 - RANGE_LOW_PCT)),
    high: Math.round(195 * (1 + RANGE_HIGH_PCT)),
  });
  assert.deepEqual(band, { low: 183, high: 222 });
  assert.deepEqual(angleGateFrom(undefined), { quality: "good", reason: null });
  assert.deepEqual(angleGateFrom({}), { quality: "good", reason: null });
  assert.deepEqual(angleGateFrom({ view: {} }), { quality: "good", reason: null });
  assert.equal(angleGateFrom({ view: { angle: "eye-level" } }).quality, "good");
  assert.equal(angleGateFrom({ view: { angle: "quartering" } }).quality, "good");
  assert.equal(angleGateFrom({ view: { angle: "not_a_real_angle" } }).quality, "good");
});

test("overhead and side-lying are poor, and the rough band stays ±20%", () => {
  assert.equal(angleGateFrom({ view: { angle: "overhead" } }).quality, "poor");
  assert.equal(angleGateFrom({ view: { angle: "top-down" } }).quality, "poor");
  assert.match(angleGateFrom({ view: { angle: "side-lying" } }).reason ?? "", /lying/);
  const rough = inchBand(195, "poor");
  assert.deepEqual(rough, {
    low: Math.round(195 * (1 - RANGE_PCT_ROUGH)),
    high: Math.round(195 * (1 + RANGE_PCT_ROUGH)),
  });
  assert.deepEqual(rough, { low: 156, high: 234 });
  assert.equal(195 - rough.low, rough.high - 195);
});

test("scoreFrom keeps the gross and widens only a poor angle", () => {
  const good = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":18,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}},"view":{"angle":"eye-level"}}`, false);
  assert.ok(good && typeof good === "object");
  assert.equal(good.grossScore, 195);
  assert.deepEqual(good.scoreRange, { low: 183, high: 222 });
  assert.equal(good.angleQuality, "good");
  assert.equal("angleReason" in good, false);
  assert.equal("pointCount" in good, false);

  const poor = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":18,"beams":{"left":24,"right":0},"tines":{"left":{"g1":6},"right":{}},"mass":{"left":{"h1":4},"right":{}},"view":{"angle":"overhead"}}`, false);
  assert.ok(poor && typeof poor === "object");
  assert.equal(poor.grossScore, 195);
  assert.deepEqual(poor.scoreRange, { low: 156, high: 234 });
  assert.equal(poor.angleQuality, "poor");
  assert.equal(typeof poor.angleReason, "string");

  const old = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":16,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}}}`, false);
  assert.ok(old && typeof old === "object");
  assert.equal(old.angleQuality, "good");
  assert.deepEqual(old.scoreRange, { low: 183, high: 222 });
  assert.equal("pointCount" in old, false);
});
