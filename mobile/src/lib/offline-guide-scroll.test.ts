import { stickyHeaderIndices } from "./offline-guide-scroll";
import { TRAITS, type TraitDef } from "./offline-age-guide";

describe("offline guide sticky headers", () => {
  it("sticks each picture and a release header after the last trait block", () => {
    // intro, neck art, neck options, chest art, chest options, back line options,
    // belly art, belly options, legs art, legs options, build art, build options, release
    expect(stickyHeaderIndices(TRAITS)).toEqual([1, 3, 6, 8, 10, 12]);
  });

  it("places the release after every picture, including when a trait has no picture", () => {
    const traits = [
      { picture: true },
      { picture: false },
      { picture: true },
    ] as TraitDef[];
    // 0 intro, 1 picture, 2 options, 3 options, 4 picture, 5 options, 6 release
    expect(stickyHeaderIndices(traits)).toEqual([1, 4, 6]);
    expect(stickyHeaderIndices(traits).at(-1)).toBeGreaterThan(4);
  });
});
