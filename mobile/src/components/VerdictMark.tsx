/**
 * The field call, then the age, on the photo.
 * The call is the largest type. Numbered cue marks stay in the photo itself.
 */

import React from "react";
import { Text, View } from "react-native";
import { CREAM } from "../theme/contrast";

export function VerdictMark({
  call,
  age,
  callColor = CREAM,
  callTestID,
  edge = "bottom",
}: {
  call?: string;
  age?: string;
  callColor?: string;
  callTestID?: string;
  /** Top keeps the numbered body marks clear. */
  edge?: "top" | "bottom";
}) {
  const word = call?.trim() ?? "";
  const years = age?.trim() ?? "";
  if (!word && !years) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 12,
        right: 72,
        top: edge === "top" ? 12 : undefined,
        bottom: edge === "bottom" ? 12 : undefined,
      }}
    >
      <View style={{ alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "rgba(18, 20, 16, 0.78)" }}>
        {word ? (
          <Text
            testID={callTestID}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={{ color: callColor, fontSize: 40, fontWeight: "800", letterSpacing: 0.3 }}
          >
            {word}
          </Text>
        ) : null}
        {years ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{ color: CREAM, fontSize: 18, fontWeight: "700", marginTop: word ? 2 : 0 }}
          >
            {years}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
