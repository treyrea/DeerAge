/**
 * Three steps, then the camera. No account.
 * The last step is a compact sample plus the free-scan timeline.
 */

import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { OnboardingFinaleView } from "../components/OnboardingFinaleView";
import { scanTimeline } from "../lib/first-result-paywall";
import { loadLowestPlanPrice } from "../lib/lowest-plan-price";
import { logOnboarding } from "../lib/onboarding-log";
import {
  finaleModel,
  initialOnboardingAnswers,
  nextIntroLatch,
  onboardingStepId,
  type OnboardingAnswers,
} from "../lib/onboarding-funnel";
import { GOALS, LAND, STATES, TEXAS_REGIONS } from "../lib/onboarding-states";
import { FREE_LIFETIME_ANALYSES } from "../lib/products";
import { goalToMinimumAge, speciesForEcoregion, useHunterProfile, type HuntGoal, type LandType } from "../state/hunterProfile";
import { useDeerScoringStore } from "../state/deerScoringStore";
import { useSubscriptionStore } from "../state/subscriptionStore";

type Nav = NativeStackNavigationProp<Record<string, object | undefined>>;

function legacyRegion(ecoregion: string): "midwest" | "south" | "northeast" | "west" {
  const value = ecoregion.toLowerCase();
  if (value.includes("mule") || value.includes("west")) return "west";
  if (value.includes("northeast") || value.includes("mid-atlantic")) return "northeast";
  if (value.includes("midwest") || value.includes("plains")) return "midwest";
  return "south";
}

function safeLog(input: Parameters<typeof logOnboarding>[0]) {
  try {
    logOnboarding(input);
  } catch {
    // The next step still opens.
  }
}

