import { leanLine } from "./lean-line";

describe("leanLine", () => {
  it("turns the lean sentence into one short line", () => {
    expect(
      leanLine(
        "Lean toward 3.5 because the legs look long and the waist is noticeably trimmer than the chest, and only age up toward 4.5 if a broadside view shows the belly dropping nearly to chest depth.",
      ),
    ).toBe("Leans 3.5: the legs look long and the waist is noticeably trimmer than the chest");
  });

  it("falls back to the first sentence", () => {
    expect(leanLine("Heavy shoulders and a sagging belly. Neck is swollen.")).toBe("Heavy shoulders and a sagging belly.");
  });

  it("is empty when the read is empty", () => {
    expect(leanLine("")).toBe("");
    expect(leanLine(null)).toBe("");
    expect(leanLine(undefined)).toBe("");
  });

  it("never runs long", () => {
    const long = `Looks mature because ${"the body is deep and heavy ".repeat(10)}.`;
    expect(leanLine(long).length).toBeLessThanOrEqual(112);
  });
});
