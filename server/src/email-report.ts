/**
 * Optional buck-report email from the result screen.
 * Records the same opt-in as /api/email-optin, then sends one HTML report.
 */

import { allowBucket, ensureRedis, kv } from "./kv.js";
import { dayStamp } from "./limits.js";
import { recordReportMetric } from "./metrics.js";
import { emailSendConfigured, sendEmail } from "./email-send.js";
import { normalizeEmail, saveEmailOptIn } from "./outreach.js";
import {
  ApiError,
  type Incoming,
  type Outgoing,
  asRecord,
  catchApi,
  fail,
  limitFromEnv,
  ok,
  requireAppUserId,
  userKey,
} from "./wire.js";

const APP_STORE = "https://apps.apple.com/us/app/deerage/id6755117006";
const AGE_NOTE = "A field read from the photo, not a jawbone age.";
const SCORE_NOTE = "One photo gives a range. A tape gives the exact score.";
const MAX_JPEG_BYTES = 400 * 1024;
const RANGE_RE = /^\d+(?:\.\d+)?\s*[–-]\s*\d+(?:\.\d+)?\+?$/;
const AGE_RE = /^(?:\d+(?:\.\d+)?\s*[–-]\s*\d+(?:\.\d+)?\+?|\d+(?:\.\d+)?\+|1\.5|2\.5|3\.5|4\.5|5\.5)$/;

function publicBase(): string {
  const configured = process.env.DEERAGE_API_BASE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  const host = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "").trim().replace(/^https?:\/\//, "");
  if (host) return `https://${host}`;
  return "https://deerage-api.vercel.app";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function optionalText(value: unknown, max: number): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new ApiError(400, "invalid_request", "Text is empty or too long.");
  const text = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (text.length > max) throw new ApiError(400, "invalid_request", "Text is empty or too long.");
  return text;
}

function readAgeRange(value: unknown): string {
  const text = optionalText(value, 24);
  if (!text || !AGE_RE.test(text)) {
    throw new ApiError(400, "invalid_request", "Age must be the range shown on the result.");
  }
  return text.replace(/\s*[–-]\s*/, "–");
}

function readScoreRange(value: unknown): string {
  if (value == null || value === "") return "";
  const text = optionalText(value, 24);
  if (!RANGE_RE.test(text)) {
    throw new ApiError(400, "invalid_request", "Rack score must be a range, not a single number.");
  }
  return text.replace(/\s*[–-]\s*/, "–");
}

function readTraits(value: unknown): string[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new ApiError(400, "invalid_request", "Traits must be a list.");
  const traits: string[] = [];
  for (const item of value.slice(0, 8)) {
    const text = optionalText(item, 160);
    if (text) traits.push(text);
  }
  return traits;
}

function readJpeg(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new ApiError(400, "invalid_request", "The photo could not be read.");
  const bare = value.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").replace(/\s+/g, "");
  if (!bare || !/^[A-Za-z0-9+/]+=*$/.test(bare)) {
    throw new ApiError(400, "invalid_request", "The photo could not be read.");
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(bare, "base64");
  } catch {
    throw new ApiError(400, "invalid_request", "The photo could not be read.");
  }
  if (bytes.length < 24 || bytes.length > MAX_JPEG_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new ApiError(400, "invalid_request", "The photo is too large or is not a JPEG.");
  }
  return bare;
}

async function allowDaily(appUserId: string): Promise<void> {
  const limit = limitFromEnv("EMAIL_REPORT_DAILY_LIMIT", 10);
  const key = `deerage:email-report:${dayStamp()}:${userKey(appUserId)}`;
  const next = await kv().command(["INCR", key]);
  await kv().command(["EXPIRE", key, 2 * 24 * 60 * 60]);
  const count = typeof next === "number" ? next : Number(next);
  if (!Number.isFinite(count) || count > limit) {
    throw new ApiError(429, "rate_limited", "Too many reports today. Try again tomorrow.");
  }
}

