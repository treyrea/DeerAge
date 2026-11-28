/**
 * Season Pass and Monthly. Prices come from the RevenueCat "default" offering,
 * or the current offering when "default" is missing.
 * Nothing is granted unless CustomerInfo contains an active entitlement.
 */

import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { CommonActions, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { softPulse } from "../lib/haptics";
import type { PurchasesPackage } from "react-native-purchases";
import {
  addCustomerInfoUpdateListener,
  getOfferings,
  getStoreProducts,
  isRevenueCatEnabled,
  purchasePackage,
  purchaseStoreProduct,
  trackPaywallImpression,
} from "../lib/revenuecatClient";
import {
  SCAN_PACK_IDS,
  type PaywallResultSummary,
} from "../lib/products";
import { claimScanPack, restoreScanPacks } from "../api/scan-credits";
import { purchaseNotice } from "../lib/access";
import { APPROVED_PRICES } from "../lib/approved-prices";
import { scanPackOffers } from "../lib/fair-use-limit";
import { MOMENT_VALUE_PROP, paywallOffer } from "../lib/paywall-offer";
import { e2eEnabled } from "../e2e/flags";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { useFairUseAllowance } from "../hooks/useFairUseAllowance";
import { DEFAULT_PRODUCTS, useRemoteConfig } from "../state/remoteConfig";

type NavigationProp = NativeStackNavigationProp<Record<string, object | undefined>>;

type PaywallRoute = RouteProp<{
  TierPaywall: { reason?: string; resultSummary?: PaywallResultSummary };
}, "TierPaywall">;

type PackOffer = {
  id: string;
  scans: number;
  priceLabel: string;
  product: Parameters<typeof purchaseStoreProduct>[0];
};

interface PlanCard {
  id: "season" | "monthly";
  title: string;
  detail: string;
  priceLabel: string;
  trialLabel: string | null;
  package: PurchasesPackage | null;
}

function trialCopy(pkg: PurchasesPackage, priceLabel: string): string | null {
  const intro = pkg.product.introPrice;
  if (!intro) return null;
  if (intro.price === 0) {
    const count = intro.periodNumberOfUnits ?? 1;
    if (intro.periodUnit === "DAY") return `${count}-day free trial, then ${priceLabel}`;
    if (intro.periodUnit === "WEEK") return `${count}-week free trial, then ${priceLabel}`;
    return `Free trial, then ${priceLabel}`;
  }
  return `${intro.priceString} to start, then ${priceLabel}`;
}

export const TierPaywallScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<PaywallRoute>();
  const insets = useSafeAreaInsets();
  const summary = route.params?.resultSummary;
  const applyCustomerInfo = useSubscriptionStore((s) => s.applyCustomerInfo);
  const restore = useSubscriptionStore((s) => s.restore);
  const fairUsePerDay = useFairUseAllowance();
  const paywallHeadline = useRemoteConfig((s) => s.copy.paywallHeadline);
  const paywallSubhead = useRemoteConfig((s) => s.copy.paywallSubhead);
  const recordsOn = useRemoteConfig((s) => s.flags.preShotRecord);
  const products = useRemoteConfig((s) => s.products) ?? DEFAULT_PRODUCTS;

  const [season, setSeason] = useState<PlanCard | null>(null);
  const [monthly, setMonthly] = useState<PlanCard | null>(null);
  const [selected, setSelected] = useState<"season" | "monthly">("season");
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packs, setPacks] = useState<PackOffer[]>([]);
  const [buyingPack, setBuyingPack] = useState(false);

  const close = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: "HomeMain" }] }));
  }, [navigation]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (e2eEnabled) {
        const offer = paywallOffer({
          packages: [
            { productId: products.seasonPassId, priceString: APPROVED_PRICES.season },
            { productId: products.monthlyId, priceString: APPROVED_PRICES.monthly },
          ],
          seasonProductId: products.seasonPassId,
          monthlyProductId: products.monthlyId,
        });
        const seasonPlan = offer.plans.find((plan) => plan.id === "season");
        const monthlyPlan = offer.plans.find((plan) => plan.id === "monthly");
        setSeason(seasonPlan ? { ...seasonPlan, trialLabel: null, package: null } : null);
        setMonthly(monthlyPlan ? { ...monthlyPlan, trialLabel: null, package: null } : null);
        setSelected(offer.selected);
        setPacks([
          { id: "deerage_scans_10", scans: 10, priceLabel: APPROVED_PRICES.scans10, product: undefined as never },
          { id: "deerage_scans_30", scans: 30, priceLabel: APPROVED_PRICES.scans30, product: undefined as never },
        ]);
        setLoading(false);
        return;
      }
      if (!isRevenueCatEnabled()) {
        if (active) {
          setError("Subscriptions aren't available in this build.");
          setLoading(false);
        }
        return;
      }
      const offerings = await getOfferings();
      if (!active) return;
      if (!offerings.ok || !offerings.data.current) {
        setError("Plans couldn't be loaded. Check your connection and try again.");
        setLoading(false);
        return;
      }
      const current = offerings.data.current;
      const planOffering = offerings.data.all[products.offeringId] ?? current;
      await trackPaywallImpression(planOffering);
      const packages = planOffering.availablePackages;
      const offer = paywallOffer({
        packages: packages.map((pkg) => ({
          productId: pkg.product.identifier,
          priceString: pkg.product.priceString ?? "",
        })),
        seasonProductId: products.seasonPassId,
        monthlyProductId: products.monthlyId,
      });
      const seasonPackage = packages.find((pkg) => pkg.product.identifier === products.seasonPassId) ?? null;
      const monthlyPackage = packages.find((pkg) => pkg.product.identifier === products.monthlyId) ?? null;
      const seasonPlan = offer.plans.find((plan) => plan.id === "season");
      const monthlyPlan = offer.plans.find((plan) => plan.id === "monthly");
      setSeason(seasonPlan ? {
        ...seasonPlan,
        trialLabel: seasonPackage ? trialCopy(seasonPackage, seasonPlan.priceLabel) : null,
        package: seasonPackage,
      } : null);
      setMonthly(monthlyPlan ? {
        ...monthlyPlan,
        trialLabel: monthlyPackage ? trialCopy(monthlyPackage, monthlyPlan.priceLabel) : null,
        package: monthlyPackage,
      } : null);
      setSelected(offer.selected);
      const storeProducts = await getStoreProducts([...SCAN_PACK_IDS]);
      if (!active) return;
      if (storeProducts.ok) setPacks(scanPackOffers(storeProducts.data));
      setLoading(false);
    };
    void load();

    const unsubscribe = addCustomerInfoUpdateListener((info) => {
      if (applyCustomerInfo(info)) close();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [applyCustomerInfo, close, products.offeringId, products.seasonPassId, products.monthlyId]);

  const selectedPlan = selected === "season" ? season : monthly;

  const buy = async (pkg: PurchasesPackage | null) => {
    if (!pkg) {
      setError("This plan isn't available for purchase yet.");
      return;
    }
    setPurchasing(true);
    setError(null);
    const result = await purchasePackage(pkg);
    setPurchasing(false);
    if (!result.ok) {
      const notice = purchaseNotice(String(result.error ?? ""));
      if (notice) setError(notice);
      return;
    }
    const entitled = applyCustomerInfo(result.data);
    if (!entitled) {
      setError("The App Store finished, but no active plan came back. Use Restore if you were charged.");
      return;
    }
    softPulse();
    close();
  };

  const buyPack = async (offer: PackOffer) => {
    setBuyingPack(true);
    setError(null);
    const result = await purchaseStoreProduct(offer.product);
    if (!result.ok) {
      setBuyingPack(false);
      setError("No scans were added.");
      return;
    }
    const transactionId = result.data.transaction?.transactionIdentifier ?? "";
    const claimed = await claimScanPack(result.data.productIdentifier || offer.id, transactionId);
    setBuyingPack(false);
    if (!claimed.ok) {
      setError("The App Store finished, but the scans haven't been added yet. Tap Restore when you have a signal.");
      return;
    }
    softPulse();
    close();
  };

  const onRestore = async () => {
    setRestoring(true);
    setError(null);
    const result = await restore();
    const packsRestored = await restoreScanPacks();
    setRestoring(false);
    if (!result.ok && !packsRestored.ok) {
      setError("Couldn't reach the App Store to restore. Try again when you have a signal.");
      return;
    }
    if (result.entitled) {
      softPulse();
      close();
      return;
    }
    if (packsRestored.ok && (packsRestored.credits ?? 0) > 0) {
      setError(null);
      softPulse();
      close();
      return;
    }
    setError("No active subscription was found for this Apple ID.");
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#1a1f16" }}>
      <LinearGradient colors={["#2B3420", "#1a1f16"]} style={{ flex: 1, paddingTop: insets.top }}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable testID="paywall-close" accessibilityLabel="Close" onPress={close} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="close" size={28} color="#F5F5DC" />
          </Pressable>
          <Pressable onPress={() => void onRestore()} disabled={restoring} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
            {restoring ? <ActivityIndicator color="#D4AF37" /> : <Text style={{ color: "#D4AF37", fontWeight: "700" }}>Restore</Text>}
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 28 }}>
          {summary ? (
            <View style={{ backgroundColor: "#3D4A2F", borderRadius: 16, padding: 14, marginBottom: 18, flexDirection: "row" }}>
              {summary.imageUri ? (
                <Image source={{ uri: summary.imageUri }} style={{ width: 72, height: 72, borderRadius: 10, marginRight: 12 }} />
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#D4AF37", fontSize: 12, fontWeight: "700" }}>YOUR RESULT</Text>
                <Text style={{ color: "#F5F5DC", fontSize: 20, fontWeight: "800", marginTop: 2 }}>{summary.headline}</Text>
                <Text style={{ color: "#E5D4B8", marginTop: 2 }}>
                  {summary.call}
                  {typeof summary.confidence === "number" && summary.confidence > 0 ? ` · ${summary.confidence}%` : ""}
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={{ color: "#F5F5DC", fontSize: 28, fontWeight: "800" }}>{paywallHeadline || "Keep aging deer"}</Text>
          {summary ? (
            <Text style={{ color: "#D4AF37", marginTop: 8, marginBottom: 18, lineHeight: 20 }}>{MOMENT_VALUE_PROP}</Text>
          ) : (
            <>
              <Text style={{ color: season ? "#D4AF37" : "#E5D4B8", marginTop: 8, lineHeight: 20 }}>
                {season
                  ? "One payment covers the rest of the season. Monthly bills every month."
                  : (paywallSubhead || `Three free analyses are included. A plan is everyday use: ${fairUsePerDay} analyses a day, and the fair-use cap resets tomorrow.`)}
              </Text>
              {season ? (
                <Text style={{ color: "#E5D4B8", marginTop: 6, marginBottom: recordsOn ? 8 : 18, lineHeight: 20 }}>
                  {paywallSubhead || `A plan is everyday use: ${fairUsePerDay} analyses a day, and the fair-use cap resets tomorrow.`}
                </Text>
              ) : <View style={{ height: recordsOn ? 8 : 18 }} />}
            </>
          )}
          {recordsOn ? (
            <Text style={{ color: "#E5D4B8", marginBottom: 18, lineHeight: 20 }}>
              A plan includes every pre-shot record. The most recent record stays free.
            </Text>
          ) : null}

          {loading ? <ActivityIndicator color="#D4AF37" /> : null}

          {[season, monthly].filter((plan): plan is PlanCard => plan !== null).map((plan) => {
            const isSelected = selected === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => setSelected(plan.id)}
                style={{
                  borderRadius: 16,
                  padding: 16,
                  marginBottom: 12,
                  backgroundColor: isSelected ? "#3D4A2F" : "#24301c",
                  borderWidth: 2,
                  borderColor: isSelected ? "#D4AF37" : "#3D4A2F",
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: "#F5F5DC", fontSize: 18, fontWeight: "800" }}>{plan.title}</Text>
                  <Text style={{ color: "#D4AF37", fontSize: 18, fontWeight: "800" }}>{plan.priceLabel || "Unavailable"}</Text>
                </View>
                <Text style={{ color: "#E5D4B8", marginTop: 4 }}>{plan.detail}</Text>
                {plan.trialLabel ? <Text style={{ color: "#bbf7d0", marginTop: 6 }}>{plan.trialLabel}</Text> : null}
                {plan.id === "season" ? <Text style={{ color: "#D4AF37", marginTop: 6, fontSize: 12, fontWeight: "700" }}>BEST FOR THE SEASON</Text> : null}
              </Pressable>
            );
          })}

          {error ? <Text style={{ color: "#fecaca", textAlign: "center", marginVertical: 8 }}>{error}</Text> : null}

          <Pressable
            onPress={() => void buy(selectedPlan?.package ?? null)}
            disabled={purchasing || loading}
            style={{ backgroundColor: "#D4AF37", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 8 }}
          >
            {purchasing ? <ActivityIndicator color="#1a1f16" /> : (
              <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>
                {selectedPlan?.priceLabel ? `Continue with ${selectedPlan.title}` : "Plan unavailable"}
              </Text>
            )}
          </Pressable>

          {packs.length > 0 ? (
            <View style={{ marginTop: 18 }}>
              <Text style={{ color: "#C9B48F", textAlign: "center", fontSize: 13 }}>Or a few scans, no plan</Text>
              {packs.map((offer) => (
                <Pressable
                  key={offer.id}
                  onPress={() => void buyPack(offer)}
                  disabled={buyingPack || purchasing}
                  style={{ marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#24301c" }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ color: "#E5D4B8", fontWeight: "600" }}>{offer.scans} scans</Text>
                    <Text style={{ color: "#D4AF37", fontWeight: "700" }}>{offer.priceLabel}</Text>
                  </View>
                </Pressable>
              ))}
              {buyingPack ? <ActivityIndicator color="#D4AF37" style={{ marginTop: 8 }} /> : null}
            </View>
          ) : null}

          {/* Old Scout / Hunter / Trophy / Outfitter plans stay on sale and
              restorable, but they are no longer merchandised on this paywall. */}
        </ScrollView>
      </LinearGradient>
    </View>
  );
};
