import { buckGlance, cleanBuckName, lastSeenLabel, type Buck } from "./hit-list";

const buck: Buck = {
  id: "creek",
  name: "Big 8 on the creek",
  createdAt: Date.parse("2026-11-02T12:00:00Z"),
  sightings: [
    {
      id: "early",
      uris: ["file://early.jpg"],
      seenAt: Date.parse("2026-11-02T12:00:00Z"),
      read: {
        ageLabel: "3.5–4.5",
        isRange: true,
        low: 3.5,
        high: 4.5,
        viewAngle: "QUARTERING",
        headPosition: "UP",
        parts: { neck: "visible", chest: "hidden", belly: "hidden", legs: "hidden" },
        cues: [{ name: "neck", text: "Swollen, still distinct" }],
      },
    },
    {
      id: "photo-only",
      uris: ["file://new.jpg"],
      seenAt: Date.parse("2026-12-07T15:00:00Z"),
      read: null,
    },
    {
      id: "later",
      uris: ["file://later.jpg"],
      seenAt: Date.parse("2026-12-01T12:00:00Z"),
      read: {
        ageLabel: "4.5",
        isRange: false,
        low: 4.5,
        high: 4.5,
        viewAngle: "BROADSIDE",
        headPosition: "UP",
        parts: { neck: "visible", chest: "visible", belly: "visible", legs: "visible" },
        cues: [
          { name: "neck", text: "Blends into shoulders" },
          { name: "chest", text: "Waist as deep as chest" },
          { name: "belly", text: "Full, no sag" },
        ],
      },
    },
  ],
};

describe("buck hit list", () => {
  it("shows the latest photo, the firmed age, and the lease call", () => {
    const glance = buckGlance(buck, 4.5, new Date("2026-12-07T18:00:00Z"));
    expect(glance.hero).toBe("file://later.jpg");
    expect(glance.ageLabel).toBe("4.5");
    expect(glance.call).toBe("SHOOTER");
    expect(glance.callLabel).toBe("SHOOTER");
    expect(glance.minimumLabel).toBe("Min 4.5");
    expect(glance.lastSeen).toBe("Seen Dec 7");
    expect(glance.unaged).toBe(1);
    expect(glance.photos.map((photo) => photo.dateLabel)).toEqual(["Dec 7", "Dec 1", "Nov 2"]);
    expect(glance.photos.find((photo) => photo.id === "photo-only")?.aged).toBe(false);
    expect(glance.trail.map((mark) => mark.label)).toEqual(["4.5", "3.5–4.5"]);
    expect(glance.trail.map((mark) => mark.date)).toEqual(["Dec 1", "Nov 2"]);
    expect(glance.trail[0]?.current).toBe(true);
    expect(JSON.stringify(glance)).not.toContain("%");
  });

  it("keeps each photo's own age when the reads differ", () => {
    const split: Buck = {
      ...buck,
      sightings: [
        {
          id: "mature",
          uris: ["file://mature.jpg"],
          seenAt: Date.parse("2026-11-02T12:00:00Z"),
          read: {
            ageLabel: "5.5",
            isRange: false,
            low: 5.5,
            high: 5.5,
            cues: [],
          },
        },
        {
          id: "young",
          uris: ["file://young.jpg"],
          seenAt: Date.parse("2026-12-07T12:00:00Z"),
          read: {
            ageLabel: "2.5",
            isRange: false,
            low: 2.5,
            high: 2.5,
            cues: [],
          },
        },
      ],
    };
    const glance = buckGlance(split, 4.5, new Date("2026-12-07T18:00:00Z"));
    expect(glance.ageLabel).toBe("2.5");
    expect(glance.call).toBe("LET WALK");
    expect(glance.photos.map((photo) => photo.ageLabel ?? "Not aged")).toEqual(["2.5", "5.5"]);
  });

  it("lets a photo sit on the buck without a read or a scan", () => {
    expect(buck.sightings.find((sighting) => sighting.id === "photo-only")?.read).toBeNull();
    expect(cleanBuckName("  Big   8 on the creek  ")).toBe("Big 8 on the creek");
    expect(lastSeenLabel(null)).toBe("Not seen yet");
  });
});