/**
 * Daily or monthly fair-use cap. This is a limit, not a failed scan.
 * Scan packs are not sold here. A balance already on the account is still spent by the server.
 */

import React from "react";
import { Pressable, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { FairUseLimit } from "../api/errors";
import { fairUseLimitCopy } from "../lib/fair-use-limit";
import { BLIND } from "../utils/blind-verdict";

export function FairUseLimitView({
  message,
  limit,
  onHome,
}: {
  message: string;
  limit?: FairUseLimit | null;
  onHome: () => void;
}) {
  const insets = useSafeAreaInsets();
  const copy = fairUseLimitCopy({ message, limit });

  return (
    <View style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar barStyle="light-content" />
      <View style={{ paddingHorizontal: 8 }}>
        <Pressable
          testID="fair-use-close"
          onPress={onHome}
          hitSlop={8}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="close" size={26} color={BLIND.muted} />
        </Pressable>
      </View>
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 28 }}>
        <Text style={{ color: BLIND.ink, fontSize: 32, fontWeight: "700", textAlign: "center" }}>{copy.title}</Text>
        <Text style={{ color: BLIND.muted, fontSize: 17, lineHeight: 24, marginTop: 14, textAlign: "center" }}>{copy.detail}</Text>
      </View>
      <Pressable
        testID="fair-use-home"
        onPress={onHome}
        style={{ minHeight: 52, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: BLIND.muted, fontSize: 17 }}>Back to Home</Text>
      </Pressable>
    </View>
  );
}
