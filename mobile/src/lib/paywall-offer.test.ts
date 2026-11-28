import { MONTHLY_PRODUCT_ID } from "./products";
import { MOMENT_VALUE_PROP, MONTHLY_DETAIL, SEASON_PASS_DETAIL, paywallMoment, paywallOffer } from "./paywall-offer";
import { SEASON_PASS_PRODUCT_ID } from "../../../shared/season-pass";

describe("paywall ordering", () => {
  const packages = [
    { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
    { productId: SEASON_PASS_PRODUCT_ID, priceString: "€19,99" },
  ];

  it("puts Season Pass first, preselected, with the store price", () => {
    const offer = paywallOffer({ packages, monthlyProductId: MONTHLY_PRODUCT_ID, seasonProductId: SEASON_PASS_PRODUCT_ID });
    expect(offer.plans.map((plan) => plan.id)).toEqual(["season", "monthly"]);
    expect(offer.selected).toBe("season");
    expect(offer.seasonHidden).toBe(false);
    expect(offer.plans[0]?.priceLabel).toBe("€19,99");
    expect(offer.plans[0]?.detail).toBe(SEASON_PASS_DETAIL);
    expect(offer.plans[1]?.priceLabel).toBe("$12.99");
    expect(offer.plans[1]?.detail).toBe(MONTHLY_DETAIL);
    expect(JSON.stringify(offer)).not.toContain("$19.99");
  });

  it("hides Season Pass when the offering does not return it", () => {
    const offer = paywallOffer({
      packages: [{ productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" }],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
    });
    expect(offer.seasonHidden).toBe(true);
    expect(offer.plans.map((plan) => plan.id)).toEqual(["monthly"]);
    expect(offer.selected).toBe("monthly");
  });

  it("hides Season Pass when the store price is blank", () => {
    const offer = paywallOffer({
      packages: [
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "  " },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
    });
    expect(offer.seasonHidden).toBe(true);
    expect(offer.selected).toBe("monthly");
  });
});

describe("moment of value", () => {
  it("builds an age and score line from the hunter's result", () => {
    const moment = paywallMoment({
      imageUri: "file:///buck.jpg",
      ageLabel: "4.5–5.5",
      call: "SHOOTER",
      score: 142.2,
      confidence: 80,
    });
    expect(moment).toEqual({
      imageUri: "file:///buck.jpg",
      headline: "4.5–5.5",
      call: "SHOOTER · 142 gross",
      confidence: 80,
    });
    expect(MOMENT_VALUE_PROP).toBe("Keep aging bucks like this one.");
  });

  it("returns nothing when there is no photo or result", () => {
    expect(paywallMoment({ ageLabel: "  ", call: "" })).toBeNull();
  });
});
