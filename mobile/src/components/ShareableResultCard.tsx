/**
 * Shareable Result Card Component (Constitution-Compliant)
 * ========================================================
 *
 * CONSTITUTION RULES ENFORCED:
 * - Zero AI cost for sharing (no additional API calls)
 * - Subtle branding watermark
 * - Screenshot-friendly layouts
 * - Functions without login friction
 *
 * VIRALITY RULES:
 * - Shareable artifacts must NOT trigger additional AI calls
 * - Include subtle branding watermark
 * - Encourage organic sharing
 */

import React, { useRef, useCallback, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { DeerMark } from "./DeerMark";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { softPulse } from "../lib/haptics";
import ViewShot from "react-native-view-shot";
import * as MediaLibrary from "expo-media-library";
import { rackScoreHeadline, SHARE_ESTIMATE_LINE, shareMinimumLabel } from "../lib/score-estimate";
import { formatAgeClass } from "../utils/age-class";
import { usePhotoAspect } from "../hooks/usePhotoAspect";
import { fittedPhotoHeight } from "../lib/photo-fit";

// ============================================================================
// TYPES
// ============================================================================

export interface AgeResultData {
  type: "age";
  imageUri: string;
  ageEstimate: string;
  ageRange: string;
  confidence: number;
  decision: "SHOOT" | "LET WALK";
  keyFeature?: string;
  call?: string;
  leaseMinimum?: number;
  topCues?: string[];
}

export interface ScoreResultData {
  type: "score";
  imageUri: string;
  grossScore: number;
  netScore: number;
  /** Photo band. Absent on older shares, which keep the single net. */
  scoreRange?: { low: number; high: number } | null;
  pointCount: number;
  category: "Typical" | "Non-Typical";
  confidence: number;
  meetsMinimum: boolean;
}

export type ShareableResultData = AgeResultData | ScoreResultData;

// ============================================================================
// SHAREABLE RESULT CARD
// ============================================================================

interface ShareableResultCardProps {
  data: ShareableResultData;
  compact?: boolean;
}

export const ShareableResultCard: React.FC<ShareableResultCardProps> = ({
  data,
  compact = false,
}) => {
  const viewShotRef = useRef<ViewShot>(null);

  const handleSaveToGallery = useCallback(async () => {
    softPulse();

    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        return;
      }

      if (viewShotRef.current?.capture) {
        const uri = await viewShotRef.current.capture();
        await MediaLibrary.saveToLibraryAsync(uri);
        softPulse();
      }
    } catch (error) {
      console.log("[Share] Error saving to gallery:", error);
    }
  }, []);

  return (
    <View>
      <ViewShot
        ref={viewShotRef}
        options={{ format: "png", quality: 1 }}
        style={{ backgroundColor: "#1a1f16" }}
      >
        {data.type === "age" ? (
          <AgeResultCardContent data={data} compact={compact} />
        ) : (
          <ScoreResultCardContent data={data} compact={compact} />
        )}
      </ViewShot>

      <View className="flex-row justify-center mt-4">
        <Pressable
          onPress={handleSaveToGallery}
          className="flex-row items-center px-6 py-3 rounded-xl"
          style={{ backgroundColor: "#3D4A2F" }}
        >
          <Ionicons name="download-outline" size={20} color="#F5F5DC" />
          <Text className="font-bold ml-2" style={{ color: "#F5F5DC" }}>
            Save
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

// ============================================================================
// AGE RESULT CARD CONTENT
// ============================================================================

interface AgeResultCardContentProps {
  data: AgeResultData;
  compact: boolean;
}

const AgeResultCardContent: React.FC<AgeResultCardContentProps> = ({
  data,
  compact,
}) => {
  const isShoot = data.decision === "SHOOT";
  // Show the whole photo so the full deer is visible (cover cut it off).
  const aspect = usePhotoAspect(data.imageUri);
  const [frameWidth, setFrameWidth] = useState(0);
  const photoHeight = fittedPhotoHeight(frameWidth, aspect, compact ? 360 : 440, compact ? 200 : 280);

  return (
    <View className="overflow-hidden rounded-2xl" style={{ backgroundColor: "#1a1f16" }}>
      {/* Image with overlay */}
      <View
        style={{ height: photoHeight, backgroundColor: "#000" }}
        onLayout={(event) => setFrameWidth(event.nativeEvent.layout.width)}
      >
        <Image
          source={{ uri: data.imageUri }}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
        />
        {/* Gradient overlay */}
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.8)"]}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 100,
          }}
        />
        {/* Decision badge */}
        <View
          className="absolute bottom-4 left-4 px-4 py-2 rounded-full"
          style={{
            backgroundColor: isShoot ? "#166534" : "#dc2626",
          }}
        >
          <Text className="text-white font-black text-lg">{data.call || data.decision}</Text>
        </View>
      </View>

      {/* Content */}
      <View className="p-4">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text className="text-2xl font-bold" style={{ color: "#F5F5DC" }}>
              {formatAgeClass(data.ageRange || data.ageEstimate)}
            </Text>
            <Text className="text-sm" style={{ color: "#C9B48F" }}>
              {/[–-]/.test(formatAgeClass(data.ageRange || data.ageEstimate)) ? "Years" : "Age"}
            </Text>
            {data.call ? (
              <Text className="text-base font-bold mt-1" style={{ color: "#D4AF37" }}>{data.call}</Text>
            ) : null}
            {typeof data.leaseMinimum === "number" ? (
              <Text className="text-xs mt-1" style={{ color: "#C9B48F" }}>Lease minimum {data.leaseMinimum}</Text>
            ) : null}
          </View>
          {data.confidence > 0 ? (
          <View className="items-end">
            <Text className="text-xl font-bold" style={{ color: "#D4AF37" }}>
              {data.confidence}%
            </Text>
            <Text className="text-sm" style={{ color: "#C9B48F" }}>
              Confidence
            </Text>
          </View>
          ) : null}
        </View>

        {(data.topCues ?? []).slice(0, 3).map((cue) => (
          <Text key={cue} className="text-sm mb-1" style={{ color: "#E5D4B8" }}>{cue}</Text>
        ))}
        {data.keyFeature && !data.topCues?.length ? (
          <View className="rounded-lg p-3 mb-3" style={{ backgroundColor: "#2B3420" }}>
            <Text className="text-sm" style={{ color: "#E5D4B8" }}>Key indicator: {data.keyFeature}</Text>
          </View>
        ) : null}

        <BrandingWatermark />
      </View>
    </View>
  );
};

// ============================================================================
// SCORE RESULT CARD CONTENT
// ============================================================================

interface ScoreResultCardContentProps {
  data: ScoreResultData;
  compact: boolean;
}

const ScoreResultCardContent: React.FC<ScoreResultCardContentProps> = ({
  data,
  compact,
}) => {
  // Show the whole photo so the full rack is visible (cover cut it off).
  const aspect = usePhotoAspect(data.imageUri);
  const [frameWidth, setFrameWidth] = useState(0);
  const photoHeight = fittedPhotoHeight(frameWidth, aspect, compact ? 360 : 440, compact ? 200 : 280);
  const headline = rackScoreHeadline({ scoreRange: data.scoreRange, fallbackInches: data.netScore });
  return (
    <View className="overflow-hidden rounded-2xl" style={{ backgroundColor: "#1a1f16" }}>
      {/* Image with overlay */}
      <View
        style={{ height: photoHeight, backgroundColor: "#000" }}
        onLayout={(event) => setFrameWidth(event.nativeEvent.layout.width)}
      >
        <Image
          source={{ uri: data.imageUri }}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
        />
        {/* Gradient overlay */}
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.8)"]}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 100,
          }}
        />
        {/* Point count badge */}
        <View
          className="absolute bottom-4 left-4 px-4 py-2 rounded-full"
          style={{ backgroundColor: "#D4AF37" }}
        >
          <Text className="font-black text-lg" style={{ color: "#1a1f16" }}>
            {data.pointCount} POINTS
          </Text>
        </View>
      </View>

      {/* Content */}
      <View className="p-4">
        {/* Score display */}
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text
              className="text-3xl font-bold"
              style={{ color: "#D4AF37" }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {headline.ranged ? `${headline.text}"` : `${data.netScore.toFixed(1)}"`}
            </Text>
            <Text className="text-sm" style={{ color: "#C9B48F" }}>
              {headline.ranged ? "Rack Score" : `B&C Net ${data.category}`}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-xl" style={{ color: "#F5F5DC" }}>
              {data.grossScore.toFixed(1)}&quot; Gross
            </Text>
            <Text className="text-sm" style={{ color: "#C9B48F" }}>
              {data.confidence}% confidence
            </Text>
          </View>
        </View>

        <Text className="text-xs mb-3" style={{ color: "#C9B48F" }}>
          {SHARE_ESTIMATE_LINE}
        </Text>

        {/* B&C Qualification badge */}
        {data.meetsMinimum && (
          <View
            className="rounded-lg p-3 mb-3 flex-row items-center"
            style={{ backgroundColor: "#166534" }}
          >
            <Ionicons name="trophy" size={20} color="#D4AF37" />
            <Text className="text-white font-bold ml-2">
              {shareMinimumLabel(data.category)}
            </Text>
          </View>
        )}

        {/* Branding watermark */}
        <BrandingWatermark />
      </View>
    </View>
  );
};

// ============================================================================
// BRANDING WATERMARK
// ============================================================================

const BrandingWatermark: React.FC = () => {
  return (
    <View className="flex-row items-center justify-center pt-2 border-t border-white/10">
      <DeerMark size={22} />
      <Text className="text-xs ml-1" style={{ color: "#C9B48F" }}>
        Aged with DeerAge
      </Text>
    </View>
  );
};

// ============================================================================
// HELPERS
// ============================================================================

// ============================================================================
// MINI SHARE BADGE (for inline sharing)
// ============================================================================

interface MiniShareBadgeProps {
  type: "age" | "score";
  primaryValue: string;
  secondaryValue?: string;
  onPress: () => void;
}

export const MiniShareBadge: React.FC<MiniShareBadgeProps> = ({
  type,
  primaryValue,
  secondaryValue,
  onPress,
}) => {
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      className="flex-row items-center px-3 py-2 rounded-full"
      style={{ backgroundColor: "#D4AF37" }}
    >
      <Ionicons
        name={type === "age" ? "analytics" : "ribbon"}
        size={16}
        color="#1a1f16"
      />
      <Text className="font-bold text-sm mx-2" style={{ color: "#1a1f16" }}>
        {primaryValue}
      </Text>
      {secondaryValue && (
        <Text className="text-xs" style={{ color: "#1a1f16", opacity: 0.7 }}>
          {secondaryValue}
        </Text>
      )}
      <Ionicons name="share-outline" size={14} color="#1a1f16" />
    </Pressable>
  );
};
