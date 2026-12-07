import { useEffect, useRef, useState } from "react";
import {
  REVIEW_PROMPT_DELAY_MS,
  isQualifyingGoodResult,
  maybeRequestStoreReview,
  type ReviewSubject,
} from "../lib/reviewPrompt";
import { scheduleCommunityPrompt } from "../state/communityStore";

function subjectKey(subject?: ReviewSubject | null): string {
  if (!subject) return "";
  return [
    subject.resultId ?? "",
    subject.fieldCall ?? "",
    String(subject.confidence ?? ""),
    subject.imageQuality ?? "",
    subject.isRange ? "1" : "0",
    subject.outcome ?? "",
  ].join("|");
}

/**
 * A finished read stays on screen. The rating sheet waits until the result
 * has been visible for a moment, and only for a confident age call.
 * Plans and the community note still wait until he leaves.
 */
export function useResultFollowUp(enabled: boolean, subject?: ReviewSubject | null) {
  const rescan = useRef(false);
  const subjectRef = useRef(subject);
  subjectRef.current = subject;
  const key = subjectKey(subject);
  const seenKey = useRef<string | null>(null);
  const [ratingRequested, setRatingRequested] = useState(false);
  const [ratingSettled, setRatingSettled] = useState(false);

  useEffect(() => {
    if (seenKey.current !== key) {
      seenKey.current = key;
      setRatingRequested(false);
      setRatingSettled(false);
    }
    if (!enabled || rescan.current) return undefined;
    const current = subjectRef.current;
    if (!current || !isQualifyingGoodResult({ ...current, moment: "scan" })) {
      setRatingSettled(true);
      return undefined;
    }
    const scan: ReviewSubject = { ...current, moment: "scan" };
    void maybeRequestStoreReview(scan, { request: false });
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled || rescan.current) return;
      void maybeRequestStoreReview(scan).then((asked) => {
        if (asked) setRatingRequested(true);
        if (!cancelled) setRatingSettled(true);
      });
    }, REVIEW_PROMPT_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, key]);

  useEffect(() => {
    if (!enabled) return undefined;
    const started = Date.now();
    return () => {
      if (rescan.current) return;
      if (Date.now() - started < 800) return;
      scheduleCommunityPrompt();
    };
  }, [enabled]);

  return {
    markRescan: () => {
      rescan.current = true;
    },
    noteSavedOrShared: (moment: "save" | "share" | "challenge") => {
      if (rescan.current) return;
      const current = subjectRef.current;
      if (!current) return;
      void maybeRequestStoreReview({ ...current, moment: moment === "challenge" ? "share" : moment }).then((asked) => {
        if (asked) setRatingRequested(true);
      });
    },
    /** True once this result asked Apple for a rating. The attribution card stays off it. */
    ratingRequested,
    /** False while a qualifying read is still inside the rating delay. */
    ratingSettled,
  };
}
