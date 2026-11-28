/**
 * One tap at the first scan of the day. GPS is used only when the same
 * foreground permission as the pre-shot record is already granted.
 */

import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { regionPromptCopy, shouldPromptForRegion } from "../lib/hunt-region";
import { STATE_HUNT_CHOICES, TEXAS_HUNT_CHOICES, regionAt, regionHeadsUp, type Place } from "../lib/regions";
import { activeHunt, homePlace, rememberedHunt, useHunterProfile } from "../state/hunterProfile";
import { useRemoteConfig } from "../state/remoteConfig";
import { optionalStandLocation } from "../state/shotRecordStore";

async function detectGrantedRegion(): Promise<Place | null> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status !== "granted") return null;
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (!fix || !("coords" in fix)) return null;
    return regionAt(fix.coords.latitude, fix.coords.longitude);
  } catch {
    return null;
  }
}

export const HuntRegionSheet = ({ onClose }: { onClose?: () => void }) => {
  const insets = useSafeAreaInsets();
  const confirmHunt = useHunterProfile((s) => s.confirmHunt);
  const choose = (place: Place) => {
    confirmHunt(place);
    onClose?.();
  };
  const stateCode = useHunterProfile((s) => s.stateCode);
  const stateName = useHunterProfile((s) => s.stateName);
  const ecoregion = useHunterProfile((s) => s.ecoregion);
  const huntStateCode = useHunterProfile((s) => s.huntStateCode);
  const huntStateName = useHunterProfile((s) => s.huntStateName);
  const huntEcoregion = useHunterProfile((s) => s.huntEcoregion);
  const huntLabel = useHunterProfile((s) => s.huntLabel);
  const fallback = rememberedHunt({ huntStateCode, huntStateName, huntEcoregion, huntLabel })
    ?? homePlace({ stateCode, stateName, ecoregion });
  const [guess, setGuess] = useState<Place | null>(null);
  const [changing, setChanging] = useState(false);
  const [asked, setAsked] = useState(false);
  const suggestion = guess ?? fallback;

  useEffect(() => {
    let alive = true;
    void detectGrantedRegion().then((place) => {
      if (alive && place) setGuess(place);
    });
    return () => {
      alive = false;
    };
  }, []);

  const suggestWithLocation = async () => {
    setAsked(true);
    const fix = await optionalStandLocation();
    if (!fix) return;
    const place = regionAt(fix.latitude, fix.longitude);
    if (place) setGuess(place);
  };

  if (changing) {
    return (
      <View style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ padding: 24, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: "#F5F5DC", fontSize: 24, fontWeight: "800" }}>Where are you hunting?</Text>
            <Text style={{ color: "#E5D4B8", marginTop: 6 }}>Optional. Remembered for today.</Text>
          </View>
          {onClose ? (
            <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: "#D4AF37", fontWeight: "700" }}>Not now</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          <Text style={{ color: "#D4AF37", fontWeight: "700", marginBottom: 8 }}>Texas</Text>
          {TEXAS_HUNT_CHOICES.map((place) => (
            <Pressable key={place.label} onPress={() => choose(place)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: "#F5F5DC", fontSize: 18 }}>{place.label}</Text>
            </Pressable>
          ))}
          <Text style={{ color: "#D4AF37", fontWeight: "700", marginTop: 16, marginBottom: 8 }}>Other states</Text>
          {STATE_HUNT_CHOICES.map((place) => (
            <Pressable key={place.stateCode} onPress={() => choose(place)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: "#F5F5DC", fontSize: 18 }}>{place.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  const prompted = guess
    ? `Looks like you're in the ${suggestion.label}. Hunting here today?`
    : `Hunting in ${suggestion.label} today?`;

  return (
    <View style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: 24, justifyContent: "center" }}>
      <Text style={{ color: "#D4AF37", fontWeight: "700" }}>HUNT REGION</Text>
      <Text style={{ color: "#F5F5DC", fontSize: 28, fontWeight: "800", marginTop: 10, lineHeight: 34 }}>{prompted}</Text>
      <Text style={{ color: "#E5D4B8", marginTop: 10 }}>Optional. Home stays what you set in onboarding, and aging works without this.</Text>
      <Pressable onPress={() => choose(suggestion)} style={{ marginTop: 22, backgroundColor: "#D4AF37", borderRadius: 12, paddingVertical: 14, alignItems: "center" }}>
        <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 18 }}>Yes</Text>
      </Pressable>
      <Pressable onPress={() => setChanging(true)} style={{ marginTop: 12, backgroundColor: "#3D4A2F", borderRadius: 12, paddingVertical: 14, alignItems: "center" }}>
        <Text style={{ color: "#F5F5DC", fontWeight: "700", fontSize: 18 }}>Change</Text>
      </Pressable>
      {!guess && !asked ? (
        <Pressable onPress={() => { void suggestWithLocation(); }} style={{ marginTop: 16, alignItems: "center" }}>
          <Text style={{ color: "#C9B48F" }}>Use location to suggest a region</Text>
        </Pressable>
      ) : null}
      {onClose ? (
        <Pressable accessibilityLabel="Not now" onPress={onClose} style={{ marginTop: 16, alignItems: "center", minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: "#C9B48F" }}>Not now</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

/** Dismissible prompt. It does not cover the camera. */
export const RegionOptionalPrompt = () => {
  const dismissed = useHunterProfile((s) => s.regionPromptDismissed);
  const huntStateCode = useHunterProfile((s) => s.huntStateCode);
  const dismiss = useHunterProfile((s) => s.dismissRegionPrompt);
  const stateCode = useHunterProfile((s) => s.stateCode);
  const stateName = useHunterProfile((s) => s.stateName);
  const ecoregion = useHunterProfile((s) => s.ecoregion);
  const [open, setOpen] = useState(false);
  if (open) return <HuntRegionSheet onClose={() => setOpen(false)} />;
  if (!shouldPromptForRegion({ regionPromptDismissed: dismissed, huntStateCode })) return null;
  const copy = regionPromptCopy(homePlace({ stateCode, stateName, ecoregion }));
  return (
    <View style={{ backgroundColor: "#3D4A2F", borderRadius: 14, padding: 14, marginTop: 12 }}>
      <Text style={{ color: "#D4AF37", fontWeight: "700" }}>{copy.title}</Text>
      <Text style={{ color: "#E5D4B8", marginTop: 6, lineHeight: 20 }}>{copy.body}</Text>
      <View style={{ flexDirection: "row", marginTop: 12 }}>
        <Pressable onPress={() => setOpen(true)} style={{ minHeight: 44, justifyContent: "center", marginRight: 18 }}>
          <Text style={{ color: "#F5F5DC", fontWeight: "700" }}>Set region</Text>
        </Pressable>
        <Pressable accessibilityLabel="Not now" onPress={() => dismiss()} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: "#C9B48F" }}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
};

export const RegionHeadsUp = () => {
  const stateCode = useHunterProfile((s) => s.stateCode);
  const stateName = useHunterProfile((s) => s.stateName);
  const ecoregion = useHunterProfile((s) => s.ecoregion);
  const huntStateCode = useHunterProfile((s) => s.huntStateCode);
  const huntStateName = useHunterProfile((s) => s.huntStateName);
  const huntEcoregion = useHunterProfile((s) => s.huntEcoregion);
  const huntLabel = useHunterProfile((s) => s.huntLabel);
  const huntDay = useHunterProfile((s) => s.huntDay);
  const home = homePlace({ stateCode, stateName, ecoregion });
  const hunt = activeHunt({
    huntDay,
    huntStateCode,
    huntStateName,
    huntEcoregion,
    huntLabel,
    stateCode,
    stateName,
    ecoregion,
  } as Parameters<typeof activeHunt>[0]);
  const remote = useRemoteConfig((s) => s.copy.regionHeadsUp);
  const text = regionHeadsUp(home, hunt, remote);
  if (!text) return null;
  return (
    <Text style={{ color: "#E5D4B8", marginTop: 8, lineHeight: 20 }}>{text}</Text>
  );
};
