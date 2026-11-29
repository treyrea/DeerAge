/**
 * Settings: "Ad measurement". Shows Apple's tracking answer in plain words.
 * While Apple has not been asked, a tap shows the prompt. After an answer, a
 * tap opens iOS Settings. iOS only. The app works the same either way.
 */

import React, { useCallback, useState } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { adMeasurementRow } from "../lib/ad-measurement-copy";
import { readAdMeasurementState, requestTrackingAfterResult, type AdMeasurementState } from "../lib/metaAttribution";

export function AdMeasurementSettings() {
  const [state, setState] = useState<AdMeasurementState>("unavailable");

  const refresh = useCallback(() => {
    void readAdMeasurementState().then(setState);
  }, []);
  useFocusEffect(refresh);

  if (Platform.OS !== "ios") return null;
  const row = adMeasurementRow(state);

  const onPress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (row.action === "ask") {
      await requestTrackingAfterResult({ force: true });
      refresh();
    } else if (row.action === "open_settings") {
      void Linking.openSettings();
    }
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={row.action === "none"}
      className="rounded-2xl p-4 mb-6 flex-row items-center"
      style={{ backgroundColor: "#3D4A2F" }}
    >
      <Ionicons name="stats-chart-outline" size={22} color="#D4AF37" />
      <View className="flex-1 ml-3">
        <Text className="text-white font-semibold">Ad measurement</Text>
        <Text className="text-xs mt-1" style={{ color: "#C9B48F" }}>{row.status}</Text>
      </View>
      {row.action !== "none" ? <Ionicons name="chevron-forward" size={18} color="#C9B48F" /> : null}
    </Pressable>
  );
}
