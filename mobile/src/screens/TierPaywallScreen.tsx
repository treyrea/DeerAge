/**
 * Season Pass or Annual Pass, Monthly, and Weekend Pack.
 * Subscription prices come from the RevenueCat "default" offering,
 * or the current offering when "default" is missing.
 * Annual Pass stays off until remote config turns it on. A missing annual
 * product falls back to Season Pass and does not hide the paywall.
 * Weekend Pack is the consumable deerage_scans_10, loaded by product id.
 * A subscription is granted only when CustomerInfo has an active entitlement.
 * A pack is granted only after the server claims that transaction.
 */

import React, { useCallback, useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CommonActions, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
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
  type StoreProduct,
} from "../lib/revenuecatClient";
import { FREE_LIFETIME_ANALYSES, SCAN_PACK_10_ID, type PaywallResultSummary } from "../lib/products";
import { claimScanPack, restoreScanPacks } from "../api/scan-credits";
import { purchaseNotice, purchaseWasCancelled } from "../lib/access";
import { flushOfflineTelemetry, noteRequestFailure } from "../lib/offline-telemetry-client";
import { APPROVED_PRICES } from "../lib/approved-prices";
import { PaywallOffer } from "../components/PaywallOffer";
import {
  ageCallBadge,
  firstResultHeadline,
  keepScanningLabel,
  lowestStorePrice,
  paywallPlacement,
  scanTimeline,
  type StorePrice,
} from "../lib/first-result-paywall";
import { perScanLine, quotaHeadline } from "../lib/pack-deal";
import { ANNUAL_PASS_PRODUCT_ID, paywallDisclosure, paywallOffer, type PaywallPlanId } from "../lib/paywall-offer";
import { RETURN_VISIT_DISMISS, RETURN_VISIT_REASON } from "../lib/return-visit-paywall";
import { reportKeepFree, reportPaywallLoad } from "../lib/paywall-load-report";
import { e2eEnabled } from "../e2e/flags";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { useFairUseAllowance } from "../hooks/useFairUseAllowance";
import { exactAgeCompareOn } from "../lib/exact-age-compare";
import { DEFAULT_PRODUCTS, useRemoteConfig } from "../state/remoteConfig";

type NavigationProp = NativeStackNavigationProp<Record<string, object | undefined>>;

type PaywallRoute = RouteProp<{
  TierPaywall: { reason?: string; placement?: string; resultSummary?: PaywallResultSummary };
}, "TierPaywall">;

interface PlanCard {
  id: PaywallPlanId;
  title: string;
  detail: string;
  priceLabel: string;
  productId: string;
  trialLabel: string | null;
  package: PurchasesPackage | null;
  storeProduct: StoreProduct | null;
}

