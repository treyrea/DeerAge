import React, { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { dotCenter } from "../api/body-overlays";
import { guidePicture, type IllustratedTraitId } from "../lib/offline-age-guide-art";
import { leadCueLines, leadOverlays, type LeadCueLine } from "../lib/lead-cues";
import { CREAM, GOLD, INK } from "../theme/contrast";
import type { BodyFeatureOverlay } from "../types/deer-scoring";
import { methodPartNumber, regionRows, shortCue } from "../utils/body-cues";
import { VerdictMark } from "./VerdictMark";

const DOT = 26;
const PHOTO_HEIGHT = 320;

interface ResultLeadProps {
  imageUri: string;
  call?: string;
  ageLabel?: string;
  callColor?: string;
  overlays?: BodyFeatureOverlay[];
  cues?: LeadCueLine[];
  onPressPhoto?: () => void;
  callTestID?: string;
}

function traitFor(name: string): IllustratedTraitId | null {
  const key = name.toLowerCase();
  if (key.includes("neck") || key.includes("brisket")) return "neck";
  if (key.includes("chest")) return "chest";
  if (key.includes("belly") || key.includes("flank")) return "belly";
  if (key.includes("leg")) return "legs";
  if (key.includes("body") || key.includes("build") || key.includes("torso")) return "build";
  return null;
}

function CueGlance({ name, text }: { name: string; text: string }) {
  const trait = traitFor(name);
  const fragment = shortCue(text, 5) || name;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
      {trait ? (
        <Image
          source={guidePicture(trait, 3)}
          style={{ width: 56, height: 40, borderRadius: 8, marginRight: 10, backgroundColor: "#193723" }}
          resizeMode="cover"
        />
      ) : (
        <View style={{ width: 56, height: 40, borderRadius: 8, marginRight: 10, backgroundColor: "#3D4A2F" }} />
      )}
      <Text style={{ color: CREAM, fontSize: 16, fontWeight: "700", flex: 1 }}>{fragment}</Text>
    </View>
  );
}

/** Large photo, the call on it, then the cues the read actually returned. */
export function ResultLead({
  imageUri,
  call,
  ageLabel,
  callColor = CREAM,
  overlays = [],
  cues = [],
  onPressPhoto,
  callTestID,
  badge,
}: ResultLeadProps & { badge?: string }) {
  const method = overlays.filter((row) => methodPartNumber(row.featureId, row.name) != null);
  const rows = regionRows(method.length > 0 ? method : leadOverlays(overlays));
  const lines = rows.length > 0 ? [] : leadCueLines(cues);
  const [photoSize, setPhotoSize] = useState({ width: 0, height: 0 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });

  useEffect(() => {
    let live = true;
    if (!imageUri) return undefined;
    try {
      Image.getSize(
        imageUri,
        (width, height) => {
          if (live && width > 0 && height > 0) setPhotoSize({ width, height });
        },
        () => undefined,
      );
    } catch {
      // A bad thumbnail must not take down the result.
    }
    return () => {
      live = false;
    };
  }, [imageUri]);

  const photo = (
    <View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17" }}>
      <Image
        source={{ uri: imageUri }}
        style={{ width: "100%", height: PHOTO_HEIGHT }}
        resizeMode="contain"
        accessible={false}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setFrame({ width, height });
        }}
      />
      {call || ageLabel ? null : badge ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, justifyContent: "flex-end", alignItems: "flex-start", padding: 12 }}>
          <View style={{ borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "rgba(18, 20, 16, 0.78)" }}>
            <Text testID={callTestID} numberOfLines={1} style={{ color: CREAM, fontSize: 22, fontWeight: "800" }}>
              {badge}
            </Text>
          </View>
        </View>
      ) : null}
      {rows.length > 0 && frame.width > 0 ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
          {rows.map((row) => {
            const center = dotCenter(frame.width, frame.height, photoSize.width, photoSize.height, row.anchor, DOT / 2);
            return (
              <View
                key={row.featureId}
                style={{
                  position: "absolute",
                  left: center.x - DOT / 2,
                  top: center.y - DOT / 2,
                  width: DOT,
                  height: DOT,
                  borderRadius: DOT / 2,
                  backgroundColor: GOLD,
                  borderWidth: 1.5,
                  borderColor: INK,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: INK, fontSize: 13, fontWeight: "700" }}>{row.number}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ marginBottom: 14 }}>
      {onPressPhoto ? (
        <Pressable accessibilityRole="button" accessibilityLabel="View full size photo" onPress={onPressPhoto}>
          {photo}
        </Pressable>
      ) : photo}
      {call || ageLabel ? (
        <VerdictMark call={call} age={ageLabel} callColor={callColor} callTestID={callTestID} placement="band" />
      ) : null}
      {rows.map((row) => (
        <CueGlance key={row.featureId} name={row.name} text={row.cue || row.name} />
      ))}
      {lines.map((line) => (
        <CueGlance key={`${line.area}-${line.text}`} name={line.area} text={line.text} />
      ))}
    </View>
  );
}
