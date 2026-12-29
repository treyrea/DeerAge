/**
 * Transactional email. Uses Resend when RESEND_API_KEY and EMAIL_FROM are set.
 * Tests swap in a fake sender. Missing credentials fail closed.
 */

import { ApiError } from "./wire.js";

export interface OutboundEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  imageJpegBase64?: string | null;
}

export type EmailSender = (message: OutboundEmail) => Promise<void>;

let testSender: EmailSender | null = null;

export function setEmailSenderForTests(next: EmailSender | null): void {
  testSender = next;
}

export function emailSendConfigured(): boolean {
  if (testSender) return true;
  if (process.env.EMAIL_REPORT_DRY_RUN === "1") return true;
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

async function sendWithResend(message: OutboundEmail): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.EMAIL_FROM?.trim() ?? "";
  if (!key || !from) {
    throw new ApiError(503, "not_configured", "Email sending is not configured.");
  }
  const payload: Record<string, unknown> = {
    from,
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  if (message.imageJpegBase64) {
    payload.attachments = [{
      filename: "buck.jpg",
      content: message.imageJpegBase64,
      content_id: "buck-photo",
    }];
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new ApiError(502, "upstream", "The email service did not accept the send.");
  }
}

export async function sendEmail(message: OutboundEmail): Promise<void> {
  if (testSender) {
    await testSender(message);
    return;
  }
  if (process.env.EMAIL_REPORT_DRY_RUN === "1") return;
  await sendWithResend(message);
}
