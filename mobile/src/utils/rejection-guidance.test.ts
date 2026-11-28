import { rejectionTips, SCAN_NOT_USED, scanWasRefunded } from "./rejection-guidance";

const MOUNT = "This looks like a mount, not a live deer. Point DeerAge at a live buck standing broadside.";

describe("rejection guidance", () => {
  it("tells a no-antlers photo to include the buck, and that the scan was not used", () => {
    expect(rejectionTips("no_antlers").join(" ")).toMatch(/live bucks/);
    expect(rejectionTips("no_antlers").join(" ")).not.toMatch(/three-quarter/);
    expect(scanWasRefunded("no_antlers")).toBe(true);
    expect(SCAN_NOT_USED).toMatch(/did not use a scan/);
  });

  it("points a mount at a live buck and leaves a quota error alone", () => {
    expect(rejectionTips("not_deer", MOUNT)[0]).toMatch(/live buck/);
    expect(scanWasRefunded("quota")).toBe(false);
    expect(scanWasRefunded("network")).toBe(false);
    expect(rejectionTips("quota")).toEqual([]);
  });

  it("asks for the whole body when only the head is in frame", () => {
    expect(rejectionTips("no_body").join(" ")).toMatch(/chest, belly, and legs/);
    expect(scanWasRefunded("no_body")).toBe(true);
    expect(scanWasRefunded("too_small")).toBe(true);
  });
});
