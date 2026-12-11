import fs from "fs";
import path from "path";
import {
  GROSS_SCORE_RANGE_LABEL,
  MULTI_PHOTO_LINE,
  ONE_ANGLE_LINE,
  SCORE_ESTIMATE_BLOCKS,
  SCORE_PRO_TIP_STEADY,
  SCORE_PRO_TIP_WHY,
  SHARE_ESTIMATE_LINE,
  roughEstimateLine,
  bcMinimumStatus,
  bcMinimumSummary,
  qualificationHeading,
  qualificationNote,
  qualificationSummary,
  rackSoftRead,
  rackHistoryLine,
  rackScoreHeadline,
  readScoreRange,
  scoreEstimateLine,
  shareMinimumLabel,
  viewpointCount,
} from "./score-estimate";

describe("score estimate line", () => {
  it("uses the one-angle line until a scan records more than one photo", () => {
    expect(viewpointCount()).toBe(1);
    expect(viewpointCount(null)).toBe(1);
    expect(viewpointCount(0)).toBe(1);
    expect(viewpointCount(1)).toBe(1);
    expect(viewpointCount(Number.NaN)).toBe(1);
    expect(scoreEstimateLine()).toBe(ONE_ANGLE_LINE);
    expect(scoreEstimateLine(1)).toBe("One photo gives a range. A tape gives the exact score.");
  });

  it("switches copy when more than one distinct photo was uploaded", () => {
    expect(viewpointCount(2)).toBe(2);
    expect(viewpointCount(2.8)).toBe(2);
    expect(scoreEstimateLine(2)).toBe(MULTI_PHOTO_LINE);
    expect(scoreEstimateLine(3)).toBe("These photos give a range. A tape gives the exact score.");
  });
});

describe("score estimate sheet", () => {
  it("keeps the three blocks", () => {
    expect(SCORE_ESTIMATE_BLOCKS.map((block) => block.title)).toEqual([
      "How it works",
      "What it is not",
      "The tape",
    ]);
    expect(SCORE_ESTIMATE_BLOCKS[0].body).toBe(
      "DeerAge estimates Boone & Crockett inches from the photo you gave it: the spread, beams, tines, and mass that are visible.",
    );
    expect(SCORE_ESTIMATE_BLOCKS[1].body).toBe(
      "It is not an official B&C score. Official scores are taped on both sides of the rack by a certified measurer.",
    );
    expect(SCORE_ESTIMATE_BLOCKS[2].body).toBe(
      "One angle hides the far side and flattens depth. When you put a tape on the rack in the truck, the number can differ by several inches, and sometimes more. Photos from both sides help. A certified measurer's tape is the official score.",
    );
  });
});

