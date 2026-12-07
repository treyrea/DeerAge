import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import { MULTI_PHOTO_COMBINE_ENABLED, READ_PHOTO_CAP } from "../../../shared/multi-photo";
import { MultiPhotoPicker } from "../components/MultiPhotoPicker";
import { beginMultiPhoto } from "../lib/multi-photo-session";
import { softPulse } from "../lib/haptics";
import { freeLimitParams } from "../lib/paywall-moment";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useSubscriptionStore } from "../state/subscriptionStore";
import type { DeerAnalysisFrame, OwnAgeRead } from "../types/deer-scoring";

type NavigationProp = NativeStackNavigationProp<any>;

export function MultiPhotoScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const initial = ((route.params as { uris?: string[] } | undefined)?.uris ?? []).slice(0, READ_PHOTO_CAP);
  const [photos, setPhotos] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const startCapture = useDeerScoringStore((s) => s.startCapture);
  const addFrame = useDeerScoringStore((s) => s.addFrame);
  const stopCapture = useDeerScoringStore((s) => s.stopCapture);
  const processFrames = useDeerScoringStore((s) => s.processFrames);
  const setAnalysisMode = useDeerScoringStore((s) => s.setAnalysisMode);

  const add = async () => {
    if (photos.length >= READ_PHOTO_CAP) return;
    softPulse();
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 1 });
    const uri = picked.canceled ? "" : picked.assets[0]?.uri ?? "";
    if (!uri) return;
    setPhotos((current) => (current.length >= READ_PHOTO_CAP ? current : [...current, uri]));
  };

  const read = async () => {
    if (photos.length === 0 || busy) return;
    const known = MULTI_PHOTO_COMBINE_ENABLED
      ? []
      : ((route.params as { known?: OwnAgeRead[] } | undefined)?.known ?? []).filter((item) => photos.includes(item.imageUri));
    const fresh = MULTI_PHOTO_COMBINE_ENABLED ? photos : photos.filter((uri) => !known.some((item) => item.imageUri === uri));
    if (fresh.length === 0) return;
    if (!useSubscriptionStore.getState().canStartAnalysis()) {
      navigation.navigate("TierPaywall", freeLimitParams());
      return;
    }
    setBusy(true);
    softPulse();
    setAnalysisMode("age");
    if (photos.length > 1 || known.length > 0) beginMultiPhoto(known);
    startCapture();
    fresh.forEach((imageUri, frameIndex) => {
      const frame: DeerAnalysisFrame = {
        frameIndex,
        imageUri,
        detectedAntlers: false,
        confidence: "Low",
        partialOcclusion: false,
      };
      addFrame(frame);
    });
    stopCapture();
    const processPromise = processFrames();
    navigation.navigate("Processing");
    await processPromise;
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#121410", paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 12 }}>
        <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={26} color="#E6E0D4" />
        </Pressable>
        <Text style={{ color: "#E6E0D4", fontSize: 20, fontWeight: "800", marginLeft: 4 }}>One buck</Text>
      </View>
      <MultiPhotoPicker
        photos={photos}
        busy={busy}
        onAdd={() => { void add(); }}
        onRemove={(index) => setPhotos((current) => current.filter((_, item) => item !== index))}
        onRead={() => { void read(); }}
      />
    </View>
  );
}
