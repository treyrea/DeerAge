import assert from "node:assert/strict";
import test from "node:test";
import { pointCountFrom, readRackAngle } from "./point-count.js";
import { scoreFrom } from "./score-pipeline.js";

test("angle words map onto the six views", () => {
  assert.equal(readRackAngle("broadside_left"), "broadside_left");
  assert.equal(readRackAngle("head-on"), "head_on");
  assert.equal(readRackAngle("quartering away"), "quartering_away");
  assert.equal(readRackAngle("tree stand"), "overhead");
  assert.equal(readRackAngle("rear"), "rear");
  assert.equal(readRackAngle("nope"), null);
});

test("a broadside with 6 points seen is 10–12, far side hidden", () => {
  const count = pointCountFrom({
    view: { angle: "broadside_left", near: "left", velvet: false, cropped: false, brush: false },
    seen: { left: 6, right: 6 },
  });
  assert.ok(count);
  assert.equal(count.left, "clear");
  assert.equal(count.right, "hidden");
  assert.equal(count.seen, 6);
  assert.deepEqual(count.range, { min: 10, max: 12 });
  assert.equal(count.note, "Broadside view: far side estimated.");
});

test("quartering and a blocked broadside stay 2 wide and the note says what is hidden", () => {
  const quarter = pointCountFrom({
    view: { angle: "quartering_toward", near: "left" },
    seen: { left: 6, right: 5 },
  });
  assert.deepEqual(quarter?.range, { min: 10, max: 12 });
  assert.equal(quarter?.left, "partial");
  assert.equal(quarter?.right, "hidden");
  assert.equal(quarter?.note, "Quartering view: one side is partly hidden.");

  const blocked = pointCountFrom({
    view: { angle: "broadside_right", near: "right", brush: true, cropped: true },
    seen: { left: 6, right: 6 },
  });
  assert.equal(blocked?.right, "partial");
  assert.equal(blocked?.left, "hidden");
  assert.deepEqual(blocked?.range, { min: 10, max: 12 });
  assert.ok(blocked && blocked.range && blocked.range.max - blocked.range.min <= 2);
  assert.equal(blocked?.note, "Part of the rack is out of the frame.");
});

test("head-on and overhead keep a split count, rear leaves room for brow tines", () => {
  const front = pointCountFrom({
    view: { angle: "head_on" },
    seen: { left: 6, right: 6 },
  });
  assert.equal(front?.range, null);
  assert.equal(front?.left, "clear");
  assert.equal(front?.right, "clear");
  assert.equal(front?.seen, 12);
  assert.equal(front?.note, "Head-on view: tine lengths estimated.");

  const above = pointCountFrom({
    view: { angle: "overhead" },
    seen: { left: 5, right: 5 },
  });
  assert.equal(above?.range, null);
  assert.equal(above?.note, "Overhead view: tine lengths look short.");

  const rear = pointCountFrom({
    view: { angle: "rear" },
    seen: { left: 5, right: 5 },
  });
  assert.equal(rear?.left, "partial");
  assert.deepEqual(rear?.range, { min: 10, max: 12 });
  assert.equal(rear?.note, "Rear view: brow tines are hidden.");
});

test("a point range stays 2 wide when the angle hides more than that", () => {
  const buried = pointCountFrom({
    view: { angle: "quartering_away", near: "right", velvet: true, brush: true, cropped: true },
    seen: { left: 0, right: 6 },
  });
  assert.ok(buried?.range);
  assert.equal(buried.range.max - buried.range.min, 2);
  assert.deepEqual(buried.range, { min: 10, max: 12 });
  assert.equal(buried.note, "Part of the rack is out of the frame.");
  assert.equal(buried.right, "partial");
  assert.equal(buried.left, "hidden");
});

test("a score without an angle stays a plain score, and the gross band does not move", () => {
  const old = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":16,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}}}`, false);
  assert.ok(old && typeof old === "object");
  assert.equal(old.grossScore, 195);
  assert.deepEqual(old.scoreRange, { low: 172, high: 218 });
  assert.equal("pointCount" in old, false);

  const next = scoreFrom(`FINAL {"deer_present":"YES","gross":195,"spread":16,"beams":{"left":24,"right":26},"tines":{"left":{"g1":6},"right":{"g1":6}},"mass":{"left":{"h1":4},"right":{"h1":4}},"view":{"angle":"broadside_left","near":"left"},"seen":{"left":6,"right":6}}`, false);
  assert.ok(next && typeof next === "object");
  assert.equal(next.grossScore, 195);
  assert.deepEqual(next.scoreRange, { low: 172, high: 218 });
  const count = next.pointCount as { range: { min: number; max: number }; note: string; angle: string };
  assert.equal(count.angle, "broadside_left");
  assert.deepEqual(count.range, { min: 10, max: 12 });
  assert.equal(count.note, "Broadside view: far side estimated.");
});
