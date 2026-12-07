import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  HEARD_ABOUT_ATTRIBUTE,
  HEARD_ABOUT_OPTIONS,
  isHeardAboutValue,
  markHeardAboutLeftIfUnanswered,
  recordHeardAbout,
  shouldShowHeardAbout,
  shouldShowHeardAboutOnHome,
  shouldShowHeardAboutOnResult,
  syncHeardAbout,
  useHeardAboutStore,
  type HeardAboutGate,
} from "./heardAbout";

const mockSetAttributes = jest.fn((_attributes: Record<string, string>) => Promise.resolve());

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    setAttributes: (attributes: Record<string, string>) => mockSetAttributes(attributes),
  },
}));

const open: HeardAboutGate = {
  isPaid: true,
  paywallUp: false,
  attSettled: true,
  answered: false,
  ratingRequestedHere: false,
};

async function resetStore(): Promise<void> {
  await AsyncStorage.clear();
  useHeardAboutStore.setState({
    answer: null,
    sentToRevenueCat: false,
    leftResultUnanswered: false,
  });
  await useHeardAboutStore.persist.rehydrate();
  useHeardAboutStore.setState({
    answer: null,
    sentToRevenueCat: false,
    leftResultUnanswered: false,
  });
}

beforeEach(async () => {
  mockSetAttributes.mockReset();
  mockSetAttributes.mockImplementation(() => Promise.resolve());
  await resetStore();
});

describe("shouldShowHeardAbout", () => {
  it("shows once, only for a paid hunter, and not under the other prompts", () => {
    expect(shouldShowHeardAbout(open)).toBe(true);
    expect(shouldShowHeardAbout({ ...open, isPaid: false })).toBe(false);
    expect(shouldShowHeardAbout({ ...open, paywallUp: true })).toBe(false);
    expect(shouldShowHeardAbout({ ...open, attSettled: false })).toBe(false);
    expect(shouldShowHeardAbout({ ...open, answered: true })).toBe(false);
    expect(shouldShowHeardAbout({ ...open, ratingRequestedHere: true })).toBe(false);
  });

  it("treats Skip as answered, so the card does not return", async () => {
    await recordHeardAbout("skipped");
    const answered = Boolean(useHeardAboutStore.getState().answer);
    expect(answered).toBe(true);
    expect(useHeardAboutStore.getState().answer).toBe("skipped");
    expect(shouldShowHeardAbout({ ...open, answered })).toBe(false);
  });

  it("waits out the rating sheet on a result, and uses Home only after an unanswered leave", () => {
    expect(shouldShowHeardAboutOnResult({ ...open, delayElapsed: false, ratingSettled: true })).toBe(false);
    expect(shouldShowHeardAboutOnResult({ ...open, delayElapsed: true, ratingSettled: false })).toBe(false);
    expect(shouldShowHeardAboutOnResult({
      ...open,
      delayElapsed: true,
      ratingSettled: true,
      ratingRequestedHere: true,
    })).toBe(false);
    expect(shouldShowHeardAboutOnResult({ ...open, delayElapsed: true, ratingSettled: true })).toBe(true);

    expect(shouldShowHeardAboutOnHome({ ...open, leftResultUnanswered: false })).toBe(false);
    expect(shouldShowHeardAboutOnHome({ ...open, leftResultUnanswered: true })).toBe(true);
    expect(shouldShowHeardAboutOnHome({ ...open, leftResultUnanswered: true, isPaid: false })).toBe(false);
    expect(shouldShowHeardAboutOnHome({ ...open, leftResultUnanswered: true, answered: true })).toBe(false);
  });
});

describe("heard_about attribute", () => {
  it("writes the chosen value and does not send it twice", async () => {
    expect(HEARD_ABOUT_OPTIONS).toHaveLength(6);
    expect(HEARD_ABOUT_OPTIONS.map((option) => option.value)).toEqual([
      "app_store_search",
      "facebook",
      "forum_reddit",
      "friend",
      "youtube_creator",
      "other",
    ]);
    expect(isHeardAboutValue("skipped")).toBe(true);

    expect(await recordHeardAbout("facebook")).toBe(true);
    expect(mockSetAttributes).toHaveBeenCalledTimes(1);
    expect(mockSetAttributes).toHaveBeenCalledWith({ [HEARD_ABOUT_ATTRIBUTE]: "facebook" });
    expect(useHeardAboutStore.getState().sentToRevenueCat).toBe(true);
    expect(useHeardAboutStore.getState().leftResultUnanswered).toBe(false);

    mockSetAttributes.mockClear();
    await syncHeardAbout();
    expect(mockSetAttributes).not.toHaveBeenCalled();
  });

  it("retries an answer that has not reached RevenueCat", async () => {
    mockSetAttributes.mockRejectedValueOnce(new Error("offline"));
    expect(await recordHeardAbout("youtube_creator")).toBe(false);
    expect(useHeardAboutStore.getState()).toMatchObject({
      answer: "youtube_creator",
      sentToRevenueCat: false,
    });

    mockSetAttributes.mockResolvedValueOnce(undefined);
    await syncHeardAbout();
    expect(mockSetAttributes).toHaveBeenLastCalledWith({ [HEARD_ABOUT_ATTRIBUTE]: "youtube_creator" });
    expect(useHeardAboutStore.getState().sentToRevenueCat).toBe(true);

    mockSetAttributes.mockClear();
    useHeardAboutStore.setState({ answer: null, sentToRevenueCat: false });
    await syncHeardAbout();
    expect(mockSetAttributes).not.toHaveBeenCalled();
  });

  it("does not write an unknown value", async () => {
    expect(await recordHeardAbout("billboard")).toBe(false);
    expect(mockSetAttributes).not.toHaveBeenCalled();
    expect(useHeardAboutStore.getState().answer).toBeNull();
  });
});

describe("markHeardAboutLeftIfUnanswered", () => {
  it("remembers a paid hunter who left without answering", () => {
    markHeardAboutLeftIfUnanswered(false);
    expect(useHeardAboutStore.getState().leftResultUnanswered).toBe(false);

    markHeardAboutLeftIfUnanswered(true);
    expect(useHeardAboutStore.getState().leftResultUnanswered).toBe(true);

    useHeardAboutStore.setState({ answer: "friend", leftResultUnanswered: false });
    markHeardAboutLeftIfUnanswered(true);
    expect(useHeardAboutStore.getState().leftResultUnanswered).toBe(false);
  });
});
