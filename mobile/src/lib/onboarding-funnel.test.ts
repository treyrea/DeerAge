import { STATE_TOKENS } from "../../../shared/onboarding-log";
import { STATES, TEXAS_REGIONS } from "./onboarding-states";
import {
  DEFAULT_GOAL,
  DEFAULT_STATE_CODE,
  DEFAULT_TEXAS_REGION,
  ONBOARDING_STEP_COUNT,
  buildOnboardingPayload,
  choiceFields,
  finaleModel,
  initialOnboardingAnswers,
  nextIntroLatch,
  onboardingStepId,
  reportOnboarding,
  type OnboardingAnswers,
} from "./onboarding-funnel";

const lookup = (code: string) => STATES.find((state) => state.code === code);

const preset: OnboardingAnswers = {
  stateCode: "TX",
  ecoregion: "Hill Country/Edwards Plateau",
  goal: "shooters_4.5",
};

describe("merged onboarding finale", () => {
  it("is three steps, and the fourth screen is gone", () => {
    expect(ONBOARDING_STEP_COUNT).toBe(3);
    expect([0, 1, 2].map((step) => onboardingStepId(step))).toEqual(["home", "goal", "sample"]);
    expect(onboardingStepId(3)).toBeNull();
  });

  it("puts the sample and the timeline on the last step, with Start scanning", () => {
    const model = finaleModel(true);
    expect(model.stepLabel).toBe("3 of 3");
    expect(model.title).toBe("Here's a sample");
    expect(model.sample.age).toBe("4.5 · SHOOTER");
    expect(model.sample.cues).toContain("Belly has some sag");
    expect(model.timeline).toBe(true);
    expect(model.timelineLabel).toBe("Three free scans");
    expect(model.buttonLabel).toBe("Start scanning");
    expect(model.buttonEnabled).toBe(true);
    expect(model.purchase).toBe(false);
  });

  it("keeps the sample and drops the timeline when the intro is skipped", () => {
    const model = finaleModel(false);
    expect(model.sample.footer).toBe("Aged with DeerAge");
    expect(model.timeline).toBe(false);
    expect(model.buttonLabel).toBe("Open the camera");
    expect(model.purchase).toBe(false);
  });

  it("does not open the camera until the show-once decision is known", () => {
    const model = finaleModel(null);
    expect(model.timeline).toBe(false);
    expect(model.buttonEnabled).toBe(false);
    expect(model.buttonLabel).toBe("Continue");
  });

  it("keeps the timeline up after it is marked seen, and skips paid hunters", () => {
    const fresh = { alreadyShown: false, entitled: false, scanCredits: 0, hydrated: true };
    const shown = nextIntroLatch(null, fresh);
    expect(shown).toBe(true);
    expect(nextIntroLatch(shown, { ...fresh, alreadyShown: true })).toBe(true);
    expect(nextIntroLatch(null, { ...fresh, entitled: true })).toBe(false);
    expect(nextIntroLatch(null, { ...fresh, scanCredits: 2 })).toBe(false);
    expect(nextIntroLatch(null, { ...fresh, editing: true })).toBe(false);
    expect(nextIntroLatch(null, { ...fresh, hydrated: false })).toBeNull();
  });
});

describe("onboarding answers", () => {
  it("preselects Texas, Hill Country, and shooters 4.5+ when nothing is saved", () => {
    expect(initialOnboardingAnswers({}, lookup)).toEqual({
      stateCode: DEFAULT_STATE_CODE,
      ecoregion: DEFAULT_TEXAS_REGION,
      goal: DEFAULT_GOAL,
    });
  });

  it("keeps a saved home instead of replacing it with the product default", () => {
    expect(initialOnboardingAnswers({
      stateCode: "IA",
      ecoregion: "Midwest",
      goal: "trophy",
    }, lookup)).toEqual({
      stateCode: "IA",
      ecoregion: "Midwest",
      goal: "trophy",
    });
  });

  it("maps every home region the screen can show onto a log token", () => {
    const names = new Set<string>(TEXAS_REGIONS);
    for (const state of STATES) {
      expect(STATE_TOKENS).toContain(state.code);
      if (state.ecoregion) names.add(state.ecoregion);
    }
    for (const name of names) {
      expect(choiceFields("home", preset, { ...preset, ecoregion: name }).region).toBeTruthy();
    }
  });
});

describe("onboarding step log", () => {
  it("records a view with no choices and no extra fields", () => {
    const payload = buildOnboardingPayload({ action: "viewed", step: "home" });
    expect(payload).toEqual({ action: "viewed", step: "home" });
  });

  it("records kept defaults on home, and only the goal on the next step", () => {
    expect(buildOnboardingPayload({
      action: "continued",
      step: "home",
      preset,
      chosen: preset,
    })).toEqual({
      action: "continued",
      step: "home",
      state: "TX",
      region: "hill_country",
      stateDefault: "kept",
      regionDefault: "kept",
    });
    expect(buildOnboardingPayload({
      action: "continued",
      step: "goal",
      preset,
      chosen: { ...preset, goal: "trophy" },
    })).toEqual({
      action: "continued",
      step: "goal",
      goal: "trophy",
      goalDefault: "changed",
    });
    expect(buildOnboardingPayload({
      action: "continued",
      step: "home",
      preset,
      chosen: { ...preset, stateCode: "IA", ecoregion: "Midwest" },
    })).toEqual({
      action: "continued",
      step: "home",
      state: "IA",
      region: "midwest",
      stateDefault: "changed",
      regionDefault: "changed",
    });
  });

  it("records the camera open with the final choices, and drops text that is not a token", () => {
    const payload = buildOnboardingPayload({
      action: "completed",
      preset,
      chosen: {
        stateCode: "Iowa",
        ecoregion: "not a region",
        goal: "shooters_4.5",
      },
    });
    expect(payload).toEqual({
      action: "completed",
      goal: "shooters_4.5",
      stateDefault: "changed",
      regionDefault: "changed",
      goalDefault: "kept",
    });
    expect(JSON.stringify(payload)).not.toContain("Iowa");
    expect(JSON.stringify(payload)).not.toContain("@");
  });

  it("does not throw when the send fails, and it returns before the send finishes", async () => {
    const syncThrow = () => {
      throw new Error("offline");
    };
    expect(() => reportOnboarding({ action: "viewed", step: "sample" }, syncThrow)).not.toThrow();

    let calls = 0;
    const later = () => {
      calls += 1;
      return Promise.reject(new Error("500"));
    };
    reportOnboarding({ action: "viewed", step: "goal" }, later);
    expect(calls).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toBe(1);
  });
});
