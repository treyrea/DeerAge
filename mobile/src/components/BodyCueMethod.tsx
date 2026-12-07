/**
 * How an age is read: the four body parts, then the offline guide.
 * The label names the cues. It does not say a biologist endorses DeerAge.
 */

import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { CREAM, GOLD, INK } from "../theme/contrast";
import { guidePicture } from "../lib/offline-age-guide-art";
import type { MethodChipId } from "../utils/body-cues";

export const BODY_CUE_METHOD_LABEL = "Body cues biologists use";

const PARTS: { id: MethodChipId; label: string; number: 1 | 2 | 3 | 4 }[] = [
  { id: "neck", label: "Neck", number: 1 },
  { id: "chest", label: "Chest", number: 2 },
  { id: "belly", label: "Belly", number: 3 },
  { id: "legs", label: "Legs", number: 4 },
];

export function BodyCueMethod({
  onPress,
  ink = CREAM,
  findings,
  photoLetters,
}: {
  onPress: () => void;
  ink?: string;
  /** One to three words from the read. Omitted when that part had no finding. */
  findings?: Partial<Record<MethodChipId, string>>;
  /** Which photo supplied this cue. A, B, or C. Cue dots stay 1–4. */
  photoLetters?: Partial<Record<MethodChipId, string>>;
}) {
  const spoken = PARTS.map((part) => {
    const finding = findings?.[part.id]?.trim();
    return finding ? `${part.number} ${part.label}. ${finding}` : `${part.number} ${part.label}`;
  }).join(", ");
  return (
    <Pressable
      testID="body-cue-method"
      accessibilityRole="button"
      accessibilityLabel={`${BODY_CUE_METHOD_LABEL}. ${spoken}. Opens the aging guide.`}
      onPress={onPress}
      style={{ marginTop: 4, marginBottom: 2, minHeight: 44, justifyContent: "center" }}
    >
      <Text style={{ color: ink, fontSize: 13, fontWeight: "700", marginBottom: 6 }}>{BODY_CUE_METHOD_LABEL}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        {PARTS.map((part) => {
          const finding = findings?.[part.id]?.trim();
          return (
          <View key={part.id} style={{ alignItems: "center", width: 72, marginRight: 4 }}>
            <View>
              <Image
                source={guidePicture(part.id, 3)}
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{ width: 36, height: 26, borderRadius: 6, backgroundColor: "#193723" }}
                resizeMode="cover"
              />
              <View
                accessibilityElementsHidden
                style={{
                  position: "absolute",
                  left: -4,
                  top: -4,
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: GOLD,
                  borderWidth: 1,
                  borderColor: INK,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: INK, fontSize: 10, fontWeight: "800" }}>{part.number}</Text>
              </View>
            </View>
            <Text style={{ color: ink, fontSize: 12, fontWeight: "700", marginTop: 4 }}>{part.label}</Text>
            {finding ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 1, gap: 3 }}>
                <Text numberOfLines={2} style={{ color: ink, fontSize: 11, fontWeight: "600", textAlign: "center" }}>{finding}</Text>
                {photoLetters?.[part.id] ? (
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: "#2C2A24", alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: ink, fontSize: 9, fontWeight: "800" }}>{photoLetters[part.id]}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
          );
        })}
      </View>
    </Pressable>
  );
}
