/**
 * Small actions shared by the age and rack result pages.
 * One gold-outlined slot under "Why this age", plain text links inside it.
 */

import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const GOLD = "#D4AF37";
const TEXT_GOLD = "#C4A15A";
const INK = "#E6E0D4";
const MUTED = "#9C9486";

export function TextLink({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text style={{ color: MUTED, fontSize: 15, textDecorationLine: "underline" }}>{label}</Text>
    </Pressable>
  );
}

/** A gold text link, centered. Used for Score this rack under a retake. */
export function GoldLink({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 }}
    >
      <Text style={{ color: TEXT_GOLD, fontSize: 16, fontWeight: "800" }}>{label}</Text>
    </Pressable>
  );
}

export function GoldOutlineButton({
  label,
  onPress,
  testID,
  icon,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        marginTop: 14,
        minHeight: 48,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: GOLD,
        backgroundColor: "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        paddingHorizontal: 16,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      {icon ? <Ionicons name={icon} size={20} color={INK} /> : null}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ color: INK, fontSize: 17, fontWeight: "700", flexShrink: 1 }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** The one angle prompt. Shown only when the angle was poor. */
export function RetakeButton({ free, onPress }: { free: boolean; onPress: () => void }) {
  return (
    <GoldOutlineButton
      testID="pose-retake"
      icon="camera-outline"
      label={free ? "Retake free, broadside is surer" : "Retake broadside for a surer call"}
      accessibilityLabel={free ? "Retake free from a broadside angle" : "Retake photo from a broadside angle"}
      onPress={onPress}
    />
  );
}

/** Keeps the spacing of a row of links in one place. */
export function LinkRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>{children}</View>;
}
