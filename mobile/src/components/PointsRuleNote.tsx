import React from "react";
import { Text } from "react-native";

/** Reminder under a take call. Renders nothing when the rule is off or the age does not meet. */
export function PointsRuleNote({
  line,
  color = "#F5F5DC",
}: {
  line: string | null;
  color?: string;
}) {
  if (!line) return null;
  return (
    <Text testID="points-rule-note" style={{ color, fontSize: 15, lineHeight: 22, marginTop: 10 }}>
      {line}
    </Text>
  );
}
