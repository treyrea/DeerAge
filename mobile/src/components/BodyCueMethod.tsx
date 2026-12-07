/**
 * How an age is read: the four body parts, then the offline guide.
 * The label names the cues. It does not say a biologist endorses DeerAge.
 */

import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { guidePicture, type IllustratedTraitId } from "../lib/offline-age-guide-art";
import { CREAM } from "../theme/contrast";

export const BODY_CUE_METHOD_LABEL = "Body cues biologists use";

const PARTS: { id: IllustratedTraitId; label: string }[] = [
  { id: "neck", label: "Neck" },
  { id: "chest", label: "Chest" },
  { id: "belly", label: "Belly" },
  { id: "legs", label: "Legs" },
];

export function BodyCueMethod({
  onPress,
  ink = CREAM,
}: {
  onPress: () => void;
  ink?: string;
}) {
  return (
    <Pressable
      testID="body-cue-method"
      accessibilityRole="button"
      accessibilityLabel={`${BODY_CUE_METHOD_LABEL}. Neck, chest, belly, and legs. Opens the aging guide.`}
      onPress={onPress}
      style={{ marginTop: 12, marginBottom: 4, minHeight: 44, justifyContent: "center" }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {PARTS.map((part) => (
          <View key={part.id} style={{ alignItems: "center", marginRight: 8 }}>
            <Image
              source={guidePicture(part.id, 3)}
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={{ width: 36, height: 26, borderRadius: 6, backgroundColor: "#193723" }}
              resizeMode="cover"
            />
            <Text style={{ color: ink, fontSize: 11, fontWeight: "700", marginTop: 2 }}>{part.label}</Text>
          </View>
        ))}
        <Text style={{ color: ink, fontSize: 13, fontWeight: "700", flex: 1, lineHeight: 17 }}>
          {BODY_CUE_METHOD_LABEL}
        </Text>
      </View>
    </Pressable>
  );
}
