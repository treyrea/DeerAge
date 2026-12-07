import React from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { HitListView } from "../components/HitListView";
import { buckGlance } from "../lib/hit-list";
import { softPulse } from "../lib/haptics";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useHitList } from "../state/hitListStore";

type NavigationProp = NativeStackNavigationProp<any>;

export function HitListScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const bucks = useHitList((s) => s.bucks);
  const minimum = useDeerScoringStore((s) => s.propertyRules.minimumShooterAge);
  const rows = bucks.map((buck) => {
    const glance = buckGlance(buck, minimum);
    return {
      id: buck.id,
      name: buck.name,
      photo: glance.hero,
      call: glance.callLabel,
      seen: glance.lastSeen,
    };
  });

  return (
    <View style={{ flex: 1, backgroundColor: "#121410", paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 12 }}>
        <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={26} color="#E6E0D4" />
        </Pressable>
        <Text style={{ color: "#E6E0D4", fontSize: 20, fontWeight: "800", marginLeft: 4 }}>Hit list</Text>
      </View>
      <HitListView
        rows={rows}
        onOpen={(id) => {
          softPulse();
          navigation.navigate("Buck", { buckId: id });
        }}
        onName={() => {
          softPulse();
          navigation.navigate("NameBuck");
        }}
      />
    </View>
  );
}
