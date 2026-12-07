import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { readAdMeasurementState } from "../lib/metaAttribution";
import { softPulse } from "../lib/haptics";
import {
  HEARD_ABOUT_DELAY_MS,
  HEARD_ABOUT_OPTIONS,
  HEARD_ABOUT_THANKS_MS,
  recordHeardAbout,
  shouldShowHeardAboutOnHome,
  shouldShowHeardAboutOnResult,
  useHeardAboutStore,
  type HeardAboutValue,
} from "../lib/heardAbout";
import { useSubscriptionStore } from "../state/subscriptionStore";
import { CREAM, GOLD } from "../theme/contrast";

const CARD_GREEN = "#1F2A18";
const TILE_GREEN = "#3D4A2F";

const cardStyle = {
  backgroundColor: CARD_GREEN,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: GOLD,
  paddingHorizontal: 14,
  paddingVertical: 12,
  marginTop: 16,
  marginBottom: 8,
} as const;

/**
 * Inline question. Not a modal. One tap answers. Skip counts.
 * On a result it waits 4s and stays down while a paywall, Apple's tracking
 * prompt, or the rating sheet is in play. On Home it shows only after he
 * left a result without answering.
 */
export function HeardAboutCard({
  placement,
  paywallUp,
  ratingRequestedHere = false,
  ratingSettled = true,
  resetKey = "",
}: {
  placement: "result" | "home";
  paywallUp: boolean;
  ratingRequestedHere?: boolean;
  ratingSettled?: boolean;
  resetKey?: string;
}) {
  const entitled = useSubscriptionStore((s) => s.entitled);
  const answer = useHeardAboutStore((s) => s.answer);
  const leftResultUnanswered = useHeardAboutStore((s) => s.leftResultUnanswered);
  const [hydrated, setHydrated] = useState(() => useHeardAboutStore.persist.hasHydrated());
  const [attSettled, setAttSettled] = useState(false);
  const [delayReady, setDelayReady] = useState(false);
  const [phase, setPhase] = useState<"ask" | "thanks" | "hidden">("ask");
  const gateKey = `${resetKey}:${paywallUp ? "1" : "0"}`;
  const [seenGate, setSeenGate] = useState(gateKey);
  if (seenGate !== gateKey) {
    setSeenGate(gateKey);
    setDelayReady(false);
  }

  useEffect(() => {
    if (hydrated) return undefined;
    if (useHeardAboutStore.persist.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }
    return useHeardAboutStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);

  const watchAtt = entitled && !answer && (placement === "result" || leftResultUnanswered);
  useEffect(() => {
    if (!watchAtt) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      void readAdMeasurementState().then((status) => {
        if (cancelled) return;
        const settled = status !== "notDetermined";
        setAttSettled(settled);
        if (!settled) timer = setTimeout(tick, 1000);
      });
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [watchAtt]);

  useEffect(() => {
    if (placement !== "result" || paywallUp) return undefined;
    const timer = setTimeout(() => setDelayReady(true), HEARD_ABOUT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [placement, paywallUp, resetKey]);

  useEffect(() => {
    if (phase !== "thanks") return undefined;
    const timer = setTimeout(() => setPhase("hidden"), HEARD_ABOUT_THANKS_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const choose = (value: HeardAboutValue) => {
    if (phase !== "ask") return;
    softPulse();
    setPhase("thanks");
    void recordHeardAbout(value);
  };

  if (phase === "hidden" || !hydrated) return null;
  if (phase === "thanks") {
    return (
      <View testID="heard-about-thanks" accessibilityLiveRegion="polite" style={cardStyle}>
        <Text style={{ color: CREAM, fontSize: 17, fontWeight: "700", textAlign: "center" }}>Thanks</Text>
      </View>
    );
  }

  const show = placement === "home"
    ? shouldShowHeardAboutOnHome({
      isPaid: entitled,
      paywallUp,
      attSettled,
      answered: Boolean(answer),
      leftResultUnanswered,
    })
    : shouldShowHeardAboutOnResult({
      isPaid: entitled,
      paywallUp,
      attSettled,
      answered: Boolean(answer),
      ratingRequestedHere,
      delayElapsed: delayReady,
      ratingSettled,
    });
  if (!show) return null;

  const rows: (typeof HEARD_ABOUT_OPTIONS)[number][][] = [];
  for (let index = 0; index < HEARD_ABOUT_OPTIONS.length; index += 2) {
    rows.push(HEARD_ABOUT_OPTIONS.slice(index, index + 2));
  }

  return (
    <View testID="heard-about-card" style={cardStyle}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Text style={{ flex: 1, color: CREAM, fontSize: 17, fontWeight: "700", lineHeight: 22, paddingTop: 10 }}>
          {"Where'd you hear about DeerAge?"}
        </Text>
        <Pressable
          testID="heard-about-skip"
          accessibilityRole="button"
          accessibilityLabel="Skip"
          onPress={() => choose("skipped")}
          hitSlop={8}
          style={{ minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center", paddingLeft: 8 }}
        >
          <Text style={{ color: GOLD, fontSize: 13, fontWeight: "600" }}>Skip</Text>
        </Pressable>
      </View>
      {rows.map((row) => (
        <View key={row[0].value} style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          {row.map((option) => (
            <Pressable
              key={option.value}
              testID={`heard-about-${option.value}`}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              onPress={() => choose(option.value)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 72,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: GOLD,
                backgroundColor: TILE_GREEN,
                paddingVertical: 10,
                paddingHorizontal: 8,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <Ionicons name={option.icon} size={18} color={GOLD} />
              <Text style={{ color: CREAM, fontSize: 15, fontWeight: "600", textAlign: "center", marginTop: 4, lineHeight: 19 }}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}
