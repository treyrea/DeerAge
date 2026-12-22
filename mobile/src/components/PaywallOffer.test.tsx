import React from "react";
import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";
import { PaywallOffer, PRE_SHOT_RECORDS_ACCESSIBILITY, PRE_SHOT_RECORDS_LABEL } from "./PaywallOffer";
import { PAYWALL_HERO_HEIGHT, paywallHeroHeight } from "../lib/exact-age-compare";
import { ANNUAL_PASS_DETAIL, ANNUAL_PASS_DISCLOSURE, ANNUAL_PASS_NOTE, SEASON_PASS_DETAIL } from "../lib/paywall-offer";

type Node = {
  props: { style?: unknown; accessibilityLabel?: string };
  findByProps: (props: Record<string, unknown>) => Node;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require("react-test-renderer") as {
  act: (callback: () => void) => void;
  create: (element: React.ReactElement) => {
    toJSON: () => unknown;
    root: Node;
  };
};

const flat = (style: unknown) => (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle & ViewStyle;

function renderOffer(showExactAgeCompare: boolean) {
  let tree!: ReturnType<typeof TestRenderer.create>;
  TestRenderer.act(() => {
    tree = TestRenderer.create(
      <PaywallOffer
        topInset={47}
        bottomInset={34}
        quietDismiss
        restoring={false}
        onClose={() => undefined}
        onRestore={() => undefined}
        summary={{ imageUri: "file:///buck.jpg", headline: "3.5", call: "SHOOTER" }}
        headline="Keep aging this season."
        firstResult
        showMomentLine={false}
        showPlanNotes={false}
        timeline={null}
        seasonAvailable
        subhead=""
        fairUsePerDay={40}
        recordsOn={false}
        plans={[{
          id: "season",
          title: "Season Pass",
          detail: SEASON_PASS_DETAIL,
          priceLabel: "$19.99",
          trialLabel: null,
        }]}
        selected="season"
        onSelect={() => undefined}
        loading={false}
        error={null}
        purchasing={false}
        onBuy={() => undefined}
        disclosure="One-time payment charged to your Apple ID. Season Pass does not renew."
        proofLine="Right on 8 in 10 bucks"
        showExactAgeCompare={showExactAgeCompare}
      />,
    );
  });
  return tree;
}

describe("PaywallOffer exact age comparison", () => {
  it("hides the comparison and keeps the photo until the flag is on", () => {
    const hidden = renderOffer(false);
    const hiddenJson = JSON.stringify(hidden.toJSON());
    expect(hiddenJson).not.toContain("Right on 8 in 10");
    expect(hiddenJson).not.toContain("55%");
    expect(hiddenJson).toContain("8 of 10 right");
    expect(hiddenJson).toContain("About 4 of 10 right");
    expect(hiddenJson).toContain("Super accurate");
    expect(hiddenJson).toContain("The Roachster");
    expect(hiddenJson.indexOf("paywall-review")).toBeGreaterThan(hiddenJson.indexOf("age-targets"));
    expect(hiddenJson.indexOf("paywall-plan-season")).toBeGreaterThan(hiddenJson.indexOf("paywall-review"));
    expect(flat(hidden.root.findByProps({ testID: "paywall-hero" }).props.style).height).toBe(PAYWALL_HERO_HEIGHT);

    const shown = renderOffer(true);
    const shownJson = JSON.stringify(shown.toJSON());
    expect(shownJson).not.toContain("55%");
    expect(shownJson).not.toContain("Right on 8 in 10");
    expect(flat(shown.root.findByProps({ testID: "paywall-hero" }).props.style).height).toBe(paywallHeroHeight(true, true));
    expect(shownJson).toContain(SEASON_PASS_DETAIL);
    expect(shownJson).not.toContain("Season ends Jan 31. One payment, no renewal");
    expect(shownJson).not.toContain("Billed every month. Cancel anytime.");
  });

  it("replaces the pre-shot sentence with an icon row and keeps the sentence for VoiceOver", () => {
    let tree!: ReturnType<typeof TestRenderer.create>;
    TestRenderer.act(() => {
      tree = TestRenderer.create(
        <PaywallOffer
          topInset={47}
          bottomInset={34}
          quietDismiss={false}
          restoring={false}
          onClose={() => undefined}
          onRestore={() => undefined}
          summary={null}
          headline="Know if he's a shooter."
          firstResult={false}
          showMomentLine={false}
          showPlanNotes={false}
          timeline={null}
          seasonAvailable
          subhead=""
          fairUsePerDay={40}
          recordsOn
          plans={[]}
          selected="season"
          onSelect={() => undefined}
          loading={false}
          error={null}
          purchasing={false}
          onBuy={() => undefined}
          disclosure={null}
          proofLine="Right on 8 in 10 bucks"
        />,
      );
    });
    const row = tree.root.findByProps({ testID: "paywall-records" });
    expect(row.props.accessibilityLabel).toBe(PRE_SHOT_RECORDS_ACCESSIBILITY);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain(PRE_SHOT_RECORDS_LABEL);
    expect(json).not.toContain("Right on 8 in 10");
    expect(json).not.toContain("55%");
  });

  it("shows Annual Pass copy and auto-renewal disclosure when that plan is on screen", () => {
    let tree!: ReturnType<typeof TestRenderer.create>;
    TestRenderer.act(() => {
      tree = TestRenderer.create(
        <PaywallOffer
          topInset={47}
          bottomInset={34}
          quietDismiss={false}
          restoring={false}
          onClose={() => undefined}
          onRestore={() => undefined}
          summary={null}
          headline="Keep aging deer"
          firstResult={false}
          showMomentLine={false}
          showPlanNotes
          timeline={null}
          seasonAvailable
          annualPass
          subhead=""
          fairUsePerDay={40}
          recordsOn={false}
          plans={[{
            id: "season",
            title: "Annual Pass",
            detail: ANNUAL_PASS_DETAIL,
            priceLabel: "$39.99",
            trialLabel: null,
          }]}
          selected="season"
          onSelect={() => undefined}
          loading={false}
          error={null}
          purchasing={false}
          onBuy={() => undefined}
          disclosure={ANNUAL_PASS_DISCLOSURE}
        />,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("Annual Pass");
    expect(json).toContain(ANNUAL_PASS_DETAIL);
    expect(json).toContain(ANNUAL_PASS_NOTE);
    expect(json).toContain("$39.99");
    expect(json).toContain("auto-renews annually unless canceled");
    expect(json).not.toContain("Through Jan 31");
    expect(json).not.toContain("One payment");
    expect(json).not.toContain("does not renew");
    expect(json).not.toContain("Season Pass");
  });
});