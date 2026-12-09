import React from "react";
import { Text, View } from "react-native";

export const RACK_TRAP_TITLE = "Don't fall for the rack trap.";
export const RACK_TRAP_BODY = "This score is for bragging rights, not your shooter call. Make that call on body age.";
export const RACK_TRAP_QUOTE = "“When it comes to determining age, [antlers] can really fool you.” — Kip Adams, National Deer Association";

/** Under a shown rack score. Wraps. No fixed height, so a narrow phone does not clip it. */
export function RackTrapWarning({ color = "#FFFFFF", showQuote = true }: { color?: string; showQuote?: boolean }) {
  return (
    <View testID="rack-trap-warning" style={{ marginTop: 12 }}>
      <Text style={{ color, fontSize: 16, lineHeight: 22, fontWeight: "700" }}>{RACK_TRAP_TITLE}</Text>
      <Text style={{ color, fontSize: 15, lineHeight: 21, marginTop: 4 }}>{RACK_TRAP_BODY}</Text>
      {showQuote ? (
        <Text style={{ color, fontSize: 13, lineHeight: 18, fontStyle: "italic", opacity: 0.78, marginTop: 6 }}>
          {RACK_TRAP_QUOTE}
        </Text>
      ) : null}
    </View>
  );
}
