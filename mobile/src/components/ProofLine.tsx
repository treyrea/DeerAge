import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { proofCopy } from "../lib/challenge-share";

/** Hidden when the line is empty. A footnote, when set, opens under the line. */
export function ProofLine({
  line,
  footnote,
  color = "#E5D4B8",
}: {
  line: string;
  footnote?: string | null;
  color?: string;
}) {
  const copy = proofCopy(line, footnote);
  const [open, setOpen] = useState(false);
  if (!copy) return null;
  return (
    <View testID="proof-line" style={{ marginTop: 8, marginBottom: 8 }}>
      <Text style={{ color, fontSize: 13, lineHeight: 18 }}>{copy.line}</Text>
      {copy.footnote ? (
        <Pressable
          testID="proof-footnote"
          accessibilityRole="button"
          onPress={() => setOpen((shown) => !shown)}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: "#D4AF37", fontSize: 13 }}>{open ? "Hide note" : "Note"}</Text>
        </Pressable>
      ) : null}
      {open && copy.footnote ? (
        <Text style={{ color, fontSize: 12, lineHeight: 17 }}>{copy.footnote}</Text>
      ) : null}
    </View>
  );
}
