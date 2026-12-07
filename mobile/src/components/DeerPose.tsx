/**
 * One-color deer poses. Hidden parts are grey and crossed out.
 * The words beside the picture are the label. This drawing is not a sentence.
 */

import React from "react";
import Svg, { Circle, Ellipse, G, Line, Path } from "react-native-svg";
import type { HiddenPart, PoseGlyph } from "../lib/pose-why";

interface DeerPoseProps {
  glyph: Exclude<PoseGlyph, "low-read">;
  hidden: HiddenPart[];
  ink: string;
  muted: string;
  accent: string;
  width: number;
  height: number;
}

function tone(hidden: HiddenPart[], part: HiddenPart, ink: string, muted: string): string {
  return hidden.includes(part) ? muted : ink;
}

function Cross({
  show,
  x,
  y,
  w,
  h,
  color,
}: {
  show: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}) {
  if (!show) return null;
  return (
    <G>
      <Line x1={x} y1={y} x2={x + w} y2={y + h} stroke={color} strokeWidth={3.2} strokeLinecap="round" />
      <Line x1={x + w} y1={y} x2={x} y2={y + h} stroke={color} strokeWidth={3.2} strokeLinecap="round" />
    </G>
  );
}

const BUCK_UP = "M78 78 C98 82 126 78 136 70 L130 116 L140 116 L148 68 L154 70 L162 116 L172 116 L158 64 C170 52 162 40 146 42 C128 36 104 40 90 50 C86 62 78 66 72 72 L66 116 L56 116 L62 74 L54 76 L48 116 L38 116 L46 78 C36 74 32 64 38 56 L32 46 C20 44 12 50 14 58 C16 66 28 66 34 58 C32 50 40 46 48 52 L46 40 L36 24 L52 42 C58 34 68 34 62 48 C70 52 74 66 78 78 Z";

const BUCK_DOWN = "M78 78 C98 82 126 78 136 70 L130 116 L140 116 L148 68 L154 70 L162 116 L172 116 L158 64 C170 52 162 40 146 42 C128 36 104 40 90 50 C86 62 78 66 72 72 L66 116 L56 116 L62 74 L54 76 L48 116 L38 116 L46 78 C34 72 30 62 36 54 L22 78 C14 86 6 80 10 70 C14 60 28 56 36 64 C42 50 56 46 66 52 C70 42 64 34 54 38 Z";

function SideDeer({ glyph, hidden, ink, muted, accent, width, height }: DeerPoseProps) {
  const down = glyph === "head-down";
  const foreshorten = glyph === "quartering" || glyph === "quartering-away" || glyph === "quartering-toward";
  const antler = down ? muted : ink;
  return (
    <Svg width={width} height={height} viewBox="0 0 180 130" accessible={false}>
      <G transform={foreshorten ? "translate(90 70) scale(0.88 1) translate(-90 -70)" : undefined}>
        <Path d={down ? BUCK_DOWN : BUCK_UP} fill={ink} />
        {down ? (
          <G>
            <Ellipse cx="28" cy="70" rx="18" ry="14" fill={tone(hidden, "face", ink, muted)} />
            <Path d="M36 54 L28 70" stroke={tone(hidden, "neck", ink, muted)} strokeWidth={10} strokeLinecap="round" />
            <Path d="M56 36 C50 18 34 16 42 36" stroke={antler} strokeWidth={4.5} fill="none" strokeLinecap="round" />
            <Path d="M48 24 L34 14" stroke={antler} strokeWidth={3.6} strokeLinecap="round" />
            <Cross show={hidden.includes("face") || hidden.includes("neck")} x={12} y={56} w={32} h={28} color={accent} />
          </G>
        ) : (
          <G>
            <Path d="M50 38 C54 16 74 12 66 36" stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />
            <Path d="M58 24 L74 12" stroke={ink} strokeWidth={3.6} strokeLinecap="round" />
            <Path d="M46 40 C38 18 20 16 28 38" stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />
            <Path d="M36 26 L20 14" stroke={ink} strokeWidth={3.6} strokeLinecap="round" />
          </G>
        )}
        {hidden.includes("side") ? <Ellipse cx="112" cy="58" rx="26" ry="16" fill={muted} /> : null}
        {hidden.includes("chest") ? <Ellipse cx="64" cy="70" rx="18" ry="16" fill={muted} /> : null}
        {hidden.includes("rump") ? <Ellipse cx="148" cy="52" rx="18" ry="14" fill={muted} /> : null}
        <Cross show={hidden.includes("side")} x={88} y={44} w={48} h={28} color={accent} />
        <Cross show={hidden.includes("chest")} x={48} y={56} w={32} h={28} color={accent} />
        <Cross show={hidden.includes("rump")} x={132} y={40} w={32} h={26} color={accent} />
      </G>
    </Svg>
  );
}

function HeadOn({ hidden, ink, muted, accent, width, height }: DeerPoseProps) {
  const side = tone(hidden, "side", ink, muted);
  return (
    <Svg width={width} height={height} viewBox="0 0 128 80" accessible={false}>
      <Path d="M46 58 h8 v16 h-8 z M74 58 h8 v16 h-8 z" fill={ink} />
      <Ellipse cx="26" cy="48" rx="16" ry="16" fill={side} />
      <Ellipse cx="102" cy="48" rx="16" ry="16" fill={side} />
      <Ellipse cx="64" cy="50" rx="26" ry="18" fill={ink} />
      <Path d="M52 38 C54 26 74 26 76 38 Z" fill={ink} />
      <Circle cx="64" cy="20" r="12" fill={ink} />
      <Path d="M52 14 L42 2 L60 12 Z" fill={ink} />
      <Path d="M76 14 L86 2 L68 12 Z" fill={ink} />
      <Path d="M54 12 C48 1 40 3 46 14" stroke={ink} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Path d="M74 12 C80 1 88 3 82 14" stroke={ink} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Cross show={hidden.includes("side")} x={12} y={34} w={26} h={28} color={accent} />
      <Cross show={hidden.includes("side")} x={90} y={34} w={26} h={28} color={accent} />
    </Svg>
  );
}

function Rear({ hidden, ink, muted, accent, width, height }: DeerPoseProps) {
  const chest = tone(hidden, "chest", ink, muted);
  const face = tone(hidden, "face", ink, muted);
  return (
    <Svg width={width} height={height} viewBox="0 0 128 80" accessible={false}>
      <Path d="M38 56 h8 v18 h-8 z M82 56 h8 v18 h-8 z" fill={ink} />
      <Ellipse cx="64" cy="46" rx="32" ry="20" fill={ink} />
      <Circle cx="64" cy="26" r="5" fill={ink} />
      <Ellipse cx="24" cy="44" rx="12" ry="10" fill={chest} />
      <Circle cx="14" cy="26" r="8" fill={face} />
      <Cross show={hidden.includes("chest")} x={12} y={34} w={24} h={20} color={accent} />
      <Cross show={hidden.includes("face")} x={6} y={16} w={18} h={18} color={accent} />
    </Svg>
  );
}

/** A small pose glyph. Hidden regions are grey with a cross. */
export function DeerPose(props: DeerPoseProps) {
  if (props.glyph === "head-on") return <HeadOn {...props} />;
  if (props.glyph === "rear") return <Rear {...props} />;
  return <SideDeer {...props} />;
}
