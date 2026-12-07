import { normalizePreviewRead, previewPhoto, previewRead } from "./preview-input";

describe("confidence preview input", () => {
  const previous = globalThis.window;

  afterEach(() => {
    globalThis.window = previous;
  });

  it("reads a photo url and a read json from the page query", () => {
    const read = encodeURIComponent(JSON.stringify({
      age: "2.5–3.5",
      sure: 64,
      rack: { min: 110, max: 125 },
    }));
    globalThis.window = {
      location: { search: `?photo=http://127.0.0.1:8092/photo&read=${read}` },
    } as unknown as Window & typeof globalThis;
    expect(previewPhoto("sample")).toBe("http://127.0.0.1:8092/photo");
    expect(previewRead()).toMatchObject({ age: "2.5–3.5", sure: 64, rack: { min: 110, max: 125 } });
  });

  it("maps a fixture file and does not invent a percent", () => {
    const read = normalizePreviewRead({
      read: { ageLabel: "3.5–4.5", isRange: true, verdict: "BORDERLINE", percentSure: null },
      pose: { viewAngle: "QUARTERING", headPosition: "UP" },
      cues: [{ id: "neck", label: "Neck", finding: "thick", lean: "older", visible: false, x: 0.66, y: 0.45 }],
    });
    expect(read?.sure).toBeUndefined();
    expect(read?.age).toBe("3.5–4.5");
    expect(read?.findings?.[0]).toMatchObject({ part: "neck", x: 66, y: 45, visible: false });
    expect(read?.cues?.[0]).toMatchObject({ lean: "older", visible: false });
  });

  it("keeps the sample photo when the page has no read", () => {
    globalThis.window = { location: { search: "" } } as unknown as Window & typeof globalThis;
    expect(previewPhoto("sample")).toBe("sample");
    expect(previewRead()).toBeNull();
  });
});
