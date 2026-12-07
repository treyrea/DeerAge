import { MULTI_PHOTO_COMBINE_ENABLED, combinePhotoReads, callForRange, walksHeld, SCANS_PER_MULTI_READ, wordCount, type PhotoRead } from "../../../shared/multi-photo";
import { rangeLeanBlock } from "./range-lean-cues";

function photo(id: string, extra: Partial<PhotoRead>): PhotoRead {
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

describe("multi-photo read", () => {
  it("takes the neck from the photo that shows it and hatches a cue nobody shows", () => {
    const combined = combinePhotoReads([
      photo("down", {
        headPosition: "DOWN_FEEDING",
        parts: { neck: "hidden", chest: "visible", belly: "hidden", legs: "hidden" },
        cues: [{ name: "chest", text: "Deep chest, lean waist" }],
      }),
      photo("side", {
        parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "visible" },
        cues: [{ name: "neck", text: "Swollen, still distinct" }],
      }),
    ]);
    expect(combined.sources.find((row) => row.cue === "neck")?.photoId).toBe("side");
    expect(combined.sources.find((row) => row.cue === "belly")?.visible).toBe(false);
    const block = rangeLeanBlock({
      ageLabel: combined.age?.label,
      isRange: combined.age?.isRange,
      cues: combined.cues,
    });
    const rows = block?.columns.flatMap((column) => column.rows) ?? [];
    expect(rows.find((row) => row.trait === "belly")?.notVisible).toBe(true);
    expect(rows.find((row) => row.trait === "neck" && row.side === "younger")?.seen).toBe(true);
    expect(rows.find((row) => row.trait === "belly")?.seen).toBe(false);
    expect(block?.summary).toBe("Leans 3.5 · 1 of 2 cues");
    expect(block?.summary).not.toContain("%");
    for (const source of combined.sources) {
      const words = wordCount(source.label);
      expect(words).toBeGreaterThanOrEqual(2);
      expect(words).toBeLessThanOrEqual(5);
    }
  });

  it("keeps the combiner off the shipping path", () => {
    expect(MULTI_PHOTO_COMBINE_ENABLED).toBe(false);
  });

  it("charges one scan for up to three photos", () => {
    expect(walksHeld(2)).toBe(2);
    expect(walksHeld(9)).toBe(3);
    expect(SCANS_PER_MULTI_READ).toBe(1);
    expect(combinePhotoReads([
      photo("a", { low: 4.5, high: 4.5, isRange: false, ageLabel: "4.5" }),
      photo("b", { low: 4.5, high: 5.5, ageLabel: "4.5–5.5+" }),
      photo("c", { low: 4.5, high: 4.5, isRange: false, ageLabel: "4.5" }),
      photo("d", { low: 1.5, high: 1.5, isRange: false, ageLabel: "1.5" }),
    ]).photoCount).toBe(3);
  });

  it("uses the lease minimum without a confidence percent", () => {
    expect(callForRange(4.5, 4.5, 4.5)).toBe("SHOOTER");
    expect(callForRange(3.5, 3.5, 4.5)).toBe("LET WALK");
    expect(callForRange(3.5, 4.5, 4.5)).toBe("BORDERLINE");
  });
});
