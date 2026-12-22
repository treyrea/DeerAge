import { MONTHLY_PRODUCT_ID, SCAN_PACK_10_ID } from "./products";
import {
  ANNUAL_PASS_DETAIL,
  ANNUAL_PASS_DISCLOSURE,
  ANNUAL_PASS_NOTE,
  ANNUAL_PASS_PRODUCT_ID,
  MOMENT_VALUE_PROP,
  MONTHLY_DETAIL,
  SEASON_PASS_DETAIL,
  SEASON_PASS_DISCLOSURE,
  SEASON_PASS_NOTE,
  WEEKEND_PACK_DETAIL,
  paywallDisclosure,
  paywallMoment,
  paywallOffer,
  paywallPlanNote,
  winBackCta,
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
    expect(offer.plans[2]?.detail).toBe("10 scans · Never expire");
    expect(offer.selected).toBe("season");
    expect(offer.seasonHidden).toBe(false);
    expect(paywallDisclosure("pack")).toMatch(/One-time purchase/);
    expect(paywallDisclosure("pack")).toMatch(/Not a subscription/);
    expect(paywallDisclosure("pack").toLowerCase()).not.toMatch(/renew/);
    expect(paywallDisclosure("season").toLowerCase()).not.toMatch(/every month/);
    expect(paywallDisclosure("monthly").toLowerCase()).toMatch(/every month/);
    expect(paywallDisclosure("season")).toBe(SEASON_PASS_DISCLOSURE);
    expect(paywallDisclosure("season").toLowerCase()).toMatch(/does not renew/);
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

describe("annual pass mode", () => {
  const seasonMonthlyPack = [
    { productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" },
    { productId: ANNUAL_PASS_PRODUCT_ID, priceString: "€39,99" },
    { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
    { productId: SCAN_PACK_10_ID, priceString: "$2.99" },
  ];

  it("keeps Season Pass when the remote-config switch is off, even if Annual Pass is priced", () => {
    const offer = paywallOffer({
      packages: seasonMonthlyPack,
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
      annualPass: false,
      annualProductId: ANNUAL_PASS_PRODUCT_ID,
    });
    expect(offer.annualPass).toBe(false);
    expect(offer.plans.map((plan) => plan.title)).toEqual(["Season Pass", "Monthly", "Weekend Pack"]);
    expect(offer.plans[0]?.productId).toBe(SEASON_PASS_PRODUCT_ID);
    expect(offer.plans[0]?.detail).toBe(SEASON_PASS_DETAIL);
    expect(offer.plans[0]?.priceLabel).toBe("$19.99");
    expect(JSON.stringify(offer)).not.toContain("Annual Pass");
    expect(JSON.stringify(offer)).not.toContain("€39,99");
    expect(paywallPlanNote(false)).toBe(SEASON_PASS_NOTE);
    expect(winBackCta("", false)).toBe("See Season Pass");
  });

  it("replaces Season Pass with Annual Pass and the live store price when the switch is on", () => {
    const offer = paywallOffer({
      packages: seasonMonthlyPack,
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
      annualPass: true,
      annualProductId: ANNUAL_PASS_PRODUCT_ID,
    });
    expect(offer.annualPass).toBe(true);
    expect(offer.selected).toBe("season");
    expect(offer.seasonHidden).toBe(false);
    expect(offer.plans.map((plan) => plan.title)).toEqual(["Annual Pass", "Monthly", "Weekend Pack"]);
    expect(offer.plans[0]?.productId).toBe(ANNUAL_PASS_PRODUCT_ID);
    expect(offer.plans[0]?.detail).toBe(ANNUAL_PASS_DETAIL);
    expect(offer.plans[0]?.priceLabel).toBe("€39,99");
    expect(offer.primaryProductId).toBe(ANNUAL_PASS_PRODUCT_ID);
    expect(JSON.stringify(offer)).not.toContain("$39.99");
    expect(JSON.stringify(offer)).not.toContain("Through Jan 31");
    expect(JSON.stringify(offer)).not.toContain("One payment");
    expect(JSON.stringify(offer)).not.toContain("does not renew");
    expect(paywallPlanNote(true)).toBe(ANNUAL_PASS_NOTE);
    expect(paywallPlanNote(true).toLowerCase()).toMatch(/year/);
    expect(paywallPlanNote(true).toLowerCase()).toMatch(/renew/);
    expect(winBackCta("", true)).toBe("See Annual Pass");
    expect(winBackCta("winback_annual", true)).toBe("See the return offer");
  });

  it("uses Apple auto-renewal wording for Annual Pass and never the Season Pass one-payment lines", () => {
    const disclosure = paywallDisclosure("season", true);
    expect(disclosure).toBe(ANNUAL_PASS_DISCLOSURE);
    expect(disclosure.toLowerCase()).toMatch(/every year/);
    expect(disclosure.toLowerCase()).toMatch(/auto-renews annually unless canceled/);
    expect(disclosure.toLowerCase()).not.toMatch(/does not renew/);
    expect(disclosure).not.toContain("Through Jan 31");
    expect(disclosure).not.toContain("One payment");
    expect(disclosure).not.toContain("One-time payment");
    expect(paywallDisclosure("monthly", true).toLowerCase()).toMatch(/every month/);
    expect(paywallDisclosure("pack", true)).toMatch(/Not a subscription/);
  });

  it("falls back to Season Pass when Annual Pass is on but the annual product is missing", () => {
    const offer = paywallOffer({
      packages: [
        { productId: SEASON_PASS_PRODUCT_ID, priceString: "$19.99" },
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
        { productId: SCAN_PACK_10_ID, priceString: "$2.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
      annualPass: true,
      annualProductId: ANNUAL_PASS_PRODUCT_ID,
    });
    expect(offer.annualPass).toBe(false);
    expect(offer.seasonHidden).toBe(false);
    expect(offer.selected).toBe("season");
    expect(offer.plans.map((plan) => plan.title)).toEqual(["Season Pass", "Monthly", "Weekend Pack"]);
    expect(offer.plans[0]?.productId).toBe(SEASON_PASS_PRODUCT_ID);
    expect(paywallDisclosure("season", offer.annualPass)).toBe(SEASON_PASS_DISCLOSURE);
  });

  it("keeps Monthly and Weekend Pack when Annual Pass is on and neither pass is priced", () => {
    const offer = paywallOffer({
      packages: [
        { productId: MONTHLY_PRODUCT_ID, priceString: "$12.99" },
        { productId: SCAN_PACK_10_ID, priceString: "$2.99" },
      ],
      monthlyProductId: MONTHLY_PRODUCT_ID,
      seasonProductId: SEASON_PASS_PRODUCT_ID,
      packProductId: SCAN_PACK_10_ID,
      annualPass: true,
      annualProductId: ANNUAL_PASS_PRODUCT_ID,
    });
    expect(offer.annualPass).toBe(false);
    expect(offer.seasonHidden).toBe(true);
    expect(offer.selected).toBe("monthly");
    expect(offer.plans.map((plan) => plan.id)).toEqual(["monthly", "pack"]);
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
