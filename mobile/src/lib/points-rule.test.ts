import { fieldRead } from "../utils/field-call";
import {
  MINIMUM_POINTS_HELP,
  knownPointCount,
  migratePropertyRules,
  normalizeMinimumPoints,
  pointsAdvisory,
} from "./points-rule";
import type { PropertyRules } from "../types/deer-scoring";

const savedAge: PropertyRules = {
  minimumShooterAge: 3.5,
  species: "whitetail",
  isRutSeason: false,
};

describe("minimum points migration", () => {
  it("leaves an existing age rule alone and defaults points to Off", () => {
    expect(migratePropertyRules({ minimumShooterAge: 3.5, species: "whitetail" }, savedAge)).toEqual({
      minimumShooterAge: 3.5,
      species: "whitetail",
      isRutSeason: false,
      minimumPoints: null,
    });
    expect(normalizeMinimumPoints(undefined)).toBeNull();
    expect(normalizeMinimumPoints(null)).toBeNull();
    expect(normalizeMinimumPoints(0)).toBeNull();
    expect(normalizeMinimumPoints(7)).toBeNull();
    expect(normalizeMinimumPoints("8")).toBeNull();
    expect(normalizeMinimumPoints(8)).toBe(8);
  });
});

describe("points advisory", () => {
  it("says nothing when the rule is off", () => {
    expect(pointsAdvisory({
      rule: null,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: 10,
    })).toBeNull();
    expect(pointsAdvisory({
      rule: undefined,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: null,
    })).toBeNull();
  });

  it("says nothing on LET WALK or BORDERLINE", () => {
    expect(pointsAdvisory({
      rule: 8,
      verdict: "LET WALK",
      minimumAge: 4.5,
      countedPoints: 10,
    })).toBeNull();
    expect(pointsAdvisory({
      rule: 8,
      verdict: "BORDERLINE",
      minimumAge: 4.5,
      countedPoints: 4,
    })).toBeNull();
    expect(pointsAdvisory({
      rule: 8,
      verdict: null,
      minimumAge: 4.5,
      countedPoints: null,
    })).toBeNull();
  });

  it("never shows a point count from the photo while the point count is hidden", () => {
    for (const countedPoints of [4, 8, 10, 14]) {
      const line = pointsAdvisory({ rule: 8, verdict: "SHOOTER", minimumAge: 4.5, countedPoints });
      expect(line).not.toMatch(/we counted/i);
    }
  });

  it("keeps the age sentence when the screen has not already said it", () => {
    expect(pointsAdvisory({
      rule: 8,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: 10,
    })).toBe("Meets your 4.5+ age rule. Your lease also asks for 8 points. Score the rack or count the tines before you shoot.");
    expect(pointsAdvisory({
      rule: 8,
      verdict: "SHOOTER",
      minimumAge: 3.5,
      countedPoints: 6,
    })).toBe("Meets your 3.5+ age rule. Your lease also asks for 8 points. Score the rack or count the tines before you shoot.");
    expect(pointsAdvisory({
      rule: 10,
      verdict: "SHOOTER",
      minimumAge: 6.5,
      countedPoints: null,
    })).toBe("Meets your 6.5+ age rule. Your lease also asks for 10 points. Score the rack or count the tines before you shoot.");
  });

  it("drops the age sentence when the verdict note already says the age clears", () => {
    const note = "Reads 4.5, at or above your lease minimum of 4.5. This is a field read from the photo, not a jawbone age.";
    expect(pointsAdvisory({
      rule: 8,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: 8,
      verdictNote: note,
    })).toBe("Your lease also asks for 8 points. Score the rack or count the tines before you shoot.");
    expect(pointsAdvisory({
      rule: 6,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: null,
      ageAlreadyShown: true,
    })).toBe("Your lease also asks for 6 points. Score the rack or count the tines before you shoot.");
  });

  it("does not invent a count, including from a missing or zero seed", () => {
    expect(knownPointCount(false, 8)).toBeNull();
    expect(knownPointCount(false, 0)).toBeNull();
    expect(knownPointCount(true, Number.NaN)).toBeNull();
    expect(knownPointCount(true, -1)).toBeNull();
    expect(knownPointCount(true, 8.4)).toBe(8);
    expect(pointsAdvisory({
      rule: 8,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: null,
    })).not.toMatch(/\d+ points from this angle/);
    expect(pointsAdvisory({
      rule: 8,
      verdict: "SHOOTER",
      minimumAge: 4.5,
      countedPoints: null,
    })).toMatch(/Score the rack or count the tines/);
  });

  it("does not change the age verdict", () => {
    const take = fieldRead(5.5, 80, 4.5);
    const walk = fieldRead(2.5, 80, 4.5);
    expect(take.fieldCall).toBe("SHOOTER");
    expect(walk.fieldCall).toBe("LET WALK");
    expect(take.fieldCallNote).not.toMatch(/point/i);
    expect(walk.fieldCallNote).toMatch(/Let him walk/);
    expect(MINIMUM_POINTS_HELP).toMatch(/does not change the SHOOTER \/ LET WALK call/);
    expect(pointsAdvisory({
      rule: 8,
      verdict: walk.fieldCall,
      minimumAge: 4.5,
      countedPoints: 12,
    })).toBeNull();
  });
});
