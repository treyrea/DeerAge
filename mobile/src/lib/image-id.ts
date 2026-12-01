/**
 * Same pixels under a new picker path still count as the same photo.
 * A failed read falls back to the file URI.
 */

import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";

export async function fingerprintImageUri(uri: string): Promise<string | null> {
  try {
    if (!uri) return null;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return null;
    const bytes = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    if (!bytes) return null;
    return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, bytes);
  } catch {
    return null;
  }
}
