/**
 * 390×844 frames for the multi-photo read and the buck hit list.
 * Loaded only from the confidence preview. No model calls.
 */

import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { combinePhotoReads } from "../../../shared/multi-photo";
import { buckGlance, type Buck } from "../lib/hit-list";
import { MultiPhotoPicker } from "../components/MultiPhotoPicker";
import { BuckPageView } from "../components/BuckPageView";
import { HitListView } from "../components/HitListView";
import { SaveBuckView } from "../components/SaveBuckView";
import { CueSourceRow } from "../components/CueSourceRow";
import { RangeLeanCoach } from "../components/RangeLeanCoach";
import { PoseWhy } from "../components/PoseWhy";
import { BLIND } from "../utils/blind-verdict";

const READS = combinePhotoReads([
  {
    id: "down",
    viewAngle: "BROADSIDE",
    headPosition: "DOWN_FEEDING",
    parts: { neck: "hidden", chest: "visible", belly: "visible", legs: "hidden" },
    low: 3.5,
    high: 4.5,
    ageLabel: "3.5–4.5",
    isRange: true,
    cues: [
      { name: "chest", text: "Deep chest, lean waist" },
      { name: "belly", text: "Lean waist" },
    ],
  },
  {
    id: "side",
    viewAngle: "BROADSIDE",
    headPosition: "UP",
    parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "hidden" },
    low: 3.5,
    high: 4.5,
    ageLabel: "3.5–4.5",
    isRange: true,
    cues: [{ name: "neck", text: "Swollen, still distinct" }],
  },
]);

const BUCK: Buck = {
  id: "creek",
  name: "Big 8 on the creek",
  createdAt: Date.parse("2026-11-02T12:00:00Z"),
  sightings: [
    {
      id: "s1",
      uris: ["early"],
      seenAt: Date.parse("2026-11-02T12:00:00Z"),
      read: {
        ageLabel: "3.5–4.5",
        isRange: true,
        low: 3.5,
        high: 4.5,
        viewAngle: "QUARTERING",
        headPosition: "UP",
        parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "hidden" },
        cues: [{ name: "neck", text: "Swollen, still distinct" }],
      },
    },
    {
      id: "s2",
      uris: ["later"],
      seenAt: Date.parse("2026-12-07T12:00:00Z"),
      read: {
        ageLabel: "4.5",
        isRange: false,
        low: 4.5,
        high: 4.5,
        viewAngle: "BROADSIDE",
        headPosition: "UP",
        parts: { neck: "visible", chest: "visible", belly: "visible", legs: "visible" },
        cues: [
          { name: "neck", text: "Blends into shoulders" },
          { name: "chest", text: "Waist as deep as chest" },
          { name: "belly", text: "Belly full, no sag" },
          { name: "legs", text: "Legs look long" },
        ],
      },
    },
  ],
};

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44, marginBottom: 8 }}>
        <Ionicons name="chevron-back" size={26} color={BLIND.ink} />
        <Text style={{ color: BLIND.ink, fontSize: 20, fontWeight: "800", marginLeft: 8 }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

export function featureFrame(frame: string, photo: string): React.ReactNode | null {
  if (frame === "multi-picker") {
    return (
      <Shell title="One buck">
        <MultiPhotoPicker photos={[photo, photo]} onAdd={() => undefined} onRemove={() => undefined} onRead={() => undefined} />
      </Shell>
    );
  }
  if (frame === "multi-result") {
    return <MultiResult photo={photo} />;
  }
  if (frame === "hit-list") {
    return (
      <Shell title="Hit list">
        <HitListView
          rows={[
            { id: "creek", name: "Big 8 on the creek", photo, age: "4.5" },
            { id: "ridge", name: "Ridge fork", photo, age: "2.5" },
          ]}
          onOpen={() => undefined}
          onName={() => undefined}
        />
      </Shell>
    );
  }
  if (frame === "buck") {
    const glance = buckGlance(BUCK, 4.5, new Date("2026-12-07T18:00:00Z"));
    return (
      <Shell title="Big 8 on the creek">
        <BuckPageView
          name="Big 8 on the creek"
          photo={photo}
          ageLabel={glance.ageLabel}
          callLabel={glance.callLabel}
          take={glance.call === "SHOOTER"}
          minimumLabel={glance.minimumLabel}
          lastSeen={glance.lastSeen}
          trail={glance.trail}
          chips={glance.sources}
          onAddPhoto={() => undefined}
        />
      </Shell>
    );
  }
  if (frame === "save-buck") {
    return <SaveFrame photo={photo} />;
  }
  if (frame === "add-angle") {
    return <AddAngle photo={photo} />;
  }
  return null;
}

function MultiResult({ photo }: { photo: string }) {
  const insets = useSafeAreaInsets();
  const age = READS.age?.label ?? "3.5–4.5";
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17", height: 132 }}>
          <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
        </View>
        <Text style={{ color: BLIND.ink, fontSize: 40, fontWeight: "800", marginTop: 6, lineHeight: 44 }}>{age}</Text>
        <Text style={{ color: BLIND.walk, fontSize: 18, fontWeight: "800" }}>Let him walk</Text>
        <CueSourceRow chips={READS.sources} ink={BLIND.ink} muted={BLIND.muted} />
        <RangeLeanCoach
          ageLabel={age}
          isRange={READS.age?.isRange}
          cues={READS.cues}
          ink={BLIND.ink}
          muted={BLIND.muted}
          line={BLIND.line}
        />
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 8 }}>
        <Pressable style={{ flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: "#3A3832", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: BLIND.ink, fontSize: 17, fontWeight: "700" }}>Scan again</Text>
        </Pressable>
        <Pressable style={{ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: BLIND.button, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: BLIND.buttonInk, fontSize: 17, fontWeight: "700" }}>Done</Text>
        </Pressable>
      </View>
    </View>
  );
}

function AddAngle({ photo }: { photo: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View testID="confidence-preview-ready" style={{ flex: 1, backgroundColor: BLIND.bg, paddingTop: insets.top, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
      <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17", height: 220 }}>
        <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      </View>
      <Text style={{ color: BLIND.ink, fontSize: 48, fontWeight: "800", marginTop: 8, lineHeight: 52 }}>3.5–4.5</Text>
      <Text style={{ color: BLIND.walk, fontSize: 18, fontWeight: "800", marginBottom: 8 }}>Let him walk</Text>
      <PoseWhy
        viewAngle="QUARTERING"
        headPosition="UP"
        confidence={null}
        freeRetake
        onAddAngle={() => undefined}
        onRetake={() => undefined}
        ink={BLIND.ink}
        accent={BLIND.walk}
      />
    </View>
  );
}

function SaveFrame({ photo }: { photo: string }) {
  const [name, setName] = useState("");
  return (
    <Shell title="Save to a buck">
      <SaveBuckView
        photo={photo}
        ageLabel="4.5"
        name={name}
        onChangeName={setName}
        bucks={[{ id: "creek", name: "Big 8 on the creek", photo }]}
        onPick={() => undefined}
        onSave={() => undefined}
      />
    </Shell>
  );
}
