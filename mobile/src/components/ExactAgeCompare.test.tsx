import React from "react";
import { Modal, StyleSheet, type TextStyle, type ViewStyle } from "react-native";
import { ExactAgeCompare } from "./ExactAgeCompare";
import {
  EXACT_AGE_ACCESSIBILITY_LABEL,
  EXACT_AGE_COMPARE_HEIGHT,
  EXACT_AGE_COMPARE_MARGIN_BOTTOM,
  PROS_CITATION_URL,
} from "../lib/exact-age-compare";

type Node = {
  props: { style?: unknown; onPress?: () => void; accessibilityLabel?: string; percent?: number; visible?: boolean };
  findByProps: (props: Record<string, unknown>) => Node;
  findAllByProps: (props: Record<string, unknown>) => Node[];
  findByType: (type: unknown) => Node;
};

// react-test-renderer ships no types. The other component tests load it the same way.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => {
    toJSON: () => unknown;
    root: Node & { findAllByProps: (props: Record<string, unknown>) => Node[] };
  };
};

function barView(tree: { root: { findAllByProps: (props: Record<string, unknown>) => Node[] } }, testID: string) {
  const view = tree.root.findAllByProps({ testID }).find((node) => node.props.style);
  if (!view) throw new Error(`missing bar ${testID}`);
  return view;
}

const flat = (style: unknown) => (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle & ViewStyle;

function renderCompare() {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(<ExactAgeCompare />);
  });
  return tree;
}

describe("ExactAgeCompare", () => {
  it("shows the two rates to scale and names them for VoiceOver", () => {
    const tree = renderCompare();
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Exact age");
    expect(json).toContain("DeerAge 55%");
    expect(json).toContain("Wildlife pros 36%");
    expect(json).toContain("Different photos");
    expect(json).not.toContain("54.9");
    expect(json).not.toContain("54%");

    const root = tree.root.findByProps({ testID: "exact-age-compare" });
    const box = flat(root.props.style);
    expect(box.height).toBe(EXACT_AGE_COMPARE_HEIGHT);
    expect(box.marginBottom).toBe(EXACT_AGE_COMPARE_MARGIN_BOTTOM);

    const graphic = tree.root.findByProps({ accessibilityLabel: EXACT_AGE_ACCESSIBILITY_LABEL });
    expect(graphic.props.accessibilityLabel).toBe(EXACT_AGE_ACCESSIBILITY_LABEL);

    expect(flat(barView(tree, "exact-age-bar-deerage").props.style).width).toBe("55%");
    expect(flat(barView(tree, "exact-age-bar-pros").props.style).width).toBe("36%");
    expect(flat(barView(tree, "exact-age-bar-deerage").props.style).backgroundColor).toBe("#D4AF37");
    expect(flat(barView(tree, "exact-age-bar-pros").props.style).backgroundColor).toBe("#C9B48F");
  });

  it("opens a short sheet with the study and the DeerAge count", () => {
    const tree = renderCompare();
    expect(tree.root.findByType(Modal).props.visible).toBe(false);

    TestRenderer.act(() => {
      tree.root.findByProps({ testID: "exact-age-different-photos" }).props.onPress?.();
    });

    expect(tree.root.findByType(Modal).props.visible).toBe(true);
    const shown = JSON.stringify(tree.toJSON());
    expect(shown).toContain("Gee, Webb & Holman, Wildlife Society Bulletin 2014");
    expect(shown).toContain(PROS_CITATION_URL);
    expect(shown).toContain("106 wildlife professionals aged photos of 70 known-age bucks");
    expect(shown).toContain("named the right year class 36% of the time on average");
    expect(shown).toContain("exact age class on 28 of 51 known-age live bucks");
    expect(tree.root.findByProps({ testID: "exact-age-sheet" })).toBeTruthy();
  });
});
