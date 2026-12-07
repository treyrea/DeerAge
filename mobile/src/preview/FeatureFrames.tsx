/**
 * 390×844 frames for the multi-photo read and the buck hit list.
 * The result frames use the same lead, chips, and coach as an age result.
 */

import React, { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ResultLead } from "../components/ResultLead";
import { BodyCueMethod } from "../components/BodyCueMethod";
import { PhotoStrip, photoLetter } from "../components/PhotoStrip";
import { PoseWhy } from "../components/PoseWhy";
import { RangeLeanCoach } from "../components/RangeLeanCoach";
import { MultiPhotoPicker } from "../components/MultiPhotoPicker";
import { BuckPageView } from "../components/BuckPageView";
import { HitListView } from "../components/HitListView";
import { SaveBuckView } from "../components/SaveBuckView";
import { methodChipFindings } from "../utils/body-cues";
import { hasPoseProblem } from "../lib/pose-why";
import { BLIND } from "../utils/blind-verdict";
import type { PreviewRead } from "./preview-input";
import type { BodyFeatureOverlay } from "../types/deer-scoring";

const PART: Record<string, string> = { neck: "Neck", chest: "Chest", belly: "Belly", legs: "Legs" };

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 8 }}>
        <Ionicons name="chevron-back" size={26} color={BLIND.ink} />
        <Text style={{ color: BLIND.ink, fontSize: 20, fontWeight: "800", marginLeft: 8 }} numberOfLines={1}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function overlaysFor(findings: PreviewRead["findings"]): BodyFeatureOverlay[] {
  return (findings ?? []).filter((finding) => finding.visible !== false).map((finding) => {
    const id = finding.part.trim().toLowerCase();
    const x = finding.x ?? 50;
    const y = finding.y ?? 50;
    const name = PART[id] ?? finding.part;
    return {
      featureId: id,
      name,
      boundingBox: { x: x - 8, y: y - 8, width: 16, height: 16 },
      label: finding.text ? `${name}: ${finding.text}` : name,
      confidence: 0,
      anchor: { x, y },
      ...(finding.text ? { shortCue: finding.text } : {}),
    };
  });
}

export function featureFrame(frame: string, photos: readonly string[], read: PreviewRead | null): React.ReactNode | null {
  const [first, second, third] = photos;
  if (!first) return null;
  if (frame === "multi-picker") {
    return (
      <Shell title="One buck">
        <MultiPhotoPicker photos={[first, second ?? first].slice(0, second ? 2 : 1)} onAdd={() => undefined} onRemove={() => undefined} onRead={() => undefined} />
      </Shell>
    );
  }
  if (frame === "multi-result") return <MultiResult photos={photos.filter(Boolean).slice(0, 3)} read={read} />;
  if (frame === "add-angle") return <AddAngle photo={first} read={read} />;
  if (frame === "hit-list") {
    return (
      <Shell title="Hit list">
        <HitListView
          rows={[
            { id: "creek", name: "Big 8 on the creek", photo: first, call: "SHOOTER", seen: "Seen Dec 7" },
            { id: "ridge", name: "Ridge fork", photo: second || first, call: "LET WALK", seen: "Seen Nov 30" },
          ]}
          onOpen={() => undefined}
          onName={() => undefined}
        />
      </Shell>
    );
  }
  if (frame === "buck") {
    return (
      <Shell title="Big 8 on the creek">
        <BuckPageView
          name="Big 8 on the creek"
          photo={first}
          ageLabel="4.5"
          callLabel="SHOOTER"
          photos={[
            { id: "now", uri: first, dateLabel: "Dec 7", aged: true, ageLabel: "4.5" },
            { id: "new", uri: third || second || first, dateLabel: "Dec 6", aged: false },
            { id: "early", uri: second || first, dateLabel: "Nov 2", aged: true, ageLabel: "3.5–4.5" },
          ]}
          unaged={1}
          onAddPhoto={() => undefined}
          onAgeTogether={() => undefined}
        />
      </Shell>
    );
  }
  if (frame === "save-buck") {
    return (
      <Shell title="Save to a buck">
        <SaveBuckView
          photo={first}
          ageLabel="4.5 yrs"
          call="SHOOTER"
          bucks={[{ id: "creek", name: "Big 8 on the creek", photo: first }]}
          onPick={() => undefined}
          onCreate={() => undefined}
        />
      </Shell>
    );
  }
  return null;
}

