import React from "react";
import { Pressable, Text, View } from "react-native";

/** The two controls. Sharing stays in ChallengeShare so a preview can show the buttons alone. */
export function ChallengeButtons({
  sent,
  onChallenge,
  onAnswer,
}: {
  sent: boolean;
  onChallenge: () => void;
  onAnswer: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
      <Pressable
        testID="challenge-buddies"
        accessibilityRole="button"
        onPress={onChallenge}
        style={{ minHeight: 44, justifyContent: "center", marginRight: 16 }}
      >
        <Text style={{ color: "#D4AF37", fontSize: 15, fontWeight: "700" }}>Challenge your buddies</Text>
      </Pressable>
      {sent ? (
        <Pressable
          testID="send-the-answer"
          accessibilityRole="button"
          onPress={onAnswer}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: "#E5D4B8", fontSize: 15 }}>Send the answer</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
