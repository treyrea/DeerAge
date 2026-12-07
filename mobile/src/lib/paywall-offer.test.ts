import { MONTHLY_PRODUCT_ID, SCAN_PACK_10_ID } from "./products";
import {
  MOMENT_VALUE_PROP,
  MONTHLY_DETAIL,
  SEASON_PASS_DETAIL,
  WEEKEND_PACK_DETAIL,
  paywallDisclosure,
  paywallMoment,
  paywallOffer,
} from "./paywall-offer";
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

  it("lists Season Pass, Monthly, then Weekend Pack, with Season Pass selected", () => {
    const offer = paywallOffer({
      packages: [
        { productId: SCAN_PACK_10_ID, priceString: "$2.99" },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "€19,99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
    });
    expect(offer.plans.map((plan) => plan.id)).toEqual(["season", "monthly", "pack"]);
    expect(offer.plans.map((plan) => plan.title)).toEqual(["Season Pass", "Monthly", "Weekend Pack"]);
    expect(offer.plans.map((plan) => plan.priceLabel)).toEqual(["€19,99", "$12.99", "$2.99"]);
    expect(offer.plans[2]?.detail).toBe(WEEKEND_PACK_DETAIL);
    expect(offer.plans[2]?.detail).toBe("10 scans · never expire · carry over to next season · no subscription");
    expect(offer.selected).toBe("season");
    expect(offer.seasonHidden).toBe(false);
    expect(paywallDisclosure("pack")).toMatch(/One-time purchase/);
    expect(paywallDisclosure("pack")).toMatch(/Not a subscription/);
    expect(paywallDisclosure("pack").toLowerCase()).not.toMatch(/renew/);
    expect(paywallDisclosure("season").toLowerCase()).not.toMatch(/every month/);
    expect(paywallDisclosure("monthly").toLowerCase()).toMatch(/every month/);
  });

  it("hides Weekend Pack when the product is missing and still selects Season Pass", () => {
    const offer = paywallOffer({
      packages: [
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
    });
    expect(offer.plans.map((plan) => plan.id)).toEqual(["season", "monthly"]);
    expect(offer.selected).toBe("season");
    expect(offer.seasonHidden).toBe(false);
  });

  it("hides Weekend Pack when the store price is blank", () => {
    const offer = paywallOffer({
      packages: [
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
        { productId: SCAN_PACK_10_ID, priceString: "  " },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
    });
    expect(offer.plans.map((plan) => plan.id)).toEqual(["season", "monthly"]);
    expect(offer.selected).toBe("season");
  });

  it("selects Monthly when Season Pass is hidden and still lists Weekend Pack", () => {
    const offer = paywallOffer({
      packages: [
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
        { productId: SCAN_PACK_10_ID, priceString: "£2.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
    });
    expect(offer.seasonHidden).toBe(true);
    expect(offer.selected).toBe("monthly");
    expect(offer.plans.map((plan) => plan.id)).toEqual(["monthly", "pack"]);
    expect(offer.plans[1]?.priceLabel).toBe("£2.99");
    expect(offer.plans[0]?.detail).toBe(MONTHLY_DETAIL);
    expect(offer.plans[0]?.title).toBe("Monthly");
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
