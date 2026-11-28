import { beginScanFollowUp, consumeScanFollowUp, peekScanFollowUp } from "./scan-follow-up";

describe("scan follow-up", () => {
  afterEach(() => {
    consumeScanFollowUp();
  });

  it("keeps a server job id for the next analysis", () => {
    beginScanFollowUp("job_abcdef0123456789");
    expect(peekScanFollowUp()).toBe("job_abcdef0123456789");
    expect(consumeScanFollowUp()).toBe("job_abcdef0123456789");
    expect(peekScanFollowUp()).toBeNull();
  });

  it("drops anything that is not a scan id", () => {
    beginScanFollowUp("not-a-job");
    expect(peekScanFollowUp()).toBeNull();
    beginScanFollowUp(null);
    expect(consumeScanFollowUp()).toBeNull();
  });
});
