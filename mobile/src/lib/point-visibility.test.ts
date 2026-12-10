import fs from "fs";
import path from "path";
import { SHOW_POINT_COUNT } from "./point-visibility";

const root = path.join(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

describe("rack point count stays hidden", () => {
  it("is off", () => {
    expect(SHOW_POINT_COUNT).toBe(false);
  });

  it("every screen that showed a point count gates it on the flag", () => {
    for (const file of [
      "screens/ResultsScreen.tsx",
      "screens/HistoryScreen.tsx",
      "screens/HistoryDetailScreen.tsx",
      "components/ShareableResultCard.tsx",
      "lib/points-rule.ts",
      "lib/score-estimate.ts",
    ]) {
      expect(read(file)).toContain("SHOW_POINT_COUNT");
    }
  });

  it("the results screen no longer prints side-by-side counts or totals ungated", () => {
    const results = read("screens/ResultsScreen.tsx");
    expect(results).not.toMatch(/Side Total: \{/);
    expect(results).not.toContain("Total Countable Points");
    const history = read("screens/HistoryDetailScreen.tsx");
    expect(history).not.toMatch(/Gross Typical|Net Typical"/);
  });

  it("the result and history heroes show the one-line rough estimate wording", () => {
    expect(read("screens/ResultsScreen.tsx")).toContain("roughEstimateLine(");
    expect(read("screens/HistoryDetailScreen.tsx")).toContain("roughEstimateLine(");
  });
});
