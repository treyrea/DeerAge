import { TRAITS } from "./offline-age-guide";
import { PICTURE_CAPTIONS } from "./offline-age-guide-art";
import { cuesForLean, rangeLeanBlock, wordCount, type RangeLeanBlock } from "./range-lean-cues";

function label(trait: string, level: number): string {
  const def = TRAITS.find((row) => row.id === trait);
  const choice = def?.scores.find((row) => row.value === level);
  if (!choice || typeof choice.label !== "string") throw new Error(`missing ${trait} ${level}`);
  return choice.label;
}

function expectGuideLines(block: RangeLeanBlock | null) {
  expect(block).not.toBeNull();
  const rows = block!.columns.flatMap((column) => column.rows);
  expect(rows.length).toBeGreaterThanOrEqual(4);
  expect(rows.length).toBeLessThanOrEqual(6);
  for (const row of rows) {
    expect(wordCount(row.text)).toBeGreaterThanOrEqual(2);
    expect(wordCount(row.text)).toBeLessThanOrEqual(5);
    expect(row.seen).toBe(false);
    const caption = PICTURE_CAPTIONS[row.trait][row.level];
    const score = label(row.trait, row.level);
    expect([caption, score]).toContain(row.text);
  }
}

describe("range lean cues", () => {
  it("maps 1.5 and 2.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "1.5–2.5" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 1.5", "Leans 2.5"]);
    expect(block?.columns[0].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.legs[1],
      PICTURE_CAPTIONS.belly[1],
      PICTURE_CAPTIONS.neck[1],
    ]);
    expect(block?.columns[1].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.legs[2],
      PICTURE_CAPTIONS.belly[2],
      PICTURE_CAPTIONS.neck[2],
    ]);
    expectGuideLines(block);
  });

  it("maps 2.5 and 3.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "2.5-3.5 years" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 2.5", "Leans 3.5"]);
    expect(block?.columns[0].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.legs[2],
      label("chest", 2),
      PICTURE_CAPTIONS.neck[2],
    ]);
    expect(block?.columns[1].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.legs[3],
      label("chest", 3),
      PICTURE_CAPTIONS.neck[3],
    ]);
    expectGuideLines(block);
  });

  it("maps 3.5 and 4.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "3.5–4.5" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 3.5", "Leans 4.5"]);
    expect(block?.columns[0].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.neck[3],
      label("chest", 3),
      label("belly", 3),
    ]);
    expect(block?.columns[1].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.neck[4],
      label("chest", 4),
      label("belly", 4),
    ]);
    expectGuideLines(block);
  });

  it("maps 4.5 and 5.5+ from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "4.5–5.5+" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 4.5", "Leans 5.5+"]);
    expect(block?.columns[0].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.neck[4],
      label("belly", 4),
      PICTURE_CAPTIONS.legs[4],
    ]);
    expect(block?.columns[1].rows.map((row) => row.text)).toEqual([
      PICTURE_CAPTIONS.neck[5],
      label("belly", 5),
      PICTURE_CAPTIONS.legs[5],
    ]);
    expect(rangeLeanBlock({ ageLabel: "4.5-5.5" })?.columns[1].title).toBe("Leans 5.5+");
    expectGuideLines(block);
  });

  it("hides exact ages and ranges wider than one year", () => {
    expect(rangeLeanBlock({ ageLabel: "3.5" })).toBeNull();
    expect(rangeLeanBlock({ ageLabel: "5.5+" })).toBeNull();
    expect(rangeLeanBlock({ ageLabel: "1.5–3.5" })).toBeNull();
    expect(rangeLeanBlock({ ageLabel: "5.5–6.5+" })).toBeNull();
    expect(rangeLeanBlock({ ageLabel: "3.5–4.5", isRange: false })).toBeNull();
    expect(rangeLeanBlock({ ageLabel: null })).toBeNull();
  });

  it("marks a cue only when the report supports that side", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [
        { text: "Blends into shoulders" },
        { name: "chest_depth", ageWeight: 1 },
        { name: "belly", lean: "younger" },
      ],
    });
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen).map((row) => `${row.side}:${row.text}`);
    expect(seen).toEqual([
      "younger:Lean waist",
      "older:Blends into shoulders",
      "older:Waist as deep as chest",
    ]);
  });

  it("leaves cues plain when the report does not name them", () => {
    const block = rangeLeanBlock({
      ageLabel: "2.5–3.5",
      cues: [{ area: "Body", text: "Nice buck in the field." }, { name: "chest_depth", displayName: "Body", pattern: "Deep chest." }],
    });
    expect(block!.columns.flatMap((column) => column.rows).every((row) => !row.seen)).toBe(true);
  });

  it("does not mark a row when the text and the lean disagree", () => {
    const block = rangeLeanBlock({
      ageLabel: "1.5–2.5",
      cues: [{ name: "neck_thickness", ageWeight: 2, text: "Thin, clear dip" }],
    });
    expect(block!.columns.flatMap((column) => column.rows).every((row) => !row.seen)).toBe(true);
  });

  it("does not treat a shorter guide phrase inside a longer one as a second cue", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [{ text: "Deep chest, lean waist" }],
    });
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen);
    expect(seen.map((row) => row.text)).toEqual(["Deep chest, lean waist"]);
  });

  it("keeps overlay lean and does not invent a cue the payload omitted", () => {
    const cues = cuesForLean({
      bodyFeatureOverlays: [{ featureId: "legs", name: "Legs", lean: "older", shortCue: "Legs look short for body" }],
      topCues: ["  "],
    });
    expect(cues).toEqual([
      expect.objectContaining({ featureId: "legs", lean: "older", text: "Legs look short for body" }),
    ]);
    const block = rangeLeanBlock({ ageLabel: "4.5–5.5+", cues });
    const legs = block!.columns[1].rows.find((row) => row.trait === "legs");
    expect(legs?.seen).toBe(true);
    expect(block!.columns[0].rows.every((row) => !row.seen)).toBe(true);
  });
});
