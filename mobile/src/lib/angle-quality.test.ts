import { BETTER_PHOTO_TITLE, isPoorAngle, RETAKE_SENTENCE, ROUGH_LABEL } from "./angle-quality";

describe("poor angle copy", () => {
  it("asks for a retake and keeps a missing quality as a normal read", () => {
    expect(isPoorAngle("poor")).toBe(true);
    expect(isPoorAngle("good")).toBe(false);
    expect(isPoorAngle(undefined)).toBe(false);
    expect(BETTER_PHOTO_TITLE).toBe("Better photo needed");
    expect(RETAKE_SENTENCE).toBe("Retake at rack height, from the front or the side, with both beams showing.");
    expect(ROUGH_LABEL).toBe("Rough estimate");
    expect(RETAKE_SENTENCE.split(/\s+/).length).toBeLessThanOrEqual(18);
  });
});