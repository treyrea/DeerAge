import { adMeasurementRow } from "./ad-measurement-copy";

describe("adMeasurementRow", () => {
  it("lets the hunter choose while Apple has not been asked", () => {
    expect(adMeasurementRow("notDetermined")).toEqual({ status: "Not asked yet. Tap to choose.", action: "ask" });
  });
  it("sends answered states to iOS Settings", () => {
    expect(adMeasurementRow("authorized").action).toBe("open_settings");
    expect(adMeasurementRow("denied").action).toBe("open_settings");
  });
  it("does nothing when restricted or unavailable", () => {
    expect(adMeasurementRow("restricted").action).toBe("none");
    expect(adMeasurementRow("unavailable").action).toBe("none");
  });
});