export const OnboardingScreen = () => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<{ Onboarding: { edit?: boolean } }, "Onboarding">>();
  const editing = Boolean(route.params?.edit);
  const insets = useSafeAreaInsets();
  const saved = useHunterProfile();
  const setPropertyRules = useDeerScoringStore((s) => s.setPropertyRules);
  const [step, setStep] = useState(0);
  const [hydrated, setHydrated] = useState(() => useSubscriptionStore.persist.hasHydrated());
  const [lowestPrice, setLowestPrice] = useState<string | null>(null);
  const introSeen = useSubscriptionStore((s) => s.scanIntroSeen);
  const entitled = useSubscriptionStore((s) => s.entitled);
  const scanCredits = useSubscriptionStore((s) => s.scanCredits);
  const initial = initialOnboardingAnswers(saved, (code) => STATES.find((state) => state.code === code));
  const presetRef = useRef<OnboardingAnswers>(initial);
  const [stateCode, setStateCode] = useState(initial.stateCode);
  const chosen = STATES.find((state) => state.code === stateCode) ?? STATES[0];
  const [ecoregion, setEcoregion] = useState(initial.ecoregion);
  const [landType, setLandType] = useState<LandType>(saved.landType);
  const [goal, setGoal] = useState<HuntGoal>(initial.goal);
  const [introLatched, setIntroLatched] = useState<boolean | null>(() => {
    if (!useSubscriptionStore.persist.hasHydrated()) return null;
    const state = useSubscriptionStore.getState();
    return nextIntroLatch(null, {
      alreadyShown: state.scanIntroSeen,
      entitled: state.entitled,
      scanCredits: state.scanCredits,
      editing,
      hydrated: true,
    });
  });
  const markedIntro = useRef(false);

  const selectState = (code: string) => {
    const next = STATES.find((state) => state.code === code);
    if (!next) return;
    setStateCode(code);
    setEcoregion(code === "TX" ? (ecoregion && TEXAS_REGIONS.includes(ecoregion) ? ecoregion : TEXAS_REGIONS[2]) : next.ecoregion);
  };

  const answers = (): OnboardingAnswers => ({
    stateCode,
    ecoregion: stateCode === "TX" ? ecoregion : chosen.ecoregion,
    goal,
  });

  const note = (input: Parameters<typeof logOnboarding>[0]) => {
    if (editing) return;
    safeLog(input);
  };

  useEffect(() => {
    if (editing) return;
    const id = onboardingStepId(step);
    if (id) safeLog({ action: "viewed", step: id });
  }, [editing, step]);

  useEffect(() => {
    if (hydrated) return undefined;
    if (useSubscriptionStore.persist.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }
    return useSubscriptionStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);

  useEffect(() => {
    let active = true;
    void loadLowestPlanPrice().then((price) => {
      if (active && price) setLowestPrice(price);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const next = nextIntroLatch(introLatched, {
      alreadyShown: introSeen,
      entitled,
      scanCredits,
      editing,
      hydrated,
    });
    if (next !== introLatched) setIntroLatched(next);
  }, [introLatched, introSeen, entitled, scanCredits, editing, hydrated]);

  useEffect(() => {
    if (step !== 2 || introLatched !== true || markedIntro.current) return;
    markedIntro.current = true;
    useSubscriptionStore.getState().markScanIntroSeen();
  }, [step, introLatched]);

  const intro = scanTimeline({ remainingFree: FREE_LIFETIME_ANALYSES, lowestPrice });
  const finale = finaleModel(introLatched);

  const finish = () => {
    const region = stateCode === "TX" ? ecoregion : chosen.ecoregion;
    useHunterProfile.getState().complete({
      stateCode,
      stateName: chosen.name,
      ecoregion: region,
      landType,
      goal,
    });
    setPropertyRules({
      minimumShooterAge: goalToMinimumAge(goal),
      species: speciesForEcoregion(region),
      region: legacyRegion(region),
    });
    const opensCamera = !(editing && navigation.canGoBack());
    if (opensCamera) {
      note({ action: "completed", preset: presetRef.current, chosen: answers() });
    }
    if (!opensCamera) {
      navigation.goBack();
      return;
    }
    navigation.reset({
      index: 1,
      routes: [{ name: "HomeMain" }, { name: "QuickCheckCamera" }],
    });
  };

  const advance = () => {
    const id = onboardingStepId(step);
    if (!id || step >= 2) return;
    note({ action: "continued", step: id, preset: presetRef.current, chosen: answers() });
    setStep(step + 1);
  };

  if (step === 2) {
    return (
      <OnboardingFinaleView
        topInset={insets.top}
        bottomInset={insets.bottom}
        model={finale}
        steps={intro.steps}
        onPress={() => {
          if (!finale.buttonEnabled) return;
          note({ action: "continued", step: "sample", preset: presetRef.current, chosen: answers() });
          finish();
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#2B3420", paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ paddingHorizontal: 24, paddingTop: 12 }}>
        <Text style={{ color: "#D4AF37", fontWeight: "700" }}>{step + 1} of 3</Text>
        <Text style={{ color: "#F5F5DC", fontSize: 28, fontWeight: "800", marginTop: 8 }}>
          {step === 0 ? "Where's home?" : "What are you looking for?"}
        </Text>
        <Text style={{ color: "#E5D4B8", marginTop: 6 }}>
          {step === 0
            ? "This is where you live. The camera opens next. A hunt region is optional."
            : "This sets the shoot or let-walk line. You can change it later in Settings."}
        </Text>
      </View>

      {step === 0 ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {STATES.map((state) => {
              const on = state.code === stateCode;
              return (
                <Pressable
                  key={state.code}
                  onPress={() => selectState(state.code)}
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                    borderRadius: 20,
                    margin: 4,
                    backgroundColor: on ? "#D4AF37" : "#3D4A2F",
                  }}
                >
                  <Text style={{ color: on ? "#1a1f16" : "#F5F5DC", fontWeight: "700" }}>{state.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {stateCode === "TX" ? (
            <View style={{ marginTop: 16 }}>
              <Text style={{ color: "#D4AF37", fontWeight: "700", marginBottom: 8 }}>Texas region</Text>
              {TEXAS_REGIONS.map((region) => {
                const on = region === ecoregion;
                return (
                  <Pressable key={region} onPress={() => setEcoregion(region)} style={{ paddingVertical: 10 }}>
                    <Text style={{ color: on ? "#D4AF37" : "#F5F5DC", fontWeight: on ? "800" : "500" }}>{region}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={{ color: "#E5D4B8", marginTop: 16 }}>Region: {chosen.ecoregion}</Text>
          )}
        </ScrollView>
      ) : null}

      {step === 1 ? (
        <View style={{ padding: 24 }}>
          <Text style={{ color: "#D4AF37", fontWeight: "700", marginBottom: 8 }}>Land</Text>
          {LAND.map((item) => (
            <Pressable key={item.id} onPress={() => setLandType(item.id)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: landType === item.id ? "#D4AF37" : "#F5F5DC", fontSize: 18, fontWeight: "700" }}>{item.label}</Text>
            </Pressable>
          ))}
          <Text style={{ color: "#D4AF37", fontWeight: "700", marginTop: 16, marginBottom: 8 }}>Goal</Text>
          {GOALS.map((item) => (
            <Pressable key={item.id} onPress={() => setGoal(item.id)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: goal === item.id ? "#D4AF37" : "#F5F5DC", fontSize: 18, fontWeight: "700" }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ padding: 24 }}>
        <Pressable
          testID="onboarding-continue"
          onPress={advance}
          style={{ backgroundColor: "#D4AF37", borderRadius: 14, paddingVertical: 16, alignItems: "center" }}
        >
          <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>Continue</Text>
        </Pressable>
      </View>
    </View>
  );
};
