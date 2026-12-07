import { TRAITS } from "./offline-age-guide";
import { PICTURE_CAPTIONS, type IllustratedTraitId } from "./offline-age-guide-art";
import { cuesForLean, rangeLeanBlock, wordCount, type RangeCueRow, type RangeLeanBlock } from "./range-lean-cues";

function guideLabel(trait: string, level: number): string {
  const def = TRAITS.find((row) => row.id === trait);
  const choice = def?.scores.find((row) => row.value === level);
  if (!choice || typeof choice.label !== "string") throw new Error(`missing ${trait} ${level}`);
  return choice.label;
}

function phraseUsesGuide(phrase: string, source: string) {
  const words = source.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const word of phrase.toLowerCase().split(/[^a-z]+/).filter((item) => item.length > 2)) {
    expect(words.some((part) => part.startsWith(word) || word.startsWith(part))).toBe(true);
  }
}

function expectColumns(block: RangeLeanBlock | null) {
  expect(block).not.toBeNull();
  for (const column of block!.columns) {
    expect(column.rows.map((row) => row.trait)).toEqual(["neck", "chest", "belly"]);
    expect(column.rows).toHaveLength(3);
    const phrases = column.rows.map((row) => row.text.toLowerCase());
    for (const phrase of phrases) {
      const others = phrases.filter((item) => item !== phrase);
      expect(others.some((other) => other.includes(phrase.replace(/^[^:]+:\s*/, "")))).toBe(false);
    }
    for (const row of column.rows) {
      expect(row.text).toMatch(/^(Neck|Chest|Waist|Belly): /);
      expect(wordCount(row.text)).toBeGreaterThanOrEqual(2);
      expect(wordCount(row.text)).toBeLessThanOrEqual(5);
      const caption = PICTURE_CAPTIONS[row.trait as IllustratedTraitId][row.level];
      const score = guideLabel(row.trait, row.level);
      expect([caption, score]).toContain(row.guide);
      phraseUsesGuide(row.text.split(": ").slice(1).join(": "), row.guide);
      expect(row.seen).toBe(false);
      expect(row.notVisible).toBe(false);
    }
  }
}

function texts(rows: RangeCueRow[] | undefined): string[] {
  return (rows ?? []).map((row) => row.text);
}

