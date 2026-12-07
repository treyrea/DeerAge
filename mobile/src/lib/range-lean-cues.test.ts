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
});