/** A slow consumable lookup must not hold Season Pass and Monthly. */
const PACK_GRACE_MS = 400;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function pricedPack(result: Awaited<ReturnType<typeof getStoreProducts>>): StoreProduct | null {
  if (!result.ok) return null;
  const match = result.data.find((product) => product.identifier === SCAN_PACK_10_ID) ?? null;
  if (!match?.priceString?.trim()) return null;
  return match;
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
  const placement = paywallPlacement({ reason: route.params?.reason, placement: route.params?.placement });
  const lifetimeUsed = useSubscriptionStore((s) => s.lifetimeAnalysesUsed);
  const applyCustomerInfo = useSubscriptionStore((s) => s.applyCustomerInfo);
  const restore = useSubscriptionStore((s) => s.restore);
  const fairUsePerDay = useFairUseAllowance();
  const paywallHeadline = useRemoteConfig((s) => s.copy.paywallHeadline);
  const paywallSubhead = useRemoteConfig((s) => s.copy.paywallSubhead);
  const proofLine = useRemoteConfig((s) => s.copy.proofLine);
  const proofFootnote = useRemoteConfig((s) => s.copy.proofFootnote);
  const showExactAgeCompare = exactAgeCompareOn(useRemoteConfig((s) => s.flags.showExactAgeCompare));
  const recordsOn = useRemoteConfig((s) => s.flags.preShotRecord);
  const products = useRemoteConfig((s) => s.products) ?? DEFAULT_PRODUCTS;
  const annualPassOn = useRemoteConfig((s) => s.flags.annualPass) === true;
  const annualPassId = products.annualPassId?.trim() || ANNUAL_PASS_PRODUCT_ID;

  const [plans, setPlans] = useState<PlanCard[]>([]);
  const [selected, setSelected] = useState<PaywallPlanId>("season");
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lowestPrice, setLowestPrice] = useState<string | null>(null);
  const [annualPassShown, setAnnualPassShown] = useState(false);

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
      try {
        if (e2eEnabled) {
          const offer = paywallOffer({
            packages: [
              { productId: products.seasonPassId, priceString: APPROVED_PRICES.season },
              { productId: annualPassId, priceString: APPROVED_PRICES.annual },
              { productId: products.monthlyId, priceString: APPROVED_PRICES.monthly },
              { productId: SCAN_PACK_10_ID, priceString: APPROVED_PRICES.scans10 },
            ],
            seasonProductId: products.seasonPassId,
            monthlyProductId: products.monthlyId,
            packProductId: SCAN_PACK_10_ID,
            annualPass: annualPassOn,
            annualProductId: annualPassId,
          });
          if (!active) return;
          setPlans(offer.plans.map((plan) => ({ ...plan, trialLabel: null, package: null, storeProduct: null })));
          setSelected(offer.selected);
          setAnnualPassShown(offer.annualPass);
          setLoading(false);
          return;
        }
        if (!isRevenueCatEnabled()) {
          reportPaywallLoad({
            sdkKeyPresent: false,
            preferredOfferingId: products.offeringId,
            seasonProductId: annualPassOn ? annualPassId : products.seasonPassId,
            monthlyProductId: products.monthlyId,
            packProductId: SCAN_PACK_10_ID,
            offerings: null,
            placement,
          });
          if (active) {
            setError("Subscriptions aren't available in this build.");
            setLoading(false);
          }
          return;
        }
        const offeringsPromise = getOfferings();
        const packPromise = getStoreProducts([SCAN_PACK_10_ID]).then(
          (result) => result,
          () => ({ ok: false as const, reason: "sdk_error" as const }),
        );
        reportPaywallLoad({
          sdkKeyPresent: true,
          preferredOfferingId: products.offeringId,
          seasonProductId: annualPassOn ? annualPassId : products.seasonPassId,
          monthlyProductId: products.monthlyId,
          packProductId: SCAN_PACK_10_ID,
          offerings: offeringsPromise,
          storeProducts: packPromise,
          placement,
        });
        const offerings = await offeringsPromise;
        if (!active) return;
        if (!offerings.ok || !offerings.data.current) {
          setError("Plans couldn't be loaded. Check your connection and try again.");
          setLoading(false);
          return;
        }
        const current = offerings.data.current;
        const planOffering = offerings.data.all[products.offeringId] ?? current;
        await trackPaywallImpression(planOffering);
        if (!active) return;
        const packages = planOffering.availablePackages;
        const subscriptionPriced = packages.map((pkg) => ({
          productId: pkg.product.identifier,
          priceString: pkg.product.priceString ?? "",
        }));

        const show = (packProduct: StoreProduct | null, choose: boolean) => {
          const priced = [...subscriptionPriced];
          if (packProduct) {
            priced.push({ productId: packProduct.identifier, priceString: packProduct.priceString ?? "" });
          }
          const offer = paywallOffer({
            packages: priced,
            seasonProductId: products.seasonPassId,
            monthlyProductId: products.monthlyId,
            packProductId: SCAN_PACK_10_ID,
            annualPass: annualPassOn,
            annualProductId: annualPassId,
          });
          const eachScan = packProduct ? perScanLine(packProduct.price, packProduct.priceString ?? "") : null;
          const next = offer.plans.map((plan) => {
            const pkg = plan.id === "pack"
              ? null
              : packages.find((item) => item.product.identifier === plan.productId) ?? null;
            return {
              ...plan,
              eachScan: plan.id === "pack" ? eachScan : null,
              trialLabel: pkg ? trialCopy(pkg, plan.priceLabel) : null,
              package: pkg,
              storeProduct: plan.id === "pack" ? packProduct : null,
            };
          });
          const prices: StorePrice[] = [];
          const keep = (id: string, price: unknown, priceString: unknown) => {
            if (id !== offer.primaryProductId && id !== products.monthlyId && id !== SCAN_PACK_10_ID) return;
            if (typeof price !== "number" || typeof priceString !== "string") return;
            prices.push({ price, priceString });
          };
          for (const pkg of packages) keep(pkg.product.identifier, pkg.product.price, pkg.product.priceString ?? "");
          if (packProduct) keep(packProduct.identifier, packProduct.price, packProduct.priceString ?? "");
          if (!active) return;
          setPlans(next);
          setLowestPrice(lowestStorePrice(prices));
          setAnnualPassShown(offer.annualPass);
          if (choose) setSelected(offer.selected);
          setLoading(false);
        };

        const raced = await Promise.race([
          packPromise.then((result) => ({ ready: true as const, result })),
          delay(PACK_GRACE_MS).then(() => ({ ready: false as const, result: null })),
        ]);
        if (!active) return;
        if (raced.ready) {
          show(pricedPack(raced.result), true);
          return;
        }
        show(null, true);
        const late = pricedPack(await packPromise);
        if (late) show(late, false);
      } catch {
        if (!active) return;
        setError("Plans couldn't be loaded. Check your connection and try again.");
        setLoading(false);
      }
    };
    void load();

    const unsubscribe = addCustomerInfoUpdateListener((info) => {
      if (applyCustomerInfo(info)) close();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [annualPassId, annualPassOn, applyCustomerInfo, close, placement, products.offeringId, products.seasonPassId, products.monthlyId]);

  const season = plans.find((plan) => plan.id === "season") ?? null;
  const selectedPlan = plans.find((plan) => plan.id === selected) ?? null;
  const firstResult = placement === "first_result";
  const returnVisit = route.params?.reason === RETURN_VISIT_REASON;
  const quietDismiss = firstResult;
  const headline = firstResult
    ? firstResultHeadline(summary?.headline)
    : placement === "quota" || returnVisit
      ? quotaHeadline(Boolean(summary), paywallHeadline)
      : (paywallHeadline || "Keep aging deer");
  const timeline = placement === "first_result" || placement === "quota"
    ? scanTimeline({
      remainingFree: Math.max(0, FREE_LIFETIME_ANALYSES - lifetimeUsed),
      lowestPrice,
      known: summary ? ageCallBadge(summary.headline, summary.call) : null,
    })
    : null;

  const buyPlan = async (pkg: PurchasesPackage | null) => {
    if (!pkg) {
      setError("This plan isn't available for purchase yet.");
      return;
    }
    setPurchasing(true);
    setError(null);
    const result = await purchasePackage(pkg);
    setPurchasing(false);
    if (!result.ok) {
      noteRequestFailure("purchase", result.error);
      const notice = purchaseNotice(String(result.error ?? ""));
      if (notice) setError(notice);
      return;
    }
    flushOfflineTelemetry();
    const entitled = applyCustomerInfo(result.data);
    if (!entitled) {
      setError("The App Store finished, but no active plan came back. Use Restore if you were charged.");
      return;
    }
    softPulse();
    close();
  };

  const buyPack = async (plan: PlanCard) => {
    if (!plan.storeProduct) {
      setError("This plan isn't available for purchase yet.");
      return;
    }
    setPurchasing(true);
    setError(null);
    const result = await purchaseStoreProduct(plan.storeProduct);
    if (!result.ok) {
      setPurchasing(false);
      noteRequestFailure("purchase", result.error);
      if (!purchaseWasCancelled(result.error)) setError("No scans were added.");
      return;
    }
    flushOfflineTelemetry();
    const transactionId = result.data.transaction?.transactionIdentifier ?? "";
    const claimed = await claimScanPack(result.data.productIdentifier || plan.productId, transactionId);
    setPurchasing(false);
    if (!claimed.ok) {
      setError("The App Store finished, but the scans haven't been added yet. Tap Restore when you have a signal.");
      return;
    }
    softPulse();
    close();
  };

  const buy = async () => {
    if (!selectedPlan) {
      setError("This plan isn't available for purchase yet.");
      return;
    }
    if (selectedPlan.id === "pack") {
      await buyPack(selectedPlan);
      return;
    }
    await buyPlan(selectedPlan.package);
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
    setError("No active subscription or weekend pack was found for this Apple ID.");
  };

  return (
    <PaywallOffer
      topInset={insets.top}
      bottomInset={insets.bottom}
      quietDismiss={quietDismiss}
      restoring={restoring}
      onClose={close}
      onRestore={() => void onRestore()}
      dismissLabel={returnVisit ? RETURN_VISIT_DISMISS : null}
      summary={summary}
      headline={headline}
      firstResult={firstResult}
      showMomentLine={Boolean(summary) && !firstResult && placement !== "quota"}
      showPlanNotes={!summary && !firstResult && placement !== "quota"}
      timeline={timeline}
      seasonAvailable={Boolean(season)}
      annualPass={annualPassShown}
      subhead={paywallSubhead}
      fairUsePerDay={fairUsePerDay}
      recordsOn={recordsOn}
      plans={plans}
      selected={selected}
      onSelect={setSelected}
      loading={loading}
      error={error}
      purchasing={purchasing}
      onBuy={() => void buy()}
      keepScanningLabel={firstResult ? keepScanningLabel(Math.max(0, FREE_LIFETIME_ANALYSES - lifetimeUsed)) : null}
      onKeepScanning={() => {
        reportKeepFree();
        close();
      }}
      disclosure={selectedPlan ? paywallDisclosure(selectedPlan.id, annualPassShown) : null}
      proofLine={proofLine}
      proofFootnote={proofFootnote}
      showExactAgeCompare={showExactAgeCompare}
    />
  );
};
