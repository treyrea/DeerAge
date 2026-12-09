import fs from "fs";
import path from "path";
import { hidesRackInches, POOR_ANGLE_RETAKE_LINE } from "./angle-quality";

const read = (name: string) => fs.readFileSync(path.join(__dirname, name), "utf8");

describe("poor-angle rack results show no inches and no range", () => {
  it("flags only a poor angle", () => {
    expect(hidesRackInches("poor")).toBe(true);
    expect(hidesRackInches("good")).toBe(false);
    expect(hidesRackInches(undefined)).toBe(false);
  });

  it("asks for a retake in one plain line, without the word rough", () => {
    expect(POOR_ANGLE_RETAKE_LINE).toBe("Retake at rack height, broadside or front, with both beams showing.");
    expect(POOR_ANGLE_RETAKE_LINE.toLowerCase()).not.toContain("rough");
  });

  it("rack page swaps the score hero for the retake line on a poor angle", () => {
    const src = read("../screens/ResultsScreen.tsx");
    expect(src).toContain("{poorPhoto ? (\n            <Text testID=\"rack-poor-retake-line\"");
    expect(src).toContain("rack-retake-link");
    expect(src).toContain("{rackScored && !poorPhoto ? (");
  });

  it("history row and history detail drop inches on a poor angle", () => {
    expect(read("../screens/HistoryScreen.tsx")).toContain("hidesRackInches(result.angleQuality)");
    const detail = read("../screens/HistoryDetailScreen.tsx");
    expect(detail).toContain("const showScoreNumber = !poorAngle &&");
    expect(detail).not.toContain("Rough estimate");
  });

  it("age page does not put the rack inches on its score button for a poor angle", () => {
    expect(read("../screens/AgeResultScreen.tsx")).toContain("hidesRackInches(currentResult.angleQuality)");
  });

  it("no screen copy says rough estimate", () => {
    for (const f of ["../screens/ResultsScreen.tsx", "../screens/HistoryScreen.tsx", "../screens/HistoryDetailScreen.tsx", "../screens/AgeResultScreen.tsx"]) {
      expect(read(f).toLowerCase()).not.toContain("rough estimate");
    }
  });
});
