import React from "react";
import { Image, Text, View } from "react-native";
import { PoseWhy } from "./PoseWhy";
import { poseRead } from "../lib/pose-why";
import { guidePicture, type IllustratedTraitId } from "../lib/offline-age-guide-art";
import { bulletsFrom, fieldRead, type CueBullet, type FieldCall } from "../utils/field-call";
import { shortCue } from "../utils/body-cues";
import { CREAM, SECONDARY } from "../theme/contrast";

function traitFor(name: string): IllustratedTraitId | null {
  const key = name.toLowerCase();
  if (key.includes("neck") || key.includes("brisket")) return "neck";
  if (key.includes("chest")) return "chest";
  if (key.includes("belly") || key.includes("flank")) return "belly";
  if (key.includes("leg")) return "legs";
  if (key.includes("body") || key.includes("build") || key.includes("torso")) return "build";
  return null;
}

interface FieldCallCardProps {
  ageYears: number;
  confidence: number;
  minimum: number;
  cueBullets?: unknown;
  fallbackCues?: string[];
  fieldCall?: FieldCall;
  note?: string;
  scoreLabel?: string;
  bodyOnlyAge?: number | null;
  betterAngle?: string;
  viewAngle?: string | null;
  headPosition?: string | null;
  /** Percent the pipeline reported. Falls back to confidence when omitted. */
  readConfidence?: number | null;
  onRetake?: () => void;
  ageLabel?: string;
  hunterCue?: string;
  /** The photo already shows the call. */
  hideCall?: boolean;
}

const CALL_COLOR: Record<FieldCall, string> = {
  SHOOTER: "#D4AF37",
  "LET WALK": "#E5D4B8",
  BORDERLINE: "#F5F5DC",
};

export const FieldCallCard = ({
  ageYears,
  confidence,
  minimum,
  cueBullets,
  fallbackCues = [],
  fieldCall,
  note,
  scoreLabel,
  bodyOnlyAge,
  betterAngle,
  viewAngle,
  headPosition,
  readConfidence,
  onRetake,
  ageLabel,
  hunterCue,
  hideCall = false,
}: FieldCallCardProps) => {
  const read = fieldRead(ageYears, confidence, minimum);
  const call = fieldCall ?? read.fieldCall;
  const shownAge = ageLabel?.trim() || read.ageClass;
  const isRange = Boolean(ageLabel && /[–-]/.test(ageLabel));
  const lines: CueBullet[] = bulletsFrom(cueBullets, fallbackCues);
  const reported = readConfidence === undefined ? confidence : readConfidence;
  const why = poseRead({ viewAngle, headPosition, confidence: reported });
  return (
    <View style={{ backgroundColor: "#3D4A2F", borderRadius: 16, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: "#8B7355" }}>
      <Text style={{ color: SECONDARY, fontSize: 13, fontWeight: "700" }}>
        Your lease minimum: {read.leaseMinimum >= 6.5 ? "6.5+" : read.leaseMinimum.toFixed(1)}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 8 }}>
        <View>
          <Text style={{ color: "#F5F5DC", fontSize: 40, fontWeight: "800" }}>{shownAge}</Text>
          <Text style={{ color: CREAM, fontSize: 13 }}>{isRange ? "Age range" : "Age class"}</Text>
        </View>
        {hideCall ? null : (
          <Text style={{ color: CALL_COLOR[call], fontSize: 28, fontWeight: "800", marginBottom: 4 }}>{call}</Text>
        )}
      </View>
      <Text style={{ color: "#E5D4B8", marginTop: 12, lineHeight: 20 }}>{note || read.fieldCallNote}</Text>
      {isRange ? (
        <Text style={{ color: "#E5D4B8", marginTop: 8, lineHeight: 20 }}>The body fits both ages.</Text>
      ) : null}
      {hunterCue ? (
        <Text style={{ color: "#F5F5DC", marginTop: 8, lineHeight: 20 }}>{hunterCue}</Text>
      ) : null}
      {lines.length > 0 ? (
        <View style={{ marginTop: 14 }}>
          {lines.map((line) => {
            const trait = traitFor(line.area);
            return (
            <View key={`${line.area}-${line.text}`} style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
              {trait ? (
                <Image source={guidePicture(trait, 3)} style={{ width: 56, height: 40, borderRadius: 8, marginRight: 10, backgroundColor: "#193723" }} resizeMode="cover" />
              ) : null}
              <Text style={{ color: "#F5F5DC", fontSize: 16, fontWeight: "700", flex: 1 }}>
                {shortCue(line.text, 5) || line.area}
              </Text>
            </View>
            );
          })}
        </View>
      ) : null}
      {bodyOnlyAge != null ? (
        <Text style={{ color: "#E5D4B8", marginTop: 8 }}>Body-only read: {bodyOnlyAge}</Text>
      ) : null}
      {why ? (
        <PoseWhy
          viewAngle={viewAngle}
          headPosition={headPosition}
          confidence={reported}
          onRetake={onRetake}
          ink="#F5F5DC"
          muted="#8E877C"
          accent="#E0A45A"
        />
      ) : null}
      {betterAngle ? (
        <Text style={{ color: "#D4AF37", marginTop: 8, lineHeight: 20 }}>{betterAngle}</Text>
      ) : null}
      {scoreLabel ? (
        <Text style={{ color: SECONDARY, marginTop: 10, fontSize: 13 }}>{scoreLabel}</Text>
      ) : null}
      {!why && typeof reported === "number" && reported > 0 ? (
        <Text style={{ color: SECONDARY, marginTop: 4, fontSize: 17, fontWeight: "700" }}>{reported}% read from the photo</Text>
      ) : null}
    </View>
  );
};
