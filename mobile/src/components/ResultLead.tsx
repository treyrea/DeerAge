import React, { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { dotCenter, separateDotCenters } from "../api/body-overlays";
import { leadOverlays, type LeadCueLine } from "../lib/lead-cues";
import { CREAM, GOLD, INK } from "../theme/contrast";
import type { BodyFeatureOverlay } from "../types/deer-scoring";
import { methodPartNumber, regionRows } from "../utils/body-cues";
import { VerdictMark } from "./VerdictMark";

const DOT = 26;
/** Tallest result photo. A portrait deer can fill the column; a coach screen passes a lower cap. */
const PHOTO_CAP = 400;

interface ResultLeadProps {
  imageUri: string;
  call?: string;
  ageLabel?: string;
  callColor?: string;
  overlays?: BodyFeatureOverlay[];
  cues?: LeadCueLine[];
  onPressPhoto?: () => void;
  callTestID?: string;
  /** Known pixel size. Skips a late measure so the dots land on the first paint. */
  photoWidth?: number;
  photoHeight?: number;
  /** Upper bound on the photo, so a coach or a retake can stay above the buttons. */
  photoCap?: number;
}

/** Large photo, the call under it. Findings live on the method chips, not a second list. */
export function ResultLead({
  imageUri,
  call,
  ageLabel,
  callColor = CREAM,
  overlays = [],
  onPressPhoto,
  callTestID,
  badge,
  photoWidth,
  photoHeight,
  photoCap = PHOTO_CAP,
}: ResultLeadProps & { badge?: string }) {
  const method = overlays.filter((row) => methodPartNumber(row.featureId, row.name) != null);
  const rows = regionRows(method.length > 0 ? method : leadOverlays(overlays));
  const photoMark = new Map(overlays.flatMap((row) => (row.photoIndex ? [[row.featureId, row.photoIndex] as const] : [])));
  const [photoSize, setPhotoSize] = useState({
    width: photoWidth && photoWidth > 0 ? photoWidth : 0,
    height: photoHeight && photoHeight > 0 ? photoHeight : 0,
  });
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

  const contentWidth = frame.width > 0 ? frame.width : 350;
  const natural = photoSize.width > 0 && photoSize.height > 0
    ? contentWidth * (photoSize.height / photoSize.width)
    : 240;
  const photoHeightPx = Math.round(Math.min(photoCap, Math.max(200, natural)));
  const photo = (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setFrame({ width, height });
      }}
      style={{ height: photoHeightPx, borderRadius: 16, overflow: "hidden", backgroundColor: "#1C1B17" }}
    >
      <Image
        source={{ uri: imageUri }}
        blurRadius={18}
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: photoHeightPx }}
        resizeMode="cover"
      />
      <Image
        source={{ uri: imageUri }}
        style={{ width: "100%", height: photoHeightPx }}
        resizeMode="contain"
        accessible={false}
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
          {separateDotCenters(rows.map((row) => dotCenter(frame.width, frame.height, photoSize.width, photoSize.height, row.anchor, DOT / 2)), DOT + 6).map((center, index) => {
            const row = rows[index];
            if (!row) return null;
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
                <Text style={{ color: INK, fontSize: 13, fontWeight: "700" }}>{photoMark.get(row.featureId) ?? row.number}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ marginBottom: 4 }}>
      {onPressPhoto ? (
        <Pressable accessibilityRole="button" accessibilityLabel="View full size photo" onPress={onPressPhoto}>
          {photo}
        </Pressable>
      ) : photo}
      {call || ageLabel ? (
        <VerdictMark call={call} age={ageLabel} callColor={callColor} callTestID={callTestID} placement="band" />
      ) : null}
    </View>
  );
}
