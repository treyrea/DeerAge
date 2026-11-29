import { TRACKING_PROMPT_DELAY_MS, scheduleTrackingPrompt } from "./useTrackingPrompt";

jest.mock("../lib/metaAttribution", () => ({
  requestTrackingAfterResult: () => Promise.resolve(),
}));

describe("scheduleTrackingPrompt", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("schedules nothing when no result is visible, such as at launch or with a paywall pending", () => {
    const ask = jest.fn();
    expect(scheduleTrackingPrompt(false, ask)).toBeNull();
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS * 3);
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks only after the result has been visible for the delay", () => {
    const ask = jest.fn();
    expect(scheduleTrackingPrompt(true, ask)).toEqual(expect.any(Function));
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS - 1);
    expect(ask).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("cancels the ask when the hunter leaves the result first", () => {
    const ask = jest.fn();
    const cancel = scheduleTrackingPrompt(true, ask);
    cancel?.();
    jest.advanceTimersByTime(TRACKING_PROMPT_DELAY_MS * 2);
    expect(ask).not.toHaveBeenCalled();
  });

  it("waits at least a couple of seconds so the result is read first", () => {
    expect(TRACKING_PROMPT_DELAY_MS).toBeGreaterThanOrEqual(2000);
  });
});
