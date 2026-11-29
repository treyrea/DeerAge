import { cameraOpensWithoutHuntRegion, regionPromptCopy, scanAnalysisContext, shouldPromptForRegion } from "./hunt-region";
import { speciesForEcoregion, type HunterProfileState } from "../state/hunterProfile";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
    removeItem: jest.fn(() => Promise.resolve()),
  },
}));

function profile(patch: Partial<HunterProfileState>): HunterProfileState {
  return {
    hydrated: true,
    completed: true,
    stateCode: "",
    stateName: "",
    ecoregion: "",
    landType: "private",
    goal: "shooters_4.5",
    species: "whitetail",
    huntStateCode: "",
    huntStateName: "",
    huntEcoregion: "",
    huntLabel: "",
    huntDay: "",
    leaseManagerName: "",
    leaseManagerPhone: "",
    leaseRules: false,
    leaseRulesChosen: false,
    helpImprove: false,
    goodResultCount: 0,
    hasRequestedReview: false,
    sessionCount: 1,
    reviewAskedForVersion: null,
    wrongReportAt: null,
    dismissedUpdateVersion: null,
    firstScanTipSeen: false,
    regionPromptDismissed: false,
    complete: () => undefined,
    setHydrated: () => undefined,
    noteGoodResult: () => 0,
    markReviewRequested: () => undefined,
    noteSession: () => undefined,
    markReviewAsked: () => undefined,
    noteWrongReport: () => undefined,
    dismissUpdate: () => undefined,
    markFirstScanTipSeen: () => undefined,
    confirmHunt: () => undefined,
    dismissRegionPrompt: () => undefined,
    setLeaseManager: () => undefined,
    setLeaseRules: () => undefined,
    setHelpImprove: () => undefined,
    ...patch,
  };
}

describe("region-optional flow", () => {
  it("opens the camera when today's hunt region was never confirmed", () => {
    expect(cameraOpensWithoutHuntRegion(false)).toBe(true);
    expect(cameraOpensWithoutHuntRegion(true)).toBe(true);
  });

  it("prompts once, then hides after dismiss or a chosen region", () => {
    expect(shouldPromptForRegion({ regionPromptDismissed: false, huntStateCode: "" })).toBe(true);
    expect(shouldPromptForRegion({ regionPromptDismissed: true, huntStateCode: "" })).toBe(false);
    expect(shouldPromptForRegion({ regionPromptDismissed: false, huntStateCode: "TX" })).toBe(false);
  });

  it("uses home when the hunt region is unset", () => {
    const context = scanAnalysisContext(profile({
      stateCode: "IA",
      stateName: "Iowa",
      ecoregion: "Midwest",
      species: "whitetail",
    }));
    expect(context).toMatchObject({
      state: "IA",
      ecoregion: "Midwest",
      homeState: "IA",
      homeEcoregion: "Midwest",
      species: "whitetail",
    });
    expect(regionPromptCopy({ stateCode: "IA", stateName: "Iowa", ecoregion: "Midwest", label: "Midwest" }).body).toMatch(/Midwest/);
  });

  it("still builds a scan context when no region is set", () => {
    const context = scanAnalysisContext(profile({}));
    expect(context.state).toBe("");
    expect(context.ecoregion).toBe("");
    expect(context.homeState).toBe("");
    expect(context.homeEcoregion).toBe("");
    expect(context.species).toBe("whitetail");
    expect(speciesForEcoregion("")).toBe("whitetail");
    expect(regionPromptCopy({ stateCode: "", stateName: "", ecoregion: "", label: "home" }).body).toMatch(/no region/);
  });
});
