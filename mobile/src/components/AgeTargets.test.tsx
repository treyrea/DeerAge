import React from "react";
import { AgeTargets, DEERAGE_HOLES, PROS_CORNERS, PROS_HOLES, TARGET_SIZE } from "./AgeTargets";
import { AGE_TARGET_SHEET } from "../lib/exact-age-compare";

type Node = {
  props: { onPress?: () => void; accessibilityLabel?: string };
  findByProps: (props: Record<string, unknown>) => Node;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => { toJSON: () => unknown; root: Node };
};

function renderTargets() {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(<AgeTargets />);
  });
  return tree;
}

describe("AgeTargets", () => {
  it("draws both groups at phone size and does not say 55 percent", () => {
    expect(TARGET_SIZE).toBeGreaterThanOrEqual(130);
    expect(TARGET_SIZE).toBeLessThanOrEqual(140);
    expect(DEERAGE_HOLES).toHaveLength(10);
    expect(PROS_HOLES).toHaveLength(8);
    expect(PROS_CORNERS).toHaveLength(2);
    const json = JSON.stringify(renderTargets().toJSON());
    expect(json).toContain("DeerAge");
    expect(json).toContain("Deer biologists");
    expect(json).not.toContain("Pro biologists");
    expect(json).toContain("8 of 10 right");
    expect(json).toContain("About 4 of 10 right");
    expect(json).toContain("Red = exact age");
    expect(json).toContain("Different photos");
    expect(json).not.toContain("55%");
    expect(json).not.toContain("Right on 8 in 10");
  });

  it("opens the source from the info control only", () => {
    const tree = renderTargets();
    expect(JSON.stringify(tree.toJSON())).not.toContain(AGE_TARGET_SHEET);
    TestRenderer.act(() => {
      tree.root.findByProps({ accessibilityLabel: "Different photos" }).props.onPress?.();
    });
    expect(JSON.stringify(tree.toJSON())).toContain(AGE_TARGET_SHEET);
    expect(JSON.stringify(tree.toJSON())).toContain("41 of 51");
  });
});