describe("score claim copy", () => {
  it("marks a shared minimum as an estimate", () => {
    expect(shareMinimumLabel("Typical")).toBe('Est. above B&C minimum (160")');
    expect(shareMinimumLabel("Non-Typical")).toBe('Est. above B&C minimum (185")');
    expect(SHARE_ESTIMATE_LINE).toBe("Rough estimate from one photo");
    expect(SHARE_ESTIMATE_LINE.length).toBeLessThanOrEqual(32);
    expect(roughEstimateLine(2)).toBe("Rough estimate from these photos");
    expect(roughEstimateLine(undefined)).toBe("Rough estimate from one photo");
    expect(shareMinimumLabel("Typical")).not.toMatch(/meets b&c minimum/i);
  });

  it("softens a score that clears the published minimum", () => {
    const note = qualificationNote({
      qualifies: true,
      netScore: 168.4,
      minimumThreshold: 160,
      category: "Typical",
    });
    expect(note).toBe(
      'This estimate is above the Boone & Crockett minimum of 160" for Typical scoring. Have it taped by a certified measurer to know for sure.',
    );
    expect(note).not.toMatch(/trophy-class|this rack meets/i);
    expect(qualificationHeading(true, "Typical")).toBe("Est. above B&C Typical minimum");
    expect(qualificationSummary(true, "Non-Typical")).toBe("Est. above B&C Non-Typical minimum");
  });

  it("calls a short score an estimate too", () => {
    expect(qualificationNote({
      qualifies: false,
      netScore: 142.2,
      minimumThreshold: 160,
      category: "Typical",
    })).toBe('This estimate is below the B&C minimum of 160" for Typical bucks.');
    expect(qualificationHeading(false, "Typical")).toBe("Typical (Below B&C Minimum)");
    expect(qualificationSummary(false, "Typical")).toBe("Typical • Below B&C minimum");
  });

  it("does not call a checklist row qualified", () => {
    expect(bcMinimumSummary(null, true, false)).toBe("Est. above typical minimum");
    expect(bcMinimumSummary(null, false, true)).toBe("Est. above non-typical minimum");
    expect(bcMinimumSummary(null, false, false)).toBe("Below minimum");
    expect(bcMinimumSummary(190, false, false)).toBe("Est. above non-typical minimum (Adjusted)");
    expect(bcMinimumSummary(170, false, false)).toBe("Est. above typical minimum (Adjusted)");
    expect(bcMinimumSummary(140, false, false)).toBe("Below minimum (Adjusted)");
    expect(bcMinimumStatus(true)).toBe("Est. above");
    expect(bcMinimumStatus(false)).toBe("Not Met");
    expect(bcMinimumStatus(false, "Not Qualified")).toBe("Not Qualified");
    expect(bcMinimumStatus(true)).not.toMatch(/qualified/i);
  });
});

describe("score camera tip", () => {
  it("does not claim the burst sees extra angles", () => {
    const copy = `${SCORE_PRO_TIP_STEADY} ${SCORE_PRO_TIP_WHY}`;
    expect(SCORE_PRO_TIP_STEADY).toBe("Hold steady for the 2-second burst so the frames stay sharp.");
    expect(copy).not.toMatch(/parallax|3d|different angles|movement helps/i);
  });
});

describe("softer rack read", () => {
  it("stays neutral and names the reason, with a range only when the score has one", () => {
    expect(rackSoftRead({ measurementQuality: "good", angleQuality: "straight_on" })).toBeNull();
    const fair = rackSoftRead({ measurementQuality: "fair", angleQuality: "straight_on", net: 142 });
    expect(fair).toEqual({ label: "Needs a front view", range: null, alarm: false });
    expect(fair?.label.split(/\s+/).length).toBeLessThanOrEqual(4);
    const angled = rackSoftRead({
      measurementQuality: "fair",
      angleQuality: "angled",
      headPosition: "DOWN_FEEDING",
      net: { min: 135, max: 150 },
    });
    expect(angled?.alarm).toBe(false);
    expect(angled?.label).toBe("Head down · angled");
    expect(angled?.range).toBe("135–150 in");
    expect(rackSoftRead({ measurementQuality: "poor", angleQuality: "poor" })?.alarm).toBe(true);
  });
});

/** Good-photo band the scoring API writes: round(gross * 0.94) to round(gross * 1.14). */
function formulaRange(gross: number): { low: number; high: number } {
  return { low: Math.round(gross * 0.94), high: Math.round(gross * 1.14) };
}

