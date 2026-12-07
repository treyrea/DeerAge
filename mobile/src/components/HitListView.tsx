import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import { BLIND } from "../utils/blind-verdict";

const INK = "#E6E0D4";
const MUTED = "#9C9486";
const GOLD = "#C4A15A";

export type HitRow = {
  id: string;
  name: string;
  photo: string;
  call: string;
  seen: string;
};

function callColor(call: string): string {
  if (call === "SHOOTER") return BLIND.take;
  if (call === "LET WALK") return BLIND.walk;
  return BLIND.ink;
}

/** Who is a shooter. Photo, verdict, and last seen on every row. */
export function HitListView({
  rows,
  onOpen,
  onName,
}: {
  rows: readonly HitRow[];
  onOpen: (id: string) => void;
  onName: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      {rows.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: INK, fontSize: 22, fontWeight: "800" }}>No bucks yet</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {rows.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`${row.name}. ${row.call}. ${row.seen}`}
              onPress={() => onOpen(row.id)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76, borderRadius: 14, backgroundColor: "#1C1B17", padding: 8 }}
            >
              {row.photo ? (
                <Image source={{ uri: row.photo }} style={{ width: 72, height: 60, borderRadius: 10 }} resizeMode="cover" />
              ) : (
                <View style={{ width: 72, height: 60, borderRadius: 10, backgroundColor: "#2C2A24" }} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: INK, fontSize: 17, fontWeight: "800" }} numberOfLines={1}>{row.name}</Text>
                <Text style={{ color: callColor(row.call), fontSize: 15, fontWeight: "800", marginTop: 2 }}>{row.call}</Text>
                <Text style={{ color: MUTED, fontSize: 13, fontWeight: "700", marginTop: 1 }}>{row.seen}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <View style={{ flex: 1 }} />
      <Pressable
        testID="name-a-buck"
        accessibilityRole="button"
        accessibilityLabel="Name a buck"
        onPress={onName}
        style={{ minHeight: 56, borderRadius: 14, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#1A1814", fontSize: 18, fontWeight: "800" }}>Name a buck</Text>
      </Pressable>
      <Text style={{ color: MUTED, textAlign: "center", marginTop: 8, fontSize: 13 }}>On this phone</Text>
    </View>
  );
}
