import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { imageFingerprint } from "./image-fingerprint.js";
import { fingerprintDistance, FINGERPRINT_MAX_DISTANCE } from "./rescore-waiver.js";

async function jpeg(raw: Buffer, width: number, height: number, quality: number): Promise<string> {
  const encoded = await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality }).toBuffer();
  return encoded.toString("base64");
}

function pattern(width: number, height: number, paint: (x: number, y: number) => [number, number, number]): Buffer {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const i = (y * width + x) * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  return raw;
}

test("two encodes of the same photo stay within the follow-up distance", async () => {
  const raw = pattern(48, 32, (x, y) => [x * 5, y * 7, 40 + (x + y) % 20]);
  const soft = await imageFingerprint(await jpeg(raw, 48, 32, 40));
  const hard = await imageFingerprint(await jpeg(raw, 48, 32, 85));
  assert.ok(soft && hard);
  const distance = fingerprintDistance(soft, hard);
  assert.ok(distance != null && distance <= FINGERPRINT_MAX_DISTANCE);
});

test("a different picture is not close enough for a free follow-up", async () => {
  const side = pattern(48, 32, (x) => (x < 24 ? [10, 10, 10] : [240, 240, 240]));
  const stacked = pattern(48, 32, (_x, y) => (y < 16 ? [10, 10, 10] : [240, 240, 240]));
  const left = await imageFingerprint(await jpeg(side, 48, 32, 70));
  const top = await imageFingerprint(await jpeg(stacked, 48, 32, 70));
  assert.ok(left && top);
  const distance = fingerprintDistance(left, top);
  assert.ok(distance != null && distance > FINGERPRINT_MAX_DISTANCE);
});
