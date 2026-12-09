/**
 * The field call, then the age.
 * A band sits under the photo. An overlay is pinned inside the drawn photo.
 */

import React from "react";
import { Text, View } from "react-native";
import { CREAM } from "../theme/contrast";

export function VerdictMark({
  call,
  age,
  callColor = CREAM,
  callTestID,
  placement = "band",
  compact = false,
}: {
  call?: string;
  age?: string;
  callColor?: string;
  callTestID?: string;
  /** Band is in normal flow. Overlay is absolute, so the parent positions it. */
  placement?: "overlay" | "band";
  /** Smaller type, for a mark that sits on a photo. */
  compact?: boolean;
}) {
  const word = call?.trim() ?? "";
  const rawAge = age?.trim() ?? "";
  const years = rawAge && !/\byrs?\b|\byears?\b/i.test(rawAge) ? `${rawAge} yrs` : rawAge;
  if (!word && !years) return null;
  const card = (
    <View style={{ alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: placement === "band" ? "transparent" : "rgba(18, 20, 16, 0.78)" }}>
      {word ? (
        <Text
          testID={callTestID}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={{ color: callColor, fontSize: compact ? 24 : 40, fontWeight: "800", letterSpacing: 0.3 }}
        >
          {word}
        </Text>
      ) : null}
      {years ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ color: CREAM, fontSize: compact ? 22 : 36, fontWeight: "800", marginTop: word ? 0 : 0, letterSpacing: 0.2 }}
        >
          {years}
        </Text>
      ) : null}
    </View>
  );
  if (placement === "overlay") return card;
  return <View pointerEvents="none" style={{ paddingHorizontal: 4, paddingTop: 2 }}>{card}</View>;
}
