/**
 * Camera permission. After a denial, iOS will not show the prompt again,
 * so the next step is Settings.
 */

import React, { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useCameraPermission } from "react-native-vision-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tapSquare } from "../theme/tap";

export function CameraAccessPrompt({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { hasPermission, requestPermission } = useCameraPermission();
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (hasPermission) return;
    void requestPermission().then((granted) => {
      if (!granted) setDenied(true);
    });
  }, [hasPermission, requestPermission]);

  return (
    <View style={{ flex: 1, backgroundColor: "#000", paddingTop: insets.top, paddingHorizontal: 28 }}>
      <Pressable testID="camera-close" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={[tapSquare, { marginTop: 16 }]}>
        <Ionicons name="close" size={26} color="white" />
      </Pressable>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="camera-outline" size={64} color="#666" />
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", marginTop: 16, textAlign: "center" }}>
          DeerAge needs the camera
        </Text>
        <Text style={{ color: "#C9B48F", fontSize: 16, lineHeight: 22, marginTop: 10, textAlign: "center" }}>
          {denied
            ? "Camera access is off. Turn it on in Settings, then come back and take the photo."
            : "The photo stays on your phone until you scan. DeerAge uses it to age one live buck."}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={denied ? "Open Settings" : "Allow camera"}
          onPress={() => {
            if (denied) void Linking.openSettings();
            else void requestPermission().then((granted) => { if (!granted) setDenied(true); });
          }}
          style={{ marginTop: 22, backgroundColor: "#D4AF37", borderRadius: 12, minHeight: 52, paddingHorizontal: 22, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ color: "#1a1f16", fontWeight: "800", fontSize: 17 }}>{denied ? "Open Settings" : "Allow camera"}</Text>
        </Pressable>
      </View>
    </View>
  );
}