const PHOTO_MARKS: { part: "neck" | "chest" | "belly"; letter: "A" | "B"; text: string; x: number; y: number }[] = [
  { part: "chest", letter: "A", text: "deep", x: 40, y: 50 },
  { part: "belly", letter: "A", text: "lean", x: 56, y: 55 },
  { part: "neck", letter: "B", text: "thick", x: 28, y: 42 },
];

function MultiResult({ photos }: { photos: readonly string[]; read: PreviewRead | null }) {
  const insets = useSafeAreaInsets();
  const age = "3.5–4.5";
  const call = "BORDERLINE";
  const [selected, setSelected] = useState("A");
  const rows = [
    { featureId: "neck", cue: "The neck is thick", visible: true },
    { featureId: "chest", cue: "The chest is deep", visible: true },
    { featureId: "belly", cue: "The belly is lean", visible: true },
    { featureId: "legs", cue: "Not visible", visible: false },
  ];
  const letters = { neck: "B", chest: "A", belly: "A" } as const;
  const overlays = overlaysFor(PHOTO_MARKS.filter((mark) => mark.letter === selected));
  const hero = photos[selected.charCodeAt(0) - 65] ?? photos[0];
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <ResultLead
          imageUri={hero}
          call={call}
          ageLabel={age}
          callColor={BLIND.ink}
          overlays={overlays}
          photoWidth={selected === "A" ? 455 : 454}
          photoHeight={353}
          photoCap={280}
        />
        <PhotoStrip
          photos={photos.map((uri, index) => ({ uri, letter: photoLetter(index) }))}
          selected={selected}
          onSelect={setSelected}
          ink={BLIND.ink}
        />
        <BodyCueMethod ink={BLIND.ink} findings={methodChipFindings(rows)} photoLetters={letters} onPress={() => undefined} />
        <RangeLeanCoach
          ageLabel={age}
          isRange
          cues={[
            { name: "neck", featureId: "neck", text: "Swollen, still distinct", visible: true },
            { name: "chest", featureId: "chest", text: "Deep chest, lean waist", visible: true },
            { name: "belly", featureId: "belly", text: "Lean waist", visible: true },
            { name: "legs", featureId: "legs", text: "Not visible", visible: false },
          ]}
          ink={BLIND.ink}
          muted={BLIND.muted}
          line={BLIND.line}
        />
      </ScrollView>
      <Footer />
    </View>
  );
}

function AddAngle({ photo, read }: { photo: string; read: PreviewRead | null }) {
  const insets = useSafeAreaInsets();
  const age = read?.age?.trim() || "3.5–4.5";
  const call = read?.call?.trim() || "BORDERLINE";
  const viewAngle = read?.pose?.viewAngle ?? "QUARTERING_TOWARD";
  const headPosition = read?.pose?.headPosition ?? "UP";
  const range = read?.isRange !== false;
  const overlays = overlaysFor(read?.findings ?? []);
  const rows = (read?.findings ?? []).map((finding) => ({
    featureId: finding.part,
    cue: finding.text,
    visible: finding.visible,
  }));
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <ResultLead
          imageUri={photo}
          call={call}
          ageLabel={age}
          callColor={call === "LET WALK" ? BLIND.walk : call === "SHOOTER" ? BLIND.take : BLIND.ink}
          overlays={overlays}
          photoWidth={read?.photoSize?.width}
          photoHeight={read?.photoSize?.height}
          photoCap={200}
        />
        <BodyCueMethod ink={BLIND.ink} findings={methodChipFindings(rows)} onPress={() => undefined} />
        <RangeLeanCoach
          ageLabel={age}
          isRange={range}
          cues={read?.cues}
          viewAngle={viewAngle}
          headPosition={headPosition}
          ink={BLIND.ink}
          muted={BLIND.muted}
          line={BLIND.line}
          tight={hasPoseProblem({ viewAngle, headPosition })}
        />
        <PoseWhy
          viewAngle={viewAngle}
          headPosition={headPosition}
          confidence={null}
          ageLabel={age}
          isRange={range}
          freeRetake
          onAddAngle={() => undefined}
          onRetake={() => undefined}
          ink={BLIND.ink}
          accent={BLIND.walk}
        />
      </ScrollView>
      <Footer />
    </View>
  );
}

function Footer() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 8, backgroundColor: BLIND.bg }}>
      <Pressable style={{ flex: 1, minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", backgroundColor: "#1C1B17", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: BLIND.ink, fontSize: 17, fontWeight: "700" }}>Scan again</Text>
      </Pressable>
      <Pressable style={{ flex: 1, minHeight: 52, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: BLIND.buttonInk, fontSize: 17, fontWeight: "700" }}>Done</Text>
      </Pressable>
    </View>
  );
}
