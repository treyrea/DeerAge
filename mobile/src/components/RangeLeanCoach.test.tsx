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

  it("starts collapsed and opens the two columns", () => {
    const tree = render(<RangeLeanCoach ageLabel="3.5–4.5" />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("What tips it?");
    expect(json).not.toContain("Leans 3.5");
    const toggle = tree.root.findByProps({ testID: "range-lean-toggle" });
    TestRenderer.act(() => {
      toggle.props.onPress?.();
    });
    const open = JSON.stringify(tree.toJSON());
    expect(open).toContain("Leans 3.5");
    expect(open).toContain("Leans 4.5");
    expect(open).toContain("Blends into shoulders. Leans 4.5.");
  });

  it("adds a seen check only for a cue the report supports", () => {
    const tree = render(
      <RangeLeanCoach ageLabel="3.5-4.5" cues={[{ text: "Blends into shoulders" }]} initiallyExpanded />,
    );
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Blends into shoulders. Leans 4.5. Seen.");
    expect(json).toContain("Lean waist. Leans 3.5.");
    expect(json).not.toContain("Lean waist. Leans 3.5. Seen.");
  });
});
