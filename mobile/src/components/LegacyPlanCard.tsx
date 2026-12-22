import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { getOfferings } from "../lib/revenuecatClient";
import { ANNUAL_PASS_PRODUCT_ID, DEFAULT_OFFERING_ID, isLegacyProduct, SEASON_PASS_PRODUCT_ID } from "../lib/products";
import { primaryPassName } from "../lib/paywall-offer";
import { useCommunityStore } from "../state/communityStore";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { useRemoteConfig } from "../state/remoteConfig";
import { HOME_BANNER_PRIORITY } from "../lib/home-banners";
import { useBannerShown, useHomeBanner } from "./HomeBannerStack";
import { softPulse } from "../lib/haptics";

type NavigationProp = NativeStackNavigationProp<Record<string, object | undefined>>;

export const LegacyPlanCard = () => {
  const navigation = useNavigation<NavigationProp>();
  const activeProductIds = useSubscriptionStore((s) => s.activeProductIds);
  const dismissed = useCommunityStore((s) => s.legacyCardDismissed);
  const dismiss = useCommunityStore((s) => s.dismissLegacyCard);
  const legacyOn = useRemoteConfig((s) => s.flags.legacyCard);
  const annualPassOn = useRemoteConfig((s) => s.flags.annualPass) === true;
  const annualPassId = useRemoteConfig((s) => s.products.annualPassId) || ANNUAL_PASS_PRODUCT_ID;
  const onLegacyPlan = activeProductIds.some((id) => isLegacyProduct(id));
  const [seasonPrice, setSeasonPrice] = useState<string | null>(null);
  const [annualShown, setAnnualShown] = useState(false);

  useEffect(() => {
    if (!legacyOn || !onLegacyPlan || dismissed) return;
    let active = true;
    void getOfferings().then((result) => {
      if (!active || !result.ok) return;
      const offering = result.data.all[DEFAULT_OFFERING_ID] ?? result.data.current;
      const packages = offering?.availablePackages ?? [];
      const annual = annualPassOn
        ? packages.find((pkg) => pkg.product.identifier === annualPassId)
        : undefined;
      const season = packages.find((pkg) => pkg.product.identifier === SEASON_PASS_PRODUCT_ID);
      const annualLabel = annual?.product.priceString?.trim() ?? "";
      const seasonLabel = season?.product.priceString?.trim() ?? "";
      const label = annualLabel || seasonLabel;
      if (label) {
        setSeasonPrice(label);
        setAnnualShown(Boolean(annualLabel));
      }
    });
    return () => {
      active = false;
    };
  }, [annualPassId, annualPassOn, dismissed, legacyOn, onLegacyPlan]);

  const wants = Boolean(legacyOn && onLegacyPlan && !dismissed);
  useHomeBanner("legacy", HOME_BANNER_PRIORITY.legacy, wants);
  const shown = useBannerShown("legacy");
  if (!wants || !shown) return null;

  return (
    <View style={{
      backgroundColor: "#3D4A2F",
      borderRadius: 14,
      padding: 14,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: "#D4AF37",
    }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Ionicons name="shield-checkmark" size={22} color="#D4AF37" />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={{ color: "#F5F5DC", fontWeight: "700", fontSize: 16 }}>Your plan still works.</Text>
          <Text style={{ color: "#E5D4B8", fontSize: 14, marginTop: 6, lineHeight: 20 }}>
            {annualShown
              ? `You keep full access on the plan you already have. Annual Pass is available too${seasonPrice ? ` at ${seasonPrice}` : ""}. It bills every year and auto-renews unless you cancel.`
              : `You keep full access on the plan you already have. Season Pass is available too${seasonPrice ? ` at ${seasonPrice}` : ""}. It does not renew and has no trial.`}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            softPulse();
            dismiss();
          }}
          hitSlop={10}
          accessibilityLabel="Dismiss"
        >
          <Ionicons name="close" size={18} color="#E5D4B8" />
        </Pressable>
      </View>
      <Pressable
        onPress={() => {
          softPulse();
          navigation.navigate("TierPaywall", { reason: "season" });
        }}
        style={{
          marginTop: 12,
          backgroundColor: "rgba(212, 175, 55, 0.15)",
          borderRadius: 10,
          paddingVertical: 10,
          alignItems: "center",
        }}
      >
        <Text style={{ color: "#D4AF37", fontWeight: "700" }}>{`See ${primaryPassName(annualShown)}`}</Text>
      </Pressable>
    </View>
  );
};
