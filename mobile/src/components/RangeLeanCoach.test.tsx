import React from "react";
import { RangeLeanCoach } from "./RangeLeanCoach";

type Node = {
  props: { accessibilityLabel?: string; onPress?: () => void; testID?: string };
  findAllByType: (type: unknown) => Node[];
};

// react-test-renderer ships no types. The other component tests load it the same way.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => {
    toJSON: () => unknown;
    root: Node & { findByProps: (props: { testID?: string; accessibilityLabel?: string }) => Node };
  };
};

function render(element: React.ReactElement) {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(element);
  });
  return tree;
}

describe("RangeLeanCoach", () => {
  it("hides an exact age", () => {
    const tree = render(<RangeLeanCoach ageLabel="3.5" isRange={false} />);
    expect(tree.toJSON()).toBeNull();
  });

  it("starts open so the two columns are on screen", () => {
    const tree = render(<RangeLeanCoach ageLabel="3.5–4.5" />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("What tips it?");
    expect(json).toContain("Leans 3.5");
    expect(json).toContain("Leans 4.5");
    expect(json).toContain("Neck: swollen, distinct");
    expect(json).toContain("Chest: deep");
    expect(json).toContain("Waist: lean");
    expect(json).toContain("Neck: blends into shoulders. Leans 4.5.");
    expect(json).toContain("Waist: deep as chest");
    expect(json).toContain("Belly: full, no sag");
  });

  it("starts closed when the screen is already full", () => {
    const tree = render(<RangeLeanCoach ageLabel="3.5–4.5" tight />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("What tips it?");
    expect(json).not.toContain("Leans 3.5");
    const toggle = tree.root.findByProps({ testID: "range-lean-toggle" });
    TestRenderer.act(() => {
      toggle.props.onPress?.();
    });
    expect(JSON.stringify(tree.toJSON())).toContain("Chest: deep");
  });

  it("adds a gold seen check only for a cue the report supports", () => {
    const tree = render(
      <RangeLeanCoach ageLabel="3.5-4.5" cues={[{ text: "Blends into shoulders" }]} />,
    );
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Neck: blends into shoulders. Leans 4.5. Seen.");
    expect(json).toContain("#D4AF37");
    expect(json).toContain("Waist: lean. Leans 3.5.");
    expect(json).not.toContain("Waist: lean. Leans 3.5. Seen.");
  });
});
