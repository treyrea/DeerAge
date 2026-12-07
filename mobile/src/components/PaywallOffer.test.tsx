import React from "react";
import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";
import { PaywallOffer, PRE_SHOT_RECORDS_ACCESSIBILITY, PRE_SHOT_RECORDS_LABEL } from "./PaywallOffer";
import { PAYWALL_HERO_HEIGHT, paywallHeroHeight } from "../lib/exact-age-compare";
import { SEASON_PASS_DETAIL } from "../lib/paywall-offer";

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
    expect(hiddenJson).toContain("Right on 8 in 10 bucks");
    expect(hiddenJson).toContain("Super accurate");
    expect(hiddenJson).toContain("The Roachster");
    expect(hiddenJson.indexOf("paywall-review")).toBeGreaterThan(hiddenJson.indexOf("proof-line"));
    expect(hiddenJson).not.toContain("exact-age-compare");
    expect(flat(hidden.root.findByProps({ testID: "paywall-hero" }).props.style).height).toBe(PAYWALL_HERO_HEIGHT);

    const shown = renderOffer(true);
    const shownJson = JSON.stringify(shown.toJSON());
    expect(shownJson.indexOf("exact-age-compare")).toBeGreaterThan(shownJson.indexOf("paywall-review"));
    expect(shownJson.indexOf("paywall-review")).toBeGreaterThan(shownJson.indexOf("proof-line"));
    expect(shownJson).toContain("DeerAge 55%");
    expect(shownJson).toContain("Wildlife pros 36%");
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
    expect(json).toContain("Right on 8 in 10 bucks");
  });
});