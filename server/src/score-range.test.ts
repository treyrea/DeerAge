import assert from "node:assert/strict";
import test from "node:test";
import { RANGE_PCT_GOOD, RANGE_PCT_ROUGH, angleGateFrom, inchBand } from "./score-range.js";
import { scoreFrom } from "./score-pipeline.js";

test("a good or unknown angle is a symmetric band from RANGE_PCT_GOOD", () => {
  assert.equal(RANGE_PCT_GOOD, 0.12);
  assert.equal(RANGE_PCT_ROUGH, 0.2);
  const band = inchBand(195, "good");
  assert.deepEqual(band, {
    low: Math.round(195 * (1 - RANGE_PCT_GOOD)),
    high: Math.round(195 * (1 + RANGE_PCT_GOOD)),
  });
  assert.deepEqual(band, { low: 172, high: 218 });
  assert.equal(195 - band.low, band.high - 195);
  assert.deepEqual(angleGateFrom(undefined), { quality: "good", reason: null });
  assert.deepEqual(angleGateFrom({}), { quality: "good", reason: null });
  assert.deepEqual(angleGateFrom({ view: {} }), { quality: "good", reason: null });
  assert.equal(angleGateFrom({ view: { angle: "head_on", beams: "both" } }).quality, "good");
  assert.equal(angleGateFrom({ view: { angle: "quartering_toward" } }).quality, "good");
  assert.equal(angleGateFrom({ view: { angle: "broadside_right", beams: "both" } }).quality, "good");
  assert.equal(angleGateFrom({ view: { angle: "not_a_real_angle" } }).quality, "good");
});

test("overhead, rear, a hidden beam, a beam on the lens, and a side-lying buck are poor", () => {
  assert.equal(angleGateFrom({ view: { angle: "overhead" } }).quality, "poor");
  assert.equal(angleGateFrom({ view: { angle: "top-down" } }).quality, "poor");
  assert.match(angleGateFrom({ view: { angle: "rear" } }).reason ?? "", /away/);
  assert.match(angleGateFrom({ view: { angle: "broadside_left", beams: "one" } }).reason ?? "", /hidden/);
  assert.match(angleGateFrom({ view: { angle: "head_on", beams: "end" } }).reason ?? "", /camera/);
  assert.match(angleGateFrom({ view: { angle: "broadside_left", lying: true } }).reason ?? "", /lying/);
  const rough = inchBand(195, "poor");
  assert.deepEqual(rough, {
    low: Math.round(195 * (1 - RANGE_PCT_ROUGH)),
    high: Math.round(195 * (1 + RANGE_PCT_ROUGH)),
  });
  assert.deepEqual(rough, { low: 156, high: 234 });
  assert.equal(195 - rough.low, rough.high - 195);
});

test("scoreFrom keeps the gross and widens only a poor angle", () => {
  const good = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":18,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}},"view":{"angle":"head_on","beams":"both"}}`, false);
  assert.ok(good && typeof good === "object");
  assert.equal(good.grossScore, 195);
  assert.deepEqual(good.scoreRange, { low: 172, high: 218 });
  assert.equal(good.angleQuality, "good");
  assert.equal("angleReason" in good, false);

  const poor = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":18,"beams":{"left":24,"right":0},"tines":{"left":{"g1":6},"right":{}},"mass":{"left":{"h1":4},"right":{}},"view":{"angle":"overhead","beams":"both"}}`, false);
  assert.ok(poor && typeof poor === "object");
  assert.equal(poor.grossScore, 195);
  assert.deepEqual(poor.scoreRange, { low: 156, high: 234 });
  assert.equal(poor.angleQuality, "poor");
  assert.equal(typeof poor.angleReason, "string");

  const old = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":16,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}}}`, false);
  assert.ok(old && typeof old === "object");
  assert.equal(old.angleQuality, "good");
  assert.deepEqual(old.scoreRange, { low: 172, high: 218 });
});
