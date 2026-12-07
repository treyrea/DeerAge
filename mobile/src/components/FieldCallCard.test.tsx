import React from "react";
import { StyleSheet, type TextStyle } from "react-native";
import { FieldCallCard } from "./FieldCallCard";

type Node = {
  props: { style?: unknown; children?: unknown };
  findAll: (predicate: (node: Node) => boolean) => Node[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => { toJSON: () => unknown; root: Node };
};

const flat = (style: unknown) => (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle;

function texts(root: Node): { text: string; size: number }[] {
  return root.findAll((node) => typeof node.props?.children === "string").map((node) => ({
    text: String(node.props.children),
    size: Number(flat(node.props.style).fontSize ?? 0),
  }));
}

describe("FieldCallCard verdict", () => {
  it("puts the call above the age and says how sure", () => {
    let tree!: ReturnType<typeof TestRenderer.create>;
    TestRenderer.act(() => {
      tree = TestRenderer.create(
        <FieldCallCard ageYears={5.5} confidence={80} minimum={4.5} viewAngle="BROADSIDE" headPosition="UP" ageLabel="5.5" />,
      );
    });
    const rows = texts(tree.root);
    const call = rows.find((row) => row.text === "SHOOTER");
    const age = rows.find((row) => row.text === "5.5");
    const json = JSON.stringify(tree.toJSON());
    expect(call?.size).toBeGreaterThan(age?.size ?? 0);
    expect(json).toContain("Age");
    expect(json).not.toContain("Age class");
    expect(json).toContain("80% sure");
    let quiet!: ReturnType<typeof TestRenderer.create>;
    TestRenderer.act(() => {
      quiet = TestRenderer.create(
        <FieldCallCard ageYears={4.5} confidence={0} minimum={4.5} viewAngle="BROADSIDE" headPosition="UP" ageLabel="4.5" />,
      );
    });
    const quietJson = JSON.stringify(quiet.toJSON());
    expect(quietJson).not.toContain("% sure");
    expect(quietJson).not.toContain("0%");
    let missing!: ReturnType<typeof TestRenderer.create>;
    TestRenderer.act(() => {
      missing = TestRenderer.create(
        <FieldCallCard ageYears={4.5} confidence={Number.NaN} minimum={4.5} viewAngle="BROADSIDE" headPosition="UP" />,
      );
    });
    expect(JSON.stringify(missing.toJSON())).not.toContain("%");
    expect(json).not.toContain("% read from the photo");
  });
});
