/**
 * A coarse fingerprint of a scan photo, so a follow-up can be the same deer
 * and not a different one. Two JPEG encodes of one photo stay close.
 * A different picture does not. This is not an identity and is not stored per user.
 */

import sharp from "sharp";

const PIXELS = 64;

function bareBase64(image: string): string {
  return image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
}

/** 16 hex chars, or null when the bytes are not a readable image. */
export async function imageFingerprint(imageBase64: string): Promise<string | null> {
  try {
    const raw = await sharp(Buffer.from(bareBase64(imageBase64), "base64"))
      .resize(8, 8, { fit: "fill" })
      .grayscale()
      .raw()
      .toBuffer();
    if (raw.length < PIXELS) return null;
    let sum = 0;
    for (let i = 0; i < PIXELS; i += 1) sum += raw[i] ?? 0;
    const mean = sum / PIXELS;
    let hex = "";
    for (let i = 0; i < PIXELS; i += 4) {
      let nibble = 0;
      for (let bit = 0; bit < 4; bit += 1) {
        if ((raw[i + bit] ?? 0) >= mean) nibble |= 1 << (3 - bit);
      }
      hex += nibble.toString(16);
    }
    return hex;
  } catch {
    return null;
  }
}

export async function fingerprintsOf(images: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const image of images) {
    const hash = await imageFingerprint(image);
    if (hash) out.push(hash);
  }
  return out;
}