export function buildReportEmail(input: {
  ageRange: string;
  scoreRange: string;
  traits: string[];
  dateLabel: string;
  region: string;
  hasPhoto: boolean;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const scoreBlock = input.scoreRange
    ? `<p style="margin:0 0 8px;"><strong>Gross score range:</strong> ${escapeHtml(input.scoreRange)} inches</p>
       <p style="margin:0 0 16px;color:#555;">${escapeHtml(SCORE_NOTE)}</p>`
    : "";
  const traitBlock = input.traits.length
    ? `<p style="margin:16px 0 8px;"><strong>What stood out</strong></p><ul>${input.traits.map((trait) => `<li>${escapeHtml(trait)}</li>`).join("")}</ul>`
    : "";
  const photoBlock = input.hasPhoto
    ? `<p><img src="cid:buck-photo" alt="Buck photo" width="480" style="max-width:100%;height:auto;border-radius:8px;"></p>`
    : "";
  const meta = [input.dateLabel, input.region].filter(Boolean).map(escapeHtml).join(" · ");
  const html = `<!doctype html>
<html><body style="font-family:Georgia,serif;color:#1a1f16;line-height:1.45;max-width:560px;margin:0 auto;padding:20px;">
  <p style="letter-spacing:0.08em;font-size:12px;color:#6b5a32;">DEERAGE BUCK REPORT</p>
  ${photoBlock}
  <p style="margin:0 0 8px;"><strong>Age:</strong> ${escapeHtml(input.ageRange)}</p>
  ${scoreBlock}
  ${meta ? `<p style="margin:0 0 12px;color:#555;">${meta}</p>` : ""}
  ${traitBlock}
  <p style="margin:16px 0;color:#555;">${escapeHtml(AGE_NOTE)}</p>
  <p style="margin:24px 0;"><a href="${APP_STORE}" style="background:#D4AF37;color:#1a1f16;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700;">Get DeerAge</a></p>
  <p style="font-size:12px;color:#777;">You asked DeerAge to email this report. <a href="${escapeHtml(input.unsubscribeUrl)}">Unsubscribe</a>.</p>
</body></html>`;
  const textLines = [
    "DeerAge buck report",
    `Age: ${input.ageRange}`,
    input.scoreRange ? `Gross score range: ${input.scoreRange} inches` : "",
    input.scoreRange ? SCORE_NOTE : "",
    meta.replace(/&amp;/g, "&"),
    ...input.traits.map((trait) => `- ${trait}`),
    AGE_NOTE,
    `Get DeerAge: ${APP_STORE}`,
    `Unsubscribe: ${input.unsubscribeUrl}`,
  ].filter(Boolean);
  return { subject: "Your buck report", html, text: textLines.join("\n") };
}

export async function handleEmailReportRequest(req: Incoming): Promise<Outgoing> {
  if (req.method !== "POST") return fail(405, "invalid_request", "Use POST.");
  try {
    ensureRedis();
    const body = asRecord(req.body);
    const appUserId = requireAppUserId(body.appUserId);
    if (body.event === "offer_shown") {
      await allowBucket("email-report-offer", appUserId, limitFromEnv("EMAIL_RATE_LIMIT_PER_MINUTE", 6));
      await recordReportMetric("offer_shown");
      return ok({ recorded: true });
    }
    await allowBucket("email-report", appUserId, limitFromEnv("EMAIL_RATE_LIMIT_PER_MINUTE", 6));
    const email = normalizeEmail(body.email);
    const ageRange = readAgeRange(body.ageRange);
    const scoreRange = readScoreRange(body.scoreRange);
    const traits = readTraits(body.traits);
    const dateLabel = optionalText(body.dateLabel, 40);
    const region = optionalText(body.region, 80);
    const photo = readJpeg(body.photoJpegBase64);
    await allowDaily(appUserId);
    const record = await saveEmailOptIn(appUserId, email, "report");
    if (!emailSendConfigured()) {
      await recordReportMetric("failed");
      throw new ApiError(503, "not_configured", "Email sending is not configured.");
    }
    const unsubscribeUrl = `${publicBase()}/api/email-unsubscribe?token=${encodeURIComponent(record.unsubscribeToken)}`;
    const built = buildReportEmail({
      ageRange,
      scoreRange,
      traits,
      dateLabel,
      region,
      hasPhoto: Boolean(photo),
      unsubscribeUrl,
    });
    try {
      await sendEmail({
        to: email,
        subject: built.subject,
        html: built.html,
        text: built.text,
        imageJpegBase64: photo,
      });
    } catch (error) {
      await recordReportMetric("failed");
      throw error;
    }
    await recordReportMetric("sent");
    return ok({ sent: true, email: record.email, unsubscribeToken: record.unsubscribeToken });
  } catch (error) {
    return catchApi(error, "Couldn't send that report.");
  }
}