describe("server score range", () => {
  it("shows the -6% / +14% band for a 195 gross as 183–222 and drops the single net", () => {
    const range = formulaRange(195);
    expect(range).toEqual({ low: 183, high: 222 });
    expect(195 - range.low).toBeLessThan(range.high - 195);
    const shown = rackScoreHeadline({ scoreRange: range, fallbackInches: 193 });
    expect(shown).toEqual({ text: "183–222", ranged: true });
    expect(shown.text).not.toBe("193.0");
  });

  it("keeps a normal formula band from a small rack through a huge one", () => {
    for (const gross of [40, 100, 150, 195, 220, 300]) {
      expect(readScoreRange(formulaRange(gross))).toEqual(formulaRange(gross));
    }
  });

  it("never falls back to a single number when the band is missing", () => {
    // Same -6% / +14% band around the saved inches: 193 -> 181 to 220.
    expect(rackScoreHeadline({ fallbackInches: 193 })).toEqual({ text: "181–220", ranged: true });
    expect(rackScoreHeadline({ scoreRange: undefined, fallbackInches: 193.04 })).toEqual({ text: "181–220", ranged: true });
    expect(rackScoreHeadline({ scoreRange: null, fallbackInches: 142.2 })).toEqual({ text: "134–162", ranged: true });
    expect(rackScoreHeadline({})).toEqual({ text: "", ranged: false });
    expect(rackHistoryLine({ fallbackInches: 193.04, points: 8 })).toBe("181–220 in");
    expect(rackHistoryLine({ fallbackInches: 193 })).toBe("181–220 in");
    expect(rackHistoryLine({})).toBe("Rack score");
  });

  it("falls back instead of showing a broken band", () => {
    expect(readScoreRange({ low: 200, high: 180 })).toBeNull();
    expect(readScoreRange({ low: 183, high: 183 })).toBeNull();
    expect(readScoreRange({ low: Number.NaN, high: 200 })).toBeNull();
    expect(readScoreRange({ low: -4, high: 20 })).toBeNull();
    expect(readScoreRange({ high: 207 })).toBeNull();
    expect(readScoreRange("183-207")).toBeNull();
    expect(readScoreRange([])).toBeNull();
    // More than half the midpoint wide is not the ±6% formula.
    expect(readScoreRange({ low: 10, high: 80 })).toBeNull();
    expect(rackScoreHeadline({ scoreRange: { low: 10, high: 80 }, fallbackInches: 40 })).toEqual({
      text: "38–46",
      ranged: true,
    });
    expect(rackScoreHeadline({ scoreRange: { low: 1, high: 1 }, fallbackInches: 100 })).toEqual({
      text: "94–114",
      ranged: true,
    });
  });

  it("accepts numeric strings and uses the band on a history row", () => {
    expect(readScoreRange({ low: "183", high: "207" })).toEqual({ low: 183, high: 207 });
    expect(rackHistoryLine({
      scoreRange: formulaRange(195),
      fallbackInches: 193,
      points: 8,
    })).toBe("183–222 in");
    expect(rackHistoryLine({ scoreRange: formulaRange(195), points: 8, pointsLabel: "10–12 pt" })).not.toMatch(/pt/);
    expect(rackHistoryLine({ scoreRange: { low: 183.4, high: 206.6 }, points: 0 })).toBe("183–207 in");
  });
});

describe("score screens keep the range", () => {
  it("results, history, and the saved payload use scoreRange", () => {
    const read = (name: string) => fs.readFileSync(path.join(__dirname, name), "utf8");
    const results = read("../screens/ResultsScreen.tsx");
    const history = read("../screens/HistoryScreen.tsx");
    const detail = read("../screens/HistoryDetailScreen.tsx");
    const analysis = read("../api/deer-analysis.ts");
    expect(results).toContain("rackScoreHeadline");
    expect(results).toContain("currentResult.scoreRange");
    expect(results).toContain("categoryHeadline.ranged");
    expect(results).toContain("GROSS_SCORE_RANGE_LABEL");
    expect(GROSS_SCORE_RANGE_LABEL).toBe("Gross score range");
    expect(results).not.toContain("rackHeadline");
    expect(history).toContain("rackHistoryLine");
    expect(history).toContain("result.scoreRange");
    expect(detail).toContain("rackScoreHeadline");
    expect(detail).toContain("result.scoreRange");
    expect(analysis).toContain("lastProxyScoreRange");
    expect(analysis).not.toContain("withoutScoreRange");
  });
});