describe("range lean cues", () => {
  it("maps 1.5 and 2.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "1.5–2.5" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 1.5", "Leans 2.5"]);
    expect(texts(block?.columns[0].rows)).toEqual([
      "Neck: thin, no swelling",
      "Chest: slim",
      "Waist: tucked up",
    ]);
    expect(texts(block?.columns[1].rows)).toEqual([
      "Neck: slight swelling",
      "Chest: shoulder muscle",
      "Waist: thin",
    ]);
    expectColumns(block);
  });

  it("maps 2.5 and 3.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "2.5-3.5 years" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 2.5", "Leans 3.5"]);
    expect(texts(block?.columns[0].rows)).toEqual([
      "Neck: slight swelling",
      "Chest: shoulder muscle",
      "Waist: thin",
    ]);
    expect(texts(block?.columns[1].rows)).toEqual([
      "Neck: swollen, distinct",
      "Chest: deep",
      "Waist: lean",
    ]);
    expectColumns(block);
  });

  it("maps 3.5 and 4.5 from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "3.5–4.5" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 3.5", "Leans 4.5"]);
    expect(texts(block?.columns[0].rows)).toEqual([
      "Neck: swollen, distinct",
      "Chest: deep",
      "Waist: lean",
    ]);
    expect(texts(block?.columns[1].rows)).toEqual([
      "Neck: blends into shoulders",
      "Waist: deep as chest",
      "Belly: full, no sag",
    ]);
    expectColumns(block);
  });

  it("maps 4.5 and 5.5+ from the offline guide", () => {
    const block = rangeLeanBlock({ ageLabel: "4.5–5.5+" });
    expect(block?.columns.map((column) => column.title)).toEqual(["Leans 4.5", "Leans 5.5+"]);
    expect(texts(block?.columns[0].rows)).toEqual([
      "Neck: blends into shoulders",
      "Waist: deep as chest",
      "Belly: full, no sag",
    ]);
    expect(texts(block?.columns[1].rows)).toEqual([
      "Neck: brisket as one",
      "Chest: one large mass",
      "Belly: often sags",
    ]);
    expect(rangeLeanBlock({ ageLabel: "4.5-5.5" })?.columns[1].title).toBe("Leans 5.5+");
    expectColumns(block);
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
      "younger:Waist: lean",
      "older:Neck: blends into shoulders",
      "older:Waist: deep as chest",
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
      cues: [{ name: "neck_thickness", ageWeight: 2, text: "Thin, no swelling" }],
    });
    expect(block!.columns.flatMap((column) => column.rows).every((row) => !row.seen)).toBe(true);
  });

  it("does not treat a shorter guide phrase inside a longer one as a second cue", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [{ text: "Deep chest, lean waist" }],
    });
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen);
    expect(seen.map((row) => row.text)).toEqual(["Chest: deep"]);
  });

  it("keeps overlay lean and does not invent a cue the payload omitted", () => {
    const cues = cuesForLean({
      bodyFeatureOverlays: [{ featureId: "belly", name: "Belly", lean: "older", shortCue: "Belly often sags" }],
      topCues: ["  "],
    });
    expect(cues).toEqual([
      expect.objectContaining({ featureId: "belly", lean: "older", text: "Belly often sags" }),
    ]);
    const block = rangeLeanBlock({ ageLabel: "4.5–5.5+", cues });
    const belly = block!.columns[1].rows.find((row) => row.trait === "belly");
    expect(belly?.seen).toBe(true);
    expect(block!.columns[0].rows.every((row) => !row.seen)).toBe(true);
  });

  it("checks every cue the read supports and tallies them", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [
        { text: "Blends into shoulders" },
        { text: "Waist as deep as chest" },
        { text: "Full belly, not sagging" },
      ],
    });
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen);
    expect(seen.map((row) => row.text)).toEqual([
      "Neck: blends into shoulders",
      "Waist: deep as chest",
      "Belly: full, no sag",
    ]);
    expect(block!.summary).toBe("Leans 4.5 · 3 of 3 cues");
    expect(block!.summary).not.toContain("%");
  });

  it("calls a tie too close and does not pick a year", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [{ text: "Blends into shoulders" }, { text: "Lean waist" }],
    });
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen);
    expect(seen.map((row) => `${row.side}:${row.trait}`)).toEqual(["younger:belly", "older:neck"]);
    expect(block!.summary).toBe("Too close to call");
    expect(block!.summary).not.toMatch(/Leans|%/);
  });

  it("hatches a neck the photo cannot show and leaves it out of the tally", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      viewAngle: "BROADSIDE",
      headPosition: "DOWN_FEEDING",
      cues: [
        { text: "Blends into shoulders" },
        { text: "Waist as deep as chest" },
        { text: "Full belly, not sagging" },
      ],
    });
    const necks = block!.columns.flatMap((column) => column.rows).filter((row) => row.trait === "neck");
    expect(necks.every((row) => row.notVisible && !row.seen)).toBe(true);
    const seen = block!.columns.flatMap((column) => column.rows).filter((row) => row.seen);
    expect(seen.map((row) => row.text)).toEqual(["Waist: deep as chest", "Belly: full, no sag"]);
    expect(block!.summary).toBe("Leans 4.5 · 2 of 2 cues");
    expect(block!.summary).not.toContain("%");
  });

  it("calls a 2-2 split too close when the legs lean the other way", () => {
    const block = rangeLeanBlock({
      ageLabel: "2.5–3.5",
      cues: [
        { name: "Neck", featureId: "neck", lean: "older", text: "The neck is moderately thick and muscular, blending smoothly into the shoulders and brisket without a sharp dip or thin pinch." },
        { name: "Chest", featureId: "chest", lean: "older", text: "The shoulders and front chest appear slightly heavier and deeper than the hindquarters." },
        { name: "Waist", featureId: "belly", lean: "younger", text: "Mostly straight through the middle, with a slight upward tuck at the flanks." },
        { name: "Legs", featureId: "legs", lean: "younger", text: "The legs look slightly longer than the vertical depth of the torso." },
      ],
    });
    expect(block!.summary).toBe("Too close to call");
    expect(block!.summary).not.toMatch(/Leans|%/);
  });

  it("treats a cue marked not visible the same as a hidden part", () => {
    const block = rangeLeanBlock({
      ageLabel: "3.5–4.5",
      cues: [
        { name: "neck", text: "not visible" },
        { text: "Waist as deep as chest" },
      ],
    });
    const neck = block!.columns[1].rows.find((row) => row.trait === "neck");
    expect(neck?.notVisible).toBe(true);
    expect(neck?.seen).toBe(false);
    expect(block!.summary).toBe("Leans 4.5 · 1 of 2 cues");
  });
});
