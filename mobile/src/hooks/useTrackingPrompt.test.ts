import {
  TRACKING_MAX_ATTEMPTS,
  TRACKING_PROMPT_DELAY_MS,
  TRACKING_RETRY_DELAY_MS,
  scheduleTrackingPrompt,
  shouldShowTrackingPrompt,
} from "./useTrackingPrompt";
import type { TrackingAskOutcome } from "../lib/metaAttribution";

jest.mock("../lib/metaAttribution", () => ({
  requestTrackingAfterResult: () => Promise.resolve("done"),
}));

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

describe("scheduleTrackingPrompt", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("schedules nothing when no result is visible, such as at launch or with a paywall pending", () => {
    const ask = jest.fn(() => Promise.resolve<TrackingAskOutcome>("done"));
    expect(scheduleTrackingPrompt(false, ask)).toBeNull();
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS * 3);
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks only after the result has been visible for the delay, and once when Apple answers", async () => {
    const ask = jest.fn(() => Promise.resolve<TrackingAskOutcome>("done"));
    expect(scheduleTrackingPrompt(true, ask)).toEqual(expect.any(Function));
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS - 1);
    expect(ask).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(ask).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(TRACKING_RETRY_DELAY_MS * 5);
    await flush();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("retries when iOS did not show the prompt, up to the attempt limit", async () => {
    const ask = jest.fn(() => Promise.resolve<TrackingAskOutcome>("not_shown"));
    scheduleTrackingPrompt(true, ask);
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS);
    await flush();
    for (let i = 1; i < TRACKING_MAX_ATTEMPTS + 2; i += 1) {
      jest.advanceTimersByTime(TRACKING_RETRY_DELAY_MS);
      await flush();
    }
    expect(ask).toHaveBeenCalledTimes(TRACKING_MAX_ATTEMPTS);
  });

  it("retries after an error, then stops once Apple answers", async () => {
    const outcomes: TrackingAskOutcome[] = ["error", "done"];
    const ask = jest.fn(() => Promise.resolve(outcomes.shift() ?? "done"));
    scheduleTrackingPrompt(true, ask);
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS);
    await flush();
    jest.advanceTimersByTime(TRACKING_RETRY_DELAY_MS);
    await flush();
    jest.advanceTimersByTime(TRACKING_RETRY_DELAY_MS * 3);
    await flush();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("cancels the ask when the hunter leaves the result first", () => {
    const ask = jest.fn(() => Promise.resolve<TrackingAskOutcome>("done"));
    const cancel = scheduleTrackingPrompt(true, ask);
    cancel?.();
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS * 2);
    expect(ask).not.toHaveBeenCalled();
  });

  it("cancels pending retries when the hunter leaves", async () => {
    const ask = jest.fn(() => Promise.resolve<TrackingAskOutcome>("not_shown"));
    const cancel = scheduleTrackingPrompt(true, ask);
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS);
    await flush();
    cancel?.();
    jest.advanceTimersByTime(TRACKING_RETRY_DELAY_MS * 3);
    await flush();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("waits at least a couple of seconds so the result is read first", () => {
    expect(TRACKING_PROMPT_DELAY_MS).toBeGreaterThanOrEqual(2000);
  });
});

describe("shouldShowTrackingPrompt", () => {
  it("asks on any finished result, including a failed quick check with no age or paywall summary", () => {
    expect(shouldShowTrackingPrompt(true, false)).toBe(true);
  });

  it("asks on a range or low-confidence result the same as a clean read", () => {
    expect(shouldShowTrackingPrompt(true)).toBe(true);
  });

  it("does not ask at launch or while a scan is still processing", () => {
    expect(shouldShowTrackingPrompt(false, false)).toBe(false);
  });

  it("does not ask while the paywall is covering the result", () => {
    expect(shouldShowTrackingPrompt(true, true)).toBe(false);
  });
});
