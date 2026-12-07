import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { proofCopy } from "../lib/challenge-share";
import { GOLD } from "../theme/contrast";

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
  /** "badge" is the paywall mark: gold, bold, one icon. "shells" is the older grey line. */
  tone?: "result" | "shells" | "badge";
}) {
  const copy = proofCopy(line, footnote);
  const [open, setOpen] = useState(false);
  if (!copy) return null;
  if (tone === "badge") {
    const toggle = () => setOpen((shown) => !shown);
    return (
      <View testID="proof-line" style={{ marginBottom: 4 }}>
        <Pressable
          testID="proof-badge"
          accessibilityRole={copy.footnote ? "button" : "text"}
          accessibilityLabel={copy.line}
          accessibilityState={copy.footnote ? { expanded: open } : undefined}
          onPress={copy.footnote ? toggle : undefined}
          style={{
            flexDirection: "row",
            alignItems: "center",
            alignSelf: "flex-start",
            backgroundColor: "#3D4A2F",
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 5,
            maxWidth: "100%",
          }}
        >
          <Ionicons name="checkmark-circle" size={16} color={GOLD} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={{ color: GOLD, fontSize: 15, fontWeight: "800", marginLeft: 6, flexShrink: 1 }}
          >
            {copy.line}
          </Text>
        </Pressable>
        {open && copy.footnote ? (
          <Text testID="proof-footnote" style={{ color: "#C9B48F", fontSize: 13, lineHeight: 18, marginTop: 6 }}>{copy.footnote}</Text>
        ) : null}
      </View>
    );
  }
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
