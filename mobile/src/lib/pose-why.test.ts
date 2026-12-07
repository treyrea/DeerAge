import { broadsideRetakeTip } from "./low-confidence-retake";
import { labelWords, poseRead, retakeButtonLabel, showFreeRetake } from "./pose-why";

function expectFragment(label: string) {
  const words = labelWords(label);
  expect(words.length).toBeGreaterThanOrEqual(2);
  expect(words.length).toBeLessThanOrEqual(5);
  expect(label).not.toMatch(/[.!?]/);
}

function expectRead(read: ReturnType<typeof poseRead>) {
  expect(read).not.toBeNull();
  if (!read) return;
  for (const mark of [...read.marks, read.confidence, read.retake]) {
    if (mark) expectFragment(mark.label);
  }
  expect(read.retake.label).toBe("Best: broadside, head up");
}

describe("pose why", () => {
  it("names a plain quartering angle without inventing away or toward", () => {
    const read = poseRead({ viewAngle: "QUARTERING", headPosition: "UP", confidence: 58 });
    expectRead(read);
    expect(read?.marks.map((mark) => mark.label)).toEqual(["Quartering, side hidden"]);
    expect(read?.marks[0].hidden).toEqual(["side"]);
    expect(read?.marks[0].label).not.toMatch(/away|toward|chest/i);
    expect(read?.confidence?.label).toBe("58% sure · weak angle");
  });

  it("says away or toward only when the model reported that direction", () => {
    const away = poseRead({ viewAngle: "quartering away", confidence: 0 });
    const toward = poseRead({ viewAngle: "QUARTERING-TOWARD" });
    expect(away?.marks[0].label).toBe("Away, chest hidden");
    expect(away?.marks[0].hidden).toEqual(["chest"]);
    expect(away?.confidence).toBeNull();
    expect(toward?.marks[0].label).toBe("Toward, rump hidden");
    expect(toward?.marks[0].hidden).toEqual(["rump"]);
    expect(poseRead({ viewAngle: "QUARTERING_AWAY" })?.marks[0].glyph).toBe("quartering-away");
    expect(poseRead({ viewAngle: "toward" })?.marks[0].glyph).toBe("quartering-toward");
  });

  it("names a head-down feed and leaves a slight dip alone", () => {
    const down = poseRead({ viewAngle: "BROADSIDE", headPosition: "DOWN_FEEDING", confidence: 58 });
    expectRead(down);
    expect(down?.marks.map((mark) => mark.label)).toEqual(["Head down, neck hidden"]);
    expect(down?.marks[0].hidden).toEqual(["neck"]);
    expect(down?.confidence?.label).toBe("58% sure · weak angle");
    expect(down?.confidence?.label).not.toMatch(/from head/i);
    expect(poseRead({ viewAngle: "BROADSIDE", headPosition: "SLIGHT_DIP", confidence: 80 })).toBeNull();
    expect(poseRead({ headPosition: "UP", confidence: 70 })).toBeNull();
  });

  it("shows both reported problems and ties the percent to the pose", () => {
    const both = poseRead({ viewAngle: "QUARTERING", headPosition: "HEAD_DOWN", confidence: 58 });
    expect(both?.marks.map((mark) => mark.id)).toEqual(["angle", "head"]);
    expect(both?.marks).toHaveLength(2);
    expect(both?.confidence?.label).toBe("58% sure · weak angle");
    expectRead(both);
  });

  it("does not open a retake from a percent, and stays quiet for a firm exact age", () => {
    expect(poseRead({ viewAngle: "BROADSIDE", headPosition: "UP", confidence: 42 })).toBeNull();
    expect(poseRead({ viewAngle: "BROADSIDE", headPosition: "UP", confidence: 0 })).toBeNull();
    expect(poseRead({ viewAngle: "BROADSIDE", headPosition: "UP", confidence: null })).toBeNull();
    expect(poseRead({ viewAngle: "BROADSIDE", confidence: 80 })).toBeNull();
    expect(poseRead({ viewAngle: "BROADSIDE", confidence: 51 })).toBeNull();
    expect(poseRead({ confidence: 0 })).toBeNull();
    expect(poseRead({ confidence: null, viewAngle: null, headPosition: null })).toBeNull();
    const wide = poseRead({ viewAngle: "BROADSIDE", headPosition: "UP", ageLabel: "3.5–4.5", confidence: null });
    expect(wide?.marks.map((mark) => mark.label)).toEqual(["Spans one year"]);
    expect(wide?.confidence).toBeNull();
    expect(JSON.stringify(wide)).not.toMatch(/0%|% sure/);
    const wideSure = poseRead({ viewAngle: "BROADSIDE", ageLabel: "2.5-3.5", confidence: 64 });
    expect(wideSure?.confidence?.label).toBe("64% sure · wide range");
  });

  it("keeps a firm broadside free of the hint and the retake button", () => {
    const firm = { viewAngle: "BROADSIDE", headPosition: "UP", confidence: 82 };
    expect(broadsideRetakeTip(firm)).toBeNull();
    expect(poseRead(firm)).toBeNull();
    expect(poseRead({ viewAngle: "BROADSIDE", headPosition: "UP", confidence: 51 })).toBeNull();

    const asked = [
      { viewAngle: "QUARTERING", headPosition: "UP", confidence: 80 },
      { viewAngle: "HEAD_ON", headPosition: "UP", confidence: 80 },
      { viewAngle: "FRONT", headPosition: "UP", confidence: 90 },
      { viewAngle: "BROADSIDE", headPosition: "UP", ageLabel: "3.5–4.5", confidence: 0 },
      { viewAngle: "BROADSIDE", headPosition: "DOWN_FEEDING", confidence: 80 },
    ];
    for (const input of asked) {
      expect(poseRead(input)?.retake.label).toBe("Best: broadside, head up");
    }
    expect(broadsideRetakeTip({ viewAngle: "QUARTERING", confidence: 80 })).not.toBeNull();
    expect(broadsideRetakeTip({ viewAngle: "HEAD_ON", confidence: 80 })).not.toBeNull();
    expect(broadsideRetakeTip({ viewAngle: "FRONT", confidence: 80 })).not.toBeNull();
    expect(broadsideRetakeTip({ viewAngle: "BROADSIDE", confidence: 50 })).toBeNull();
    expect(broadsideRetakeTip({ viewAngle: "BROADSIDE", confidence: null, isRange: true })).not.toBeNull();
  });

  it("names a free retake only when the next scan would use the free quota", () => {
    expect(retakeButtonLabel(true)).toBe("Retake free");
    expect(retakeButtonLabel(false)).toBe("Retake photo");
    expect(showFreeRetake({ entitled: false, scanCredits: 0 })).toBe(true);
    expect(showFreeRetake({ entitled: false, scanCredits: 2 })).toBe(false);
    expect(showFreeRetake({ entitled: true, scanCredits: 0 })).toBe(false);
  });

  it("does not invent a pose for an unknown angle or an unreported percent", () => {
    expect(poseRead({ viewAngle: "SIDEWAYS", confidence: 80 })).toBeNull();
    expect(poseRead({ viewAngle: "CANT_TELL", headPosition: "CANT_TELL" })).toBeNull();
    const quarter = poseRead({ viewAngle: "QUARTERING", confidence: 0 });
    expect(quarter?.confidence).toBeNull();
    expect(JSON.stringify(quarter)).not.toContain("%");
    expect(poseRead({ viewAngle: "QUARTERING", confidence: null })?.confidence).toBeNull();
    expect(quarter?.marks).toHaveLength(1);
    expect(poseRead({ viewAngle: "HEAD_ON" })?.marks[0].label).toBe("Head-on, side hidden");
    expect(poseRead({ viewAngle: "FRONT" })?.marks[0].glyph).toBe("head-on");
    expect(poseRead({ viewAngle: "REAR" })?.marks[0].label).toBe("Rear, chest hidden");
  });
});
