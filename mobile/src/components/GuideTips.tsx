/**
 * Tips under the trait cards on the offline aging guide.
 *
 * The bullet stays put. The copy is the shrinking child of the row, so Yoga
 * gives it a real width and the words wrap on a narrow phone, a wide phone,
 * and at larger Dynamic Type. Title and body are nested text runs. There is
 * no fragment and no lineHeight: on iOS Fabric a parent lineHeight plus a
 * nested run clips the tail of a full line and leaves the next line blank.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

const COPY = "#E5D4B8";

export const GUIDE_TIPS: { title: string; text: string }[] = [
  {
    title: "Standing broadside only",
    text: "Score a deer that is standing and broadside. Quartering, head-on, or bedded deer are hard to judge.",
  },
  {
    title: "Neck swells in the rut",
    text: "A thick neck is a strong rut cue, but it can't set the age alone. Out of the rut it can mislead.",
  },
  { title: "Hidden legs", text: "Skip the legs if the lower legs are hidden. Don't guess." },
  {
    title: "Slope isn't a tucked belly",
    text: "A slight upward slope toward the hind legs is normal, not a tucked-up belly.",
  },
  {
    title: "Front vs rear mass",
    text: "A front half heavier than the hindquarters points to 3.5+, and strongly so at 5.5+.",
  },
  { title: "3.5 vs 4.5", text: "A 3.5 is the athletic racehorse. Bucks are mature at 4.5." },
  { title: "Old deer", text: "A pot belly is a 5.5+ sign. A deeply swayed back is 6.5+ / old." },
  {
    title: "Antlers last",
    text: "Don't rely on antler size alone. Nutrition varies by region. Use antlers only as a tie-breaker.",
  },
  { title: "Don't age by the face; use the body.", text: "" },
  { title: "5.5+", text: "Guides: eyes may look squinty; look for scars." },
];

export function GuideTips() {
  return (
    <View>
      {GUIDE_TIPS.map((tip) => (
        <View key={tip.title} style={styles.row}>
          <Text style={styles.mark}>{"•"}</Text>
          <Text style={styles.copy}>
            <Text style={styles.title}>{tip.text ? `${tip.title}.` : tip.title}</Text>
            {tip.text ? <Text style={styles.body}>{` ${tip.text}`}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    width: "100%",
    marginBottom: 8,
  },
  mark: {
    color: COPY,
    fontSize: 14,
    marginRight: 6,
  },
  copy: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    color: COPY,
    fontSize: 14,
  },
  title: {
    fontWeight: "700",
  },
  body: {
    fontWeight: "400",
  },
});
