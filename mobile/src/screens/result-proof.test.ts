import fs from "fs";
import path from "path";

const screens = [
  "AgeResultScreen.tsx",
  "ResultsScreen.tsx",
  "QuickCheckResultScreen.tsx",
  "HistoryDetailScreen.tsx",
];

describe("result screens do not render ProofLine", () => {
  it.each(screens)("%s keeps the proof badge off the result", (name) => {
    const source = fs.readFileSync(path.join(__dirname, name), "utf8");
    expect(source).not.toMatch(/ProofLine/);
    expect(source).not.toMatch(/proofLine/);
    expect(source).not.toMatch(/Right on 8 in 10/);
  });

  it("keeps the proof badge, the review, and the exact-age bars on the paywall", () => {
    const source = fs.readFileSync(path.join(__dirname, "../components/PaywallOffer.tsx"), "utf8");
    expect(source).toMatch(/<ProofLine/);
    expect(source).toMatch(/paywall-review/);
    expect(source).toMatch(/<ExactAgeCompare/);
  });
});
