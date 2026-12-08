/**
 * A separate, fast angle read. It does not change the score question.
 * Overhead and side-lying are poor. Anything else we can read is good.
 * A failure or a timeout is unknown and keeps the normal score band.
 */

import { callModel, modelFor, parseFinal, type ModelCall } from "./gateway.js";
import { angleGateFrom } from "./score-range.js";

export const RACK_ANGLE_PROMPT =
  'What angle is this deer photo taken from? '
  + 'side-lying: the deer is on its side with one antler hidden or blocked. '
  + 'A bedded or lying deer with both antlers visible at eye level is not side-lying; '
  + 'answer eye-level or quartering for it. '
  + 'overhead: the photo is taken from above the deer. '
  + 'Reply with JSON only: {"angle":"eye-level"|"quartering"|"overhead"|"side-lying"}';

/** The fast role. openai/gpt-5.6-sol unless FAST_MODEL overrides it. */
export const RACK_ANGLE_ROLE = "fast" as const;

/** Low reasoning. The call stays a classification, not a write-up. */
export const RACK_ANGLE_EFFORT = "low" as const;

export const RACK_ANGLE_TIMEOUT_MS = 12_000;

/** Room for reasoning plus the one JSON object. At 64, reasoning used the cap and cut the reply off (unknown). */
export const RACK_ANGLE_MAX_TOKENS = 512;

export interface RackAngleRead {
  quality: "good" | "poor" | "unknown";
  reason: string | null;
  cost: ModelCall | null;
}

export type RackAngleCaller = (prompt: string, image: string) => Promise<ModelCall | null>;

const UNKNOWN: RackAngleRead = { quality: "unknown", reason: null, cost: null };

export function qualityFromAngleText(text: string): Pick<RackAngleRead, "quality" | "reason"> {
  const stripped = text.replace(/```json|```/gi, "").trim();
  const parsed = parseFinal(stripped);
  if (!parsed || parsed.angle == null || String(parsed.angle).trim() === "") return { quality: "unknown", reason: null };
  const gate = angleGateFrom({ angle: parsed.angle });
  return { quality: gate.quality, reason: gate.reason };
}

/** One angle check. A hung caller settles as unknown at timeoutMs. */
export async function readRackAngle(image: string, call: RackAngleCaller, timeoutMs = RACK_ANGLE_TIMEOUT_MS): Promise<RackAngleRead> {
  if (!image) return UNKNOWN;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  try {
    const raced = await Promise.race([
      call(RACK_ANGLE_PROMPT, image).then((reply) => reply ?? "failed" as const).catch(() => "failed" as const),
      timeout,
    ]);
    if (raced === "timeout" || raced === "failed") return UNKNOWN;
    const mapped = qualityFromAngleText(raced.text);
    return { ...mapped, cost: raced };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Production caller. callModel records analysis_cost. A failure is logged the same way and does not throw. */
export async function gatewayAngleCaller(prompt: string, image: string): Promise<ModelCall | null> {
  const started = Date.now();
  const model = modelFor(RACK_ANGLE_ROLE);
  try {
    return await callModel({
      role: RACK_ANGLE_ROLE,
      prompt,
      images: [image],
      timeoutMs: RACK_ANGLE_TIMEOUT_MS,
      maxTokens: RACK_ANGLE_MAX_TOKENS,
      effort: RACK_ANGLE_EFFORT,
      allowStatusRetry: false,
    });
  } catch {
    console.log(JSON.stringify({
      event: "analysis_cost",
      role: RACK_ANGLE_ROLE,
      model,
      usd: 0,
      ms: Date.now() - started,
      promptTokens: 0,
      completionTokens: 0,
    }));
    return null;
  }
}
