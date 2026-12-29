import React, { useEffect, useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import { EMAIL_PRIVACY_NOTE } from "./CommunityPrompts";
import { noteReportOfferShown, reportEmailOrNull, sendBuckReport } from "../api/email-report";
import { setRevenueCatEmail } from "../lib/revenuecatClient";
import { useCommunityStore } from "../state/communityStore";
import { useDeerScoringStore } from "../state/deerScoringStore";

export const EmailBuckReport = ({
  resultId,
  ageRange,
  scoreRange,
  traits,
  dateLabel,
  region,
  photoUri,
  ink = "#F5F5DC",
  muted = "#C9B48F",
  card = "#3D4A2F",
  field = "#5A6447",
}: {
  resultId: string;
  ageRange: string;
  scoreRange?: string;
  traits: string[];
  dateLabel: string;
  region: string;
  photoUri?: string;
  ink?: string;
  muted?: string;
  card?: string;
  field?: string;
}) => {
  const savedEmail = useCommunityStore((s) => s.email);
  const localEmail = useDeerScoringStore((s) => s.userEmail);
  const setEmail = useCommunityStore((s) => s.setEmail);
  const setUserEmail = useDeerScoringStore((s) => s.setUserEmail);
  const [open, setOpen] = useState(false);
  const [email, setEmailText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setOpen(false);
    setSent(false);
    setError("");
    void noteReportOfferShown();
  }, [resultId]);

  const prefill = (savedEmail || localEmail || "").trim();

  const send = async () => {
    const checked = reportEmailOrNull(email || prefill);
    if (checked === "invalid") {
      setError("Enter a valid email.");
      return;
    }
    setBusy(true);
    setError("");
    Keyboard.dismiss();
    const result = await sendBuckReport({
      email: checked,
      ageRange,
      scoreRange,
      traits,
      dateLabel,
      region,
      photoUri,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setEmail(checked, result.unsubscribeToken);
    setUserEmail(checked);
    void setRevenueCatEmail(checked);
    setSent(true);
    setOpen(false);
  };

  if (sent) {
    return (
      <View testID="email-buck-report-sent" style={{ backgroundColor: card, borderRadius: 16, padding: 16, marginTop: 12 }}>
        <Text style={{ color: ink, fontWeight: "700" }}>Sent — check your inbox</Text>
      </View>
    );
  }

  return (
    <View testID="email-buck-report" style={{ backgroundColor: card, borderRadius: 16, padding: 16, marginTop: 12 }}>
      <Pressable
        testID="email-buck-report-open"
        accessibilityRole="button"
        onPress={() => {
          setEmailText(prefill);
          setOpen((value) => !value);
        }}
      >
        <Text style={{ color: ink, fontSize: 17, fontWeight: "700" }}>Email me this buck report</Text>
        <Text style={{ color: muted, fontSize: 13, marginTop: 4, lineHeight: 18 }}>
          Get a clean one-page report to keep or forward to your hunting buddies
        </Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 12 }}>
          <TextInput
            testID="email-buck-report-input"
            value={email}
            onChangeText={setEmailText}
            placeholder="you@email.com"
            placeholderTextColor={ink}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            style={{ backgroundColor: field, color: ink, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12 }}
          />
          {error ? <Text style={{ color: ink, marginTop: 8 }}>{error}</Text> : null}
          <Text style={{ color: muted, fontSize: 12, marginTop: 10, lineHeight: 17 }}>{EMAIL_PRIVACY_NOTE}</Text>
          <Pressable
            testID="email-buck-report-send"
            onPress={() => { void send(); }}
            disabled={busy}
            style={{ marginTop: 12, paddingVertical: 12, alignItems: "center", borderRadius: 10, backgroundColor: "#D4AF37" }}
          >
            <Text style={{ color: "#1a1f16", fontWeight: "700" }}>{busy ? "Sending..." : "Send"}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};
