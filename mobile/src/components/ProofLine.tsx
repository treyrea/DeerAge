import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { proofCopy } from "../lib/challenge-share";

/** Hidden when the line is empty. The footnote stays collapsed until he taps it. */
export function ProofLine({
  line,
  footnote,
  color = "#E5D4B8",
  tone = "result",
}: {
  line: string;
  footnote?: string | null;
  color?: string;
  /** "shells" matches the paywall line under the plans. */
  tone?: "result" | "shells";
}) {
  const copy = proofCopy(line, footnote);
  const [open, setOpen] = useState(false);
  if (!copy) return null;
  const shells = tone === "shells";
  return (
    <View testID="proof-line" style={{ marginTop: shells ? 0 : 8, marginBottom: shells ? 6 : 8 }}>
      <Text style={shells
        ? { color: "#C9B48F", fontSize: 14, lineHeight: 20 }
        : { color, fontSize: 13, lineHeight: 18 }}
      >
        {copy.line}
      </Text>
      {copy.footnote ? (
        <Pressable
          testID="proof-footnote"
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((shown) => !shown)}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: "#D4AF37", fontSize: 14, lineHeight: 20 }}>{open ? "Hide" : "What was tested"}</Text>
        </Pressable>
      ) : null}
      {open && copy.footnote ? (
        <Text style={{ color: shells ? "#C9B48F" : color, fontSize: 14, lineHeight: 20 }}>{copy.footnote}</Text>
      ) : null}
    </View>
  );
}
