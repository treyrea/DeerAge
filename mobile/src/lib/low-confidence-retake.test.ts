import { broadsideRetakeTip, LOW_CONFIDENCE_RETAKE_TIP, reportedAgeConfidence } from "./low-confidence-retake";

describe("front-quartering trail-cam retake", () => {
  it("tells a 50% head-on or quartering read to reshoot broadside with the whole rack", () => {
    const tip = broadsideRetakeTip({ confidence: 50, viewAngle: "QUARTERING" });
    expect(tip).toBe(LOW_CONFIDENCE_RETAKE_TIP);
    expect(tip).toMatch(/Low confidence/);
    expect(tip).toMatch(/broadside, full-body/);
    expect(tip).toMatch(/whole rack in frame/);
    expect(broadsideRetakeTip({ confidence: 50, viewAngle: "HEAD_ON" })).toBe(tip);
    expect(broadsideRetakeTip({ confidence: 50, viewAngle: "head-on" })).toBe(tip);
  });

  it("still tips a front-quartering age when confidence was not reported", () => {
    expect(broadsideRetakeTip({ confidence: 0, viewAngle: "QUARTERING" })).toBe(
      "Retake from a broadside, full-body angle with the whole rack in frame.",
    );
    expect(broadsideRetakeTip({ confidence: null, viewAngle: "HEAD_ON" })).toMatch(/whole rack in frame/);
  });

  it("tips a reported confidence of 50 or below even without a named angle", () => {
    expect(broadsideRetakeTip({ confidence: 50, viewAngle: null })).toBe(LOW_CONFIDENCE_RETAKE_TIP);
    expect(broadsideRetakeTip({ confidence: 49, viewAngle: "BROADSIDE" })).toBe(LOW_CONFIDENCE_RETAKE_TIP);
  });

  it("stays quiet for a firm broadside read and for an unreported confidence", () => {
    expect(broadsideRetakeTip({ confidence: 80, viewAngle: "BROADSIDE" })).toBeNull();
    expect(broadsideRetakeTip({ confidence: 51, viewAngle: "BROADSIDE" })).toBeNull();
    expect(broadsideRetakeTip({ confidence: 0, viewAngle: "BROADSIDE" })).toBeNull();
    expect(broadsideRetakeTip({ confidence: null, viewAngle: null })).toBeNull();
  });

  it("does not turn a missing confidence into 50", () => {
    expect(reportedAgeConfidence(undefined)).toBeNull();
    expect(reportedAgeConfidence(0)).toBeNull();
    expect(reportedAgeConfidence("")).toBeNull();
    expect(reportedAgeConfidence(50)).toBe(50);
    expect(reportedAgeConfidence("49.2")).toBe(49);
  });
});
