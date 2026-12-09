import fs from "fs";
import path from "path";
import { cappedPointRange, pointHeadline, pointHistoryLabel, pointNote } from "./tine-count";

describe("point count display", () => {
  it("shows both ranges as a short pair for a broadside", () => {
    const count = {
      angle: "broadside_left",
      left: "clear",
      right: "hidden",
      seen: 6,
      leftSeen: 6,
      rightSeen: 0,
      range: { min: 10, max: 12 },
      note: "Broadside view: far side estimated.",
    };
    expect(pointHeadline(count, 12)).toBe("10–12 points");
    expect(pointNote(count, false)).toBe("Broadside view: far side estimated.");
    expect(pointHistoryLabel(count, 12)).toBe("10–12 pt");
  });

  it("caps a too-wide range at 2 and keeps a firm split when both sides are clear", () => {
    expect(cappedPointRange({ min: 8, max: 14 })).toEqual({ min: 12, max: 14 });
    expect(pointHeadline({ range: { min: 8, max: 14 }, note: "Quartering view: one side is partly hidden." }, 12)).toBe("12–14 points");
    const front = { left: "clear", right: "clear", leftSeen: 6, rightSeen: 6, range: null, note: "Head-on view: tine lengths estimated." };
    expect(pointHeadline(front, 12)).toBe("12 points (6x6)");
    expect(pointNote(front, false)).toBe("Head-on view: tine lengths estimated.");
    expect(pointHistoryLabel(front, 12)).toBe("6x6");
  });

  it("falls back to the old single count when a saved scan has no point read", () => {
    expect(pointHeadline(null, 12)).toBe("12");
    expect(pointHeadline(undefined, 12)).toBe("12");
    expect(pointNote(undefined, false)).toBeNull();
    expect(pointNote({ note: "Broadside view: far side estimated." }, true)).toBeNull();
    expect(pointHistoryLabel(null, 8)).toBe("8 pt");
    expect(pointHistoryLabel(null, 0)).toBeNull();
  });

  it("keeps the inline verify banner and the share card off the rack result (v2: recount is the footer button)", () => {
    const source = fs.readFileSync(path.join(__dirname, "../screens/ResultsScreen.tsx"), "utf8");
    expect(source).not.toContain("Verify Point Count?");
    expect(source).not.toContain("<ShareableResultCard");
    expect(source).toContain("Recount points");
  });
});