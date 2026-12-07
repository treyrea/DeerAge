import React, { useState } from "react";
import { Linking, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DEERAGE_BAR_LABEL,
  DEERAGE_EXACT_PERCENT,
  DIFFERENT_PHOTOS_LABEL,
  EXACT_AGE_ACCESSIBILITY_LABEL,
  EXACT_AGE_CITATION,
  EXACT_AGE_COMPARE_HEIGHT,
  EXACT_AGE_COMPARE_MARGIN_BOTTOM,
  EXACT_AGE_LABEL,
  PROS_BAR_LABEL,
  PROS_CITATION_URL,
  PROS_EXACT_PERCENT,
  exactAgeBarWidth,
} from "../lib/exact-age-compare";
import { CREAM, GOLD, SECONDARY } from "../theme/contrast";

const TRACK = "#24301c";
const SHEET = "#24301c";

function ScaleBar({
  testID,
  label,
  percent,
  color,
  onSource,
}: {
  testID: string;
  label: string;
  percent: number;
  color: string;
  /** Opens the citation. Only the wildlife-pro bar has one. */
  onSource?: () => void;
}) {
  return (
    <View style={{ height: 16, flexDirection: "row", alignItems: "center" }}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={{ width: onSource ? 128 : 146, color: CREAM, fontSize: 12, fontWeight: "700" }}
      >
        {label}
      </Text>
      <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: TRACK, overflow: "hidden" }}>
        <View
          testID={testID}
          style={{ width: exactAgeBarWidth(percent), height: "100%", borderRadius: 5, backgroundColor: color }}
        />
      </View>
      {onSource ? (
        <Pressable
          testID="exact-age-source"
          accessibilityRole="button"
          accessibilityLabel="Source"
          onPress={onSource}
          hitSlop={10}
          style={{ marginLeft: 6, width: 18, height: 16, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="information-circle-outline" size={14} color={GOLD} />
        </Pressable>
      ) : null}
    </View>
  );
}

function CitationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const urlAt = EXACT_AGE_CITATION.indexOf(PROS_CITATION_URL);
  const before = urlAt >= 0 ? EXACT_AGE_CITATION.slice(0, urlAt) : EXACT_AGE_CITATION;
  const after = urlAt >= 0 ? EXACT_AGE_CITATION.slice(urlAt + PROS_CITATION_URL.length) : "";
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        testID="exact-age-sheet-backdrop"
        accessibilityLabel="Close citation"
        onPress={onClose}
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}
      >
        <Pressable
          testID="exact-age-sheet"
          onPress={(event) => event.stopPropagation()}
          style={{ backgroundColor: SHEET, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 }}
        >
          <Text style={{ color: CREAM, fontSize: 17, fontWeight: "800" }}>{DIFFERENT_PHOTOS_LABEL}</Text>
          <Text style={{ color: SECONDARY, fontSize: 15, lineHeight: 22, marginTop: 10 }}>
            {before}
            {urlAt >= 0 ? (
              <Text
                accessibilityRole="link"
                style={{ color: GOLD }}
                onPress={() => { void Linking.openURL(PROS_CITATION_URL); }}
              >
                {PROS_CITATION_URL}
              </Text>
            ) : null}
            {after}
          </Text>
          <Pressable
            testID="exact-age-sheet-done"
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={onClose}
            style={{ marginTop: 16, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: GOLD, fontWeight: "700", fontSize: 16 }}>Done</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Two bars, to scale: DeerAge 55% and wildlife pros 36%. The note opens the citation. */
export function ExactAgeCompare() {
  const [open, setOpen] = useState(false);
  return (
    <View testID="exact-age-compare" style={{ height: EXACT_AGE_COMPARE_HEIGHT, marginBottom: EXACT_AGE_COMPARE_MARGIN_BOTTOM }}>
      <View style={{ height: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text accessible={false} style={{ color: CREAM, fontSize: 13, fontWeight: "800" }}>{EXACT_AGE_LABEL}</Text>
        <Pressable
          testID="exact-age-different-photos"
          accessibilityRole="button"
          accessibilityLabel={DIFFERENT_PHOTOS_LABEL}
          onPress={() => setOpen(true)}
          hitSlop={{ top: 12, bottom: 10, left: 8, right: 4 }}
          style={{ flexDirection: "row", alignItems: "center", minHeight: 18 }}
        >
          <Ionicons name="information-circle-outline" size={13} color={GOLD} />
          <Text style={{ color: GOLD, fontSize: 12, fontWeight: "600", marginLeft: 4 }}>{DIFFERENT_PHOTOS_LABEL}</Text>
        </Pressable>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={EXACT_AGE_ACCESSIBILITY_LABEL}
        style={{ marginTop: 4 }}
      >
        <ScaleBar testID="exact-age-bar-deerage" label={DEERAGE_BAR_LABEL} percent={DEERAGE_EXACT_PERCENT} color={GOLD} />
        <View style={{ height: 4 }} />
        <ScaleBar
          testID="exact-age-bar-pros"
          label={PROS_BAR_LABEL}
          percent={PROS_EXACT_PERCENT}
          color={SECONDARY}
          onSource={() => setOpen(true)}
        />
      </View>
      <CitationSheet open={open} onClose={() => setOpen(false)} />
    </View>
  );
}
