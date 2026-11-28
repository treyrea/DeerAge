import assert from "node:assert/strict";
import { test } from "node:test";
import { optionalHuntRegion } from "./hunt-context.js";
import { bodyFirstAgePrompt, scorePromptPlain } from "./prompts.js";

test("a missing hunt region is empty and does not block a scan context", () => {
  assert.deepEqual(optionalHuntRegion(undefined), {
    state: "",
    ecoregion: "",
    homeState: "",
    homeEcoregion: "",
  });
  assert.deepEqual(optionalHuntRegion({ state: "  ", ecoregion: null, homeState: 12 }), {
    state: "",
    ecoregion: "",
    homeState: "",
    homeEcoregion: "",
  });
  assert.equal(optionalHuntRegion({ state: "TX", ecoregion: "Edwards Plateau" }).state, "TX");
});

test("age and score prompts do not require a region", () => {
  const age = bodyFirstAgePrompt(4.5);
  const score = scorePromptPlain();
  assert.equal(age.includes("{region}"), false);
  assert.equal(age.includes("{ecoregion}"), false);
  assert.equal(score.includes("{region}"), false);
  assert.match(age, /FINAL/);
  assert.match(score, /FINAL/);
});
