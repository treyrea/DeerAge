import React from "react";
import { StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { GUIDE_TIPS, GuideTips } from "./GuideTips";

type TipNode = {
  props: { style?: unknown; numberOfLines?: number };
  parent: TipNode | null;
  findAllByType: (type: unknown) => TipNode[];
};

// react-test-renderer ships no types. The other component tests load it the same way.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => {
    toJSON: () => unknown;
    root: { findAllByType: (type: unknown) => TipNode[] };
  };
};

const flat = (style: unknown) => (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle & ViewStyle;

function renderTips() {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(<GuideTips />);
  });
  return tree;
}

describe("GuideTips", () => {
  it("renders every tip in full, including the lines that used to clip", () => {
    const json = JSON.stringify(renderTips().toJSON());
    expect(json).toContain("A deeply swayed back is 6.5+ / old.");
    expect(json).toContain("Bucks are mature at 4.5.");
    expect(json).toContain("and strongly so at 5.5+.");
    for (const tip of GUIDE_TIPS) {
      expect(json).toContain(tip.title);
      if (tip.text) expect(json).toContain(tip.text);
    }
  });

  it("gives each copy a bounded, shrinking width and does not clip it with lineHeight", () => {
    const copies = renderTips()
      .root.findAllByType(Text)
      .filter((node) => flat(node.props.style).flex === 1);
    expect(copies).toHaveLength(GUIDE_TIPS.length);
    for (const copy of copies) {
      const style = flat(copy.props.style);
      expect(style.flexShrink).toBe(1);
      expect(style.minWidth).toBe(0);
      expect(style.lineHeight).toBeUndefined();
      expect(style.width).toBeUndefined();
      expect(copy.props.numberOfLines).toBeUndefined();
      expect(flat(copy.parent?.props.style).flexDirection).toBe("row");
    }
  });

  it("keeps the bullet outside the shrinking copy", () => {
    const rows = renderTips()
      .root.findAllByType(View)
      .filter((node) => flat(node.props.style).flexDirection === "row");
    expect(rows).toHaveLength(GUIDE_TIPS.length);
    for (const row of rows) {
      expect(flat(row.props.style).width).toBe("100%");
      const marks = row.findAllByType(Text).filter((node) => flat(node.props.style).marginRight === 6);
      expect(marks).toHaveLength(1);
    }
  });
});
