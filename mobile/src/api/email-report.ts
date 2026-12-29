import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { resolveAppUserId } from "./community";
import { apiBaseUrl } from "./proxy";

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const MAX_JPEG_BASE64 = Math.ceil((400 * 1024 * 4) / 3);

export function reportEmailOrNull(value: string): string | "invalid" {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "invalid";
  if (trimmed.length > 254 || !EMAIL_RE.test(trimmed)) return "invalid";
  return trimmed;
}

async function postReport(body: unknown, timeoutMs: number): Promise<{ ok: boolean; status: number; payload: Record<string, unknown> | null }> {
  const base = apiBaseUrl();
  if (!base) return { ok: false, status: 0, payload: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}/api/email-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: response.ok && payload?.ok !== false, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, payload: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function noteReportOfferShown(): Promise<void> {
  try {
    const appUserId = await resolveAppUserId();
    await postReport({ appUserId, event: "offer_shown" }, 8_000);
  } catch {
    // A missed count must not hide the result.
  }
}

async function jpegForReport(uri: string): Promise<string | null> {
  const widths = [720, 560, 420];
  for (const width of widths) {
    const compressed = await manipulateAsync(uri, [{ resize: { width } }], {
      compress: 0.5,
      format: SaveFormat.JPEG,
      base64: true,
    });
    const bare = compressed.base64?.replace(/\s+/g, "") ?? "";
    if (bare && bare.length <= MAX_JPEG_BASE64) return bare;
  }
  return null;
}

export async function sendBuckReport(input: {
  email: string;
  ageRange: string;
  scoreRange?: string;
  traits: string[];
  dateLabel: string;
  region: string;
  photoUri?: string;
}): Promise<{ ok: boolean; unsubscribeToken: string | null; message: string }> {
  const email = reportEmailOrNull(input.email);
  if (email === "invalid") return { ok: false, unsubscribeToken: null, message: "Enter a valid email." };
  const appUserId = await resolveAppUserId();
  let photoJpegBase64: string | undefined;
  if (input.photoUri) {
    try {
      photoJpegBase64 = (await jpegForReport(input.photoUri)) ?? undefined;
    } catch {
      photoJpegBase64 = undefined;
    }
  }
  const result = await postReport({
    appUserId,
    email,
    ageRange: input.ageRange,
    scoreRange: input.scoreRange || undefined,
    traits: input.traits.slice(0, 8),
    dateLabel: input.dateLabel,
    region: input.region,
    photoJpegBase64,
  }, 20_000);
  if (!result.ok) {
    const message = result.payload?.code === "invalid_request"
      ? "Enter a valid email."
      : result.payload?.code === "rate_limited"
        ? "Too many reports today. Try again tomorrow."
        : "Couldn't send that. Check the address and your signal.";
    return { ok: false, unsubscribeToken: null, message };
  }
  const unsubscribeToken = typeof result.payload?.unsubscribeToken === "string" ? result.payload.unsubscribeToken : null;
  return { ok: true, unsubscribeToken, message: "" };
}
