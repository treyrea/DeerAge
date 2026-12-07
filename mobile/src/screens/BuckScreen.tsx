import React from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import { BuckPageView } from "../components/BuckPageView";
import { buckGlance } from "../lib/hit-list";
import { softPulse } from "../lib/haptics";
import { freeLimitParams } from "../lib/paywall-moment";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useHitList } from "../state/hitListStore";
import { useSubscriptionStore } from "../state/subscriptionStore";
import type { DeerAnalysisFrame } from "../types/deer-scoring";

type NavigationProp = NativeStackNavigationProp<any>;

export function BuckScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const buckId = (useRoute().params as { buckId?: string } | undefined)?.buckId ?? "";
  const buck = useHitList((s) => s.bucks.find((item) => item.id === buckId));
  const addPhoto = useHitList((s) => s.addPhoto);
  const minimum = useDeerScoringStore((s) => s.propertyRules.minimumShooterAge);
  const startCapture = useDeerScoringStore((s) => s.startCapture);
  const addFrame = useDeerScoringStore((s) => s.addFrame);
  const stopCapture = useDeerScoringStore((s) => s.stopCapture);
  const processFrames = useDeerScoringStore((s) => s.processFrames);
  const setAnalysisMode = useDeerScoringStore((s) => s.setAnalysisMode);
  const glance = buck ? buckGlance(buck, minimum) : null;

  const ageThis = async () => {
    if (!buck) return;
    if (!useSubscriptionStore.getState().canStartAnalysis()) {
      navigation.navigate("TierPaywall", freeLimitParams());
      return;
    }
    const sighting = [...buck.sightings].filter((item) => !item.read).sort((a, b) => b.seenAt - a.seenAt)[0];
    const uri = sighting?.uris[sighting.uris.length - 1] ?? "";
    if (!uri) return;
    softPulse();
    setAnalysisMode("age");
    startCapture();
    const frame: DeerAnalysisFrame = {
      frameIndex: 0,
      imageUri: uri,
      detectedAntlers: false,
      confidence: "Low",
      partialOcclusion: false,
    };
    addFrame(frame);
    stopCapture();
    const processPromise = processFrames();
    navigation.navigate("Processing");
    await processPromise;
  };

  const add = async () => {
    softPulse();
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted || !buck) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 1 });
    const uri = picked.canceled ? "" : picked.assets[0]?.uri ?? "";
    if (!uri) return;
    await addPhoto(buck.id, uri);
  };

  if (!buck || !glance) {
    return (
      <View style={{ flex: 1, backgroundColor: "#121410", paddingTop: insets.top, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#E6E0D4", fontSize: 18 }}>That buck is gone</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#121410", paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 8 }}>
        <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={26} color="#E6E0D4" />
        </Pressable>
        <Text style={{ color: "#E6E0D4", fontSize: 20, fontWeight: "800", marginLeft: 4, flex: 1 }} numberOfLines={1}>{buck.name}</Text>
      </View>
      <BuckPageView
        name={buck.name}
        photo={glance.hero}
        photos={glance.photos}
        unaged={glance.unaged}
        onAddPhoto={() => { void add(); }}
        onAgePhoto={glance.unaged > 0 ? () => { void ageThis(); } : undefined}
      />
    </View>
  );
}
