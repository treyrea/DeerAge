import React from "react";
import { RangeLeanCoach } from "./RangeLeanCoach";

type Node = {
  props: { accessibilityLabel?: string; onPress?: () => void; testID?: string; children?: unknown };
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
    expect(json).toContain("Leans 4.5 · 1 of 3 cues");
    expect(String(tree.root.findByProps({ testID: "range-lean-summary" }).props.children)).not.toContain("%");
  });

  it("checks every supported cue and prints the tally under the columns", () => {
    const tree = render(
      <RangeLeanCoach
        ageLabel="3.5–4.5"
        cues={[
          { text: "Blends into shoulders" },
          { text: "Waist as deep as chest" },
          { text: "Full belly, not sagging" },
        ]}
      />,
    );
    const json = JSON.stringify(tree.toJSON());
    expect(json.split("#D4AF37").length - 1).toBe(3);
    expect((json.match(/Seen\./g) ?? []).length).toBe(3);
    expect(json).toContain("Leans 4.5 · 3 of 3 cues");
    expect(tree.root.findByProps({ testID: "range-lean-summary" }).props.children).toBe("Leans 4.5 · 3 of 3 cues");
    expect(json).not.toContain("% sure");
  });

  it("shows too close to call when the visible cues tie", () => {
    const tree = render(
      <RangeLeanCoach ageLabel="3.5–4.5" cues={[{ text: "Blends into shoulders" }, { text: "Lean waist" }]} />,
    );
    const summary = tree.root.findByProps({ testID: "range-lean-summary" }).props.children;
    expect(summary).toBe("Too close to call");
    expect(String(summary)).not.toMatch(/Leans|%/);
  });

  it("hatches a neck hidden by head down and does not check it", () => {
    const tree = render(
      <RangeLeanCoach
        ageLabel="3.5–4.5"
        headPosition="DOWN_FEEDING"
        viewAngle="BROADSIDE"
        cues={[
          { text: "Blends into shoulders" },
          { text: "Waist as deep as chest" },
          { text: "Full belly, not sagging" },
        ]}
      />,
    );
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Neck: blends into shoulders. Not visible.");
    expect(json).not.toContain("Neck: blends into shoulders. Leans 4.5. Seen.");
    expect(json.split("#D4AF37").length - 1).toBe(2);
    expect((json.match(/Seen\./g) ?? []).length).toBe(2);
    expect(json).toContain("range-lean-hidden");
    expect(tree.root.findByProps({ testID: "range-lean-summary" }).props.children).toBe("Leans 4.5 · 2 of 2 cues");
  });
});
