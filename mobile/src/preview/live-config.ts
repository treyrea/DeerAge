/** Fetched from https://deerage-api.vercel.app/api/config for the confidence preview. */
export const liveConfig = {
  "ok": true,
  "minVersion": "1.0.8",
  "latestVersion": "1.0.9",
  "minSupportedVersion": "1.0.0",
  "recommendedVersion": "1.0.9",
  "model": "gpt-5.6-sol",
  "freeLifetimeAnalyses": 3,
  "fairUsePerDay": 10,
  "fairUsePerMonth": 40,
  "flags": {
    "feed": true,
    "polls": true,
    "pushPrompt": true,
    "emailPrompt": true,
    "legacyCard": true,
    "harvestCheck": true,
    "ratingPrompt": true,
    "shootOrPass": true,
    "preShotRecord": true,
    "showExactAgeCompare": true,
    "annualPass": false
  },
  "copy": {
    "paywallHeadline": "",
    "paywallSubhead": "",
    "homeTips": [],
    "seasonalBanner": "",
    "regionHeadsUp": "",
    "leaseManagerText": "{age} \u00b7 {call} \u00b7 lease minimum {minimum}\n{region}\n{time}\n{link}\n\nAged with DeerAge: https://apps.apple.com/us/app/deerage/id6755117006",
    "leaseManagerButton": "",
    "verdictTake": "",
    "verdictWalk": "",
    "verdictLook": "",
    "verdictNote": "",
    "setMinimumPrompt": "",
    "noDeerTitle": "",
    "noDeerTip": "",
    "inviteMessage": "",
    "inviteUrl": "",
    "challengeText": "How old is he? Make your call, then I'll show you DeerAge's second opinion.\n\nGet DeerAge: https://apps.apple.com/us/app/deerage/id6755117006",
    "shareStoreLine": "Aged with DeerAge\nhttps://apps.apple.com/us/app/deerage/id6755117006",
    "proofLine": "Right on 8 in 10 bucks",
    "proofFootnote": "51 known-age live bucks \u00b7 exact age or a 1-year range that held his true age",
    "frameBodyHint": "",
    "frameBodyGoodHint": ""
  },
  "products": {
    "offeringId": "default",
    "seasonPassId": "deerage_season_2026",
    "monthlyId": "deerage_monthly",
    "annualPassId": "deerage_annual",
    "winBackOfferId": ""
  },
  "contribute": {
    "enabled": false
  }
} as Record<string, unknown>;
