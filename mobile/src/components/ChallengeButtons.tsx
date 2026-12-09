import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

function OutlineButton({
  testID,
  label,
  icon,
  onPress,
}: {
  testID: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignSelf: "stretch",
        minHeight: 52,
        marginTop: 10,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: "#D4AF37",
        backgroundColor: "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: 16,
      }}
    >
      <Ionicons name={icon} size={20} color="#F5F5DC" />
      <Text style={{ color: "#F5F5DC", fontSize: 16, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

function IconButton({
  testID,
  label,
  icon,
  onPress,
}: {
  testID: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 52,
        height: 52,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: "#D4AF37",
        backgroundColor: "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons name={icon} size={24} color="#F5F5DC" />
    </Pressable>
  );
}

/**
 * Full-width actions under the age. Sharing stays in ChallengeShare.
 * Compact is the small share icon that sits beside Save on a result.
 */
export function ChallengeButtons({
  sent,
  onChallenge,
  onAnswer,
  compact = false,
}: {
  sent: boolean;
  onChallenge: () => void;
  onAnswer: () => void;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <View style={{ flexDirection: "row", gap: 12 }}>
        <IconButton testID="challenge-buddies" label="Challenge your buddies" icon="people-outline" onPress={onChallenge} />
        {sent ? (
          <IconButton testID="send-the-answer" label="Send them the answer" icon="chatbubbles-outline" onPress={onAnswer} />
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ alignSelf: "stretch" }}>
      <OutlineButton
        testID="challenge-buddies"
        label="Challenge your buddies"
        icon="people-outline"
        onPress={onChallenge}
      />
      {sent ? (
        <OutlineButton
          testID="send-the-answer"
          label="Send them the answer"
          icon="chatbubbles-outline"
          onPress={onAnswer}
        />
      ) : null}
    </View>
  );
}
