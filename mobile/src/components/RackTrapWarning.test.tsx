import React from "react";
import { Text } from "react-native";
import { RACK_TRAP_BODY, RACK_TRAP_QUOTE, RACK_TRAP_TITLE, RackTrapWarning } from "./RackTrapWarning";

type Node = {
  props: { numberOfLines?: number; style?: { height?: number }; children?: unknown };
  findAllByType: (type: unknown) => Node[];
};

// react-test-renderer ships no types. The other component tests load it the same way.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => { toJSON: () => unknown; root: Node };
};

function render(element: React.ReactElement) {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(element);
  });
  return tree;
}

describe("RackTrapWarning", () => {
  it("renders the rack-trap copy without clipping it", () => {
    const tree = render(<RackTrapWarning />);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain(RACK_TRAP_TITLE);
    expect(json).toContain(RACK_TRAP_BODY);
    expect(json).toContain(RACK_TRAP_QUOTE);
    const lines = tree.root.findAllByType(Text);
    expect(lines.length).toBe(3);
    for (const line of lines) {
      expect(line.props.numberOfLines).toBeUndefined();
      expect(line.props.style?.height).toBeUndefined();
    }
  });
});
