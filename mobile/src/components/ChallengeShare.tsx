import React, { useState } from "react";
import { shareChallenge, shareRead, type LeaseNote } from "./LeaseManagerButton";
import { ChallengeButtons } from "./ChallengeButtons";
import { useRemoteConfig } from "../state/remoteConfig";

/**
 * Challenge opens the share sheet with the photo and no age.
 * The result stays on screen. Send the answer shares the usual read after that.
 */
export function ChallengeShare({
  photoUri,
  answer,
  onShared,
  compact = false,
}: {
  photoUri?: string | null;
  answer: LeaseNote;
  onShared: (kind: "challenge" | "share") => void;
  compact?: boolean;
}) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const challenge = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await shareChallenge(photoUri ?? answer.photoUri, useRemoteConfig.getState().copy.challengeText);
      if (!ok) return;
      setSent(true);
      onShared("challenge");
    } catch {
      // He closed the sheet.
    } finally {
      setBusy(false);
    }
  };

  const reveal = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await shareRead({ ...answer, photoUri: photoUri ?? answer.photoUri }, "anyone");
      if (ok) onShared("share");
    } catch {
      // He closed the sheet.
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChallengeButtons
      sent={sent}
      compact={compact}
      onChallenge={() => { void challenge(); }}
      onAnswer={() => { void reveal(); }}
    />
  );
}
