import {
  APP_STORE_URL,
  DEFAULT_CHALLENGE_TEXT,
  DEFAULT_STORE_FOOTER,
  answerMessage,
  challengeText,
  proofCopy,
  storeFooter,
} from "./challenge-share";

describe("challenge text", () => {
  it("uses the second-opinion default and does not include an age or a call", () => {
    expect(DEFAULT_CHALLENGE_TEXT).toBe(
      "How old is he? Make your call, then I'll show you DeerAge's second opinion.\n\nGet DeerAge: https://apps.apple.com/us/app/deerage/id6755117006",
    );
    expect(challengeText("")).toBe(DEFAULT_CHALLENGE_TEXT);
    expect(challengeText("  ")).toBe(DEFAULT_CHALLENGE_TEXT);
    expect(challengeText(null)).toBe(DEFAULT_CHALLENGE_TEXT);
    expect(DEFAULT_CHALLENGE_TEXT).not.toMatch(/3\.5|SHOOTER|LET WALK|years/);
    expect(DEFAULT_CHALLENGE_TEXT).toContain(APP_STORE_URL);
  });

  it("uses remote copy when the owner set one", () => {
    expect(challengeText("Guess first.")).toBe("Guess first.");
  });
});

describe("answer share", () => {
  it("ends the usual read with the App Store line", () => {
    const body = "3.5–4.5 · SHOOTER · lease minimum 3.5\nHill Country\nToday";
    const message = answerMessage(body, storeFooter(""));
    expect(message.startsWith(body)).toBe(true);
    expect(message.endsWith(DEFAULT_STORE_FOOTER)).toBe(true);
    expect(message).toContain("Aged with DeerAge");
    expect(message).toContain(APP_STORE_URL);
  });

  it("does not repeat a footer the template already has", () => {
    const footer = storeFooter("Aged with DeerAge\nhttps://example.com/app");
    const once = answerMessage(`3.5 · SHOOTER\n\n${footer}`, footer);
    expect(once).toBe(`3.5 · SHOOTER\n\n${footer}`);
    expect(once.match(/Aged with DeerAge/g)?.length).toBe(1);
  });

  it("uses a remote store line when one is set", () => {
    expect(storeFooter("Get it: https://example.com")).toBe("Get it: https://example.com");
    expect(answerMessage("4.5 · LET WALK", "Get it: https://example.com")).toBe(
      "4.5 · LET WALK\n\nGet it: https://example.com",
    );
  });
});

describe("proof copy", () => {
  it("hides an empty line and keeps a sample line with its footnote", () => {
    expect(proofCopy("", "some note")).toBeNull();
    expect(proofCopy("  ", "")).toBeNull();
    expect(proofCopy("Checked on 40 jawbones.", "Method note.")).toEqual({
      line: "Checked on 40 jawbones.",
      footnote: "Method note.",
    });
    expect(proofCopy("Checked on 40 jawbones.", "  ")?.footnote).toBe("");
  });
});
