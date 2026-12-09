# Preview fixtures: real known-age photos

Reference photos and stored engine reads for the DeerAge preview screens (`mobile/src/preview/`). They live here, outside `mobile/assets`, so they never ship in the app bundle. Trey approved putting these photos in public code on Dec 7, 2026 ("Use those photos in public code. I'll take the risk"). The photos are third-party images, so the rights stay with their owners.

Photos are re-encoded as JPEG quality 85. None is wider than 1080 px. The age photos were already 440 to 560 px, so they were not upscaled. The rack photo was scaled down from 2048 px.

| Case | Photo id | Known age | Engine read (vs a 4.5 minimum) | Source |
|---|---|---|---|---|
| `exact-age` | AOH-15 | 4.5+ (biologist-stated "4.5+ end of rut") | 4.5, SHOOTER | Kerr WMA "Aging on the Hoof" slide 15 |
| `range-3545` | YG-NDA-3.5 | 3.5 | 3.5–4.5, BORDERLINE | NDA tri-fold buck aging cards (trail-camera photo), https://deerassociation.com/wp-content/uploads/2023/08/NDA-Tri-Fold-Buck-Aging-Cards-with-printing-and-crop-marks.pdf |
| `range-2535` | YG-NDA-2.5 | 2.5 | 2.5–3.5, LET WALK | NDA tri-fold buck aging cards (trail-camera photo), same PDF |
| `weak-angle` | MSU-4_0 | 4.5 (known history) | 3.5–4.5, BORDERLINE; deer faces the camera (quartering) | Mississippi State Extension, Hunter's Guide to Aging and Judging Live White-tailed Deer in the Southeast (P2206), photo (c) Mike Biggs Photography, https://extension.msstate.edu/publications/hunters-guide-aging-and-judging-live-white-tailed-deer-the-southeast |
| `rack` | inat-338063014 | not recorded | none stored | Photo by Brent Cox, iNaturalist, CC BY. https://www.inaturalist.org/photos/338063014 |

## Files

- `<case>.json`: one fixture per case. `photo` points into `photos/`.
- `photos/<case>.jpg`: the image.

## What the fixtures hold

- `read`: age or range, verdict vs a 4.5 minimum, `percentSure`, and the stored run it came from.
- `pose`: `viewAngle` and `headPosition` in the app's enum words. The base is the hand tag in `rubric/pose_tags_v2.csv`; head position is by eye.
- `cues`: neck, chest, waist/belly, legs. Each has the stored sentence, `lean` (`older` or `younger` for ranges), `visible`, and `x`,`y` (0 to 1 on the saved photo, measured by eye on a grid). A cue that is not visible has `counted: false`.
- `leanTally`: the count of visible cues per side.
- `rack`: `rack.json` only.

## Honest limits

- `percentSure` is `null` in every fixture. The Hydrogen age pipeline reports `overallConfidence: 0` ("not reported"), so no stored read has a percent. Nothing was invented.
- `derived: true` on the four age fixtures. The stored reads are free-text Step A notes and closer reasoning, not structured per-cue fields. The sentences are the stored ones; the lean per cue is read from the closer reasoning.
- Reads are from Gemini 4 Hydrogen runs on 2026-11-16 (see `read.storedFrom`). `range-2535` and `weak-angle` come from the live `range_45_v12` prompt. `range-3545` and `exact-age` use the official v3 walk. The engine is not deterministic, so a new run can read these photos differently.
- `weak-angle`: all three counted cues lean 3.5 while the true age is 4.5. That is the face-on pose at work; use it for the weak-angle screen only.
- `rack`: a live Texas buck, deer only. Photo by Brent Cox, iNaturalist photo 338063014, licensed CC BY. No score is stored for it. `min` and `max` are `null`.
