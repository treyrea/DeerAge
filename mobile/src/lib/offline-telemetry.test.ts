import { AnalysisError } from "../api/errors";
import {
  QUEUE_LIMIT,
  accessBand,
  appendEvent,
  applyFlushResult,
  beginGuideVisit,
  connectivityReason,
  emptyQueue,
  enqueueGuideSession,
  flushDecision,
  flushQueue,
  guideAgeToken,
  newEventId,
  parseQueue,
  paywallMissReason,
  serializeQueue,
  transportFailureReason,
  type OfflineEvent,
} from "./offline-telemetry";

function event(partial: Partial<OfflineEvent> & Pick<OfflineEvent, "id" | "kind" | "reason">): OfflineEvent {
  return {
    id: partial.id,
    at: partial.at ?? "2026-12-12T15:00:00.000Z",
    kind: partial.kind,
    reason: partial.reason,
    access: partial.access ?? "free",
    traits: partial.traits ?? 0,
    ageClass: partial.ageClass ?? "",
    appVersion: partial.appVersion ?? "1.0.13",
    updateId: partial.updateId ?? "update-1",
    runtimeVersion: partial.runtimeVersion ?? "1.0.13",
    platform: partial.platform ?? "ios",
  };
}

describe("offline telemetry classification", () => {
  it("names a fetch throw as a network miss, and an abort as a timeout", () => {
    expect(transportFailureReason(new TypeError("Network request failed"))).toBe("network");
    expect(transportFailureReason(new Error("socket hang up"))).toBe("network");
    expect(transportFailureReason(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe("timeout");
    expect(connectivityReason({ name: "TimeoutError", message: "The operation timed out" })).toBe("timeout");
  });

  it("counts RevenueCat network and timeout codes, and ignores a cancelled purchase", () => {
    expect(connectivityReason({ readableErrorCode: "NetworkError", message: "Network error" })).toBe("network");
    expect(connectivityReason({ code: 10 })).toBe("network");
    expect(connectivityReason({ readableErrorCode: "OfflineConnectionError" })).toBe("network");
    expect(connectivityReason({ code: 35 })).toBe("network");
    expect(connectivityReason({ readableErrorCode: "ProductRequestTimedOutError" })).toBe("timeout");
    expect(connectivityReason({ code: 32, message: "Product request timed out" })).toBe("timeout");
    expect(connectivityReason({ userCancelled: true, message: "Network error" })).toBeNull();
    expect(connectivityReason({ readableErrorCode: "PurchaseCancelledError" })).toBeNull();
    expect(connectivityReason("User cancelled")).toBeNull();
  });

  it("does not treat quota, a deer rejection, or a missing SDK key as a signal miss", () => {
    expect(connectivityReason(new AnalysisError("network"))).toBe("network");
    expect(connectivityReason(new AnalysisError("quota"))).toBeNull();
    expect(connectivityReason(new AnalysisError("not_deer"))).toBeNull();
    expect(connectivityReason(new AnalysisError("upstream"))).toBeNull();
    expect(connectivityReason(new AnalysisError("fair_use"))).toBeNull();
    expect(paywallMissReason({ errorCode: "not_configured" })).toBeNull();
    expect(paywallMissReason({ error: { readableErrorCode: "ConfigurationError" } })).toBeNull();
  });

  it("records a hung offerings load as a timeout", () => {
    expect(paywallMissReason({ hung: true, errorCode: "not_configured" })).toBe("timeout");
    expect(paywallMissReason({ error: { readableErrorCode: "NetworkError" }, errorCode: "NetworkError" })).toBe("network");
  });

  it("reads entitled, free, or exhausted from the access already on the phone", () => {
    expect(accessBand({ entitled: true, canStart: false })).toBe("entitled");
    expect(accessBand({ entitled: false, canStart: true })).toBe("free");
    expect(accessBand({ entitled: false, canStart: false })).toBe("exhausted");
    expect(accessBand(null)).toBe("unknown");
    expect(accessBand({})).toBe("unknown");
  });

  it("keeps a guide age class and drops prose", () => {
    expect(guideAgeToken("3.5")).toBe("3.5");
    expect(guideAgeToken("3.5–4.5")).toBe("3.5-4.5");
    expect(guideAgeToken("5.5+")).toBe("5.5+");
    expect(guideAgeToken("LET WALK")).toBe("");
    expect(guideAgeToken("hunter@example.com")).toBe("");
  });
});

describe("offline telemetry queue", () => {
  it("drops the oldest event once the queue is full and ignores corrupt storage", () => {
    let state = emptyQueue();
    for (let index = 0; index < QUEUE_LIMIT + 5; index += 1) {
      state = appendEvent(state, event({
        id: `e${String(index).padStart(7, "0")}`,
        kind: "scan",
        reason: "network",
      }));
    }
    expect(state.events).toHaveLength(QUEUE_LIMIT);
    expect(state.events[0]?.id).toBe("e0000005");
    expect(state.events[state.events.length - 1]?.id).toBe(`e${String(QUEUE_LIMIT + 4).padStart(7, "0")}`);
    expect(parseQueue(null).events).toEqual([]);
    expect(parseQueue("{").events).toEqual([]);
    expect(parseQueue("{\"events\":[{\"id\":\"nope\",\"kind\":\"scan\"}]}").events).toEqual([]);
    const round = parseQueue(serializeQueue(state));
    expect(round.events).toHaveLength(QUEUE_LIMIT);
    expect(round.events[0]?.kind).toBe("scan");
  });

  it("keeps one guide session marker and does not let the next visit overwrite it", () => {
    const open = event({ id: "open0001", kind: "guide_open", reason: "open", access: "unknown" });
    const first = event({ id: "sess0001", kind: "guide_session", reason: "session", traits: 2, ageClass: "" });
    let state = beginGuideVisit(emptyQueue(), open);
    state = enqueueGuideSession(state, first);
    state = enqueueGuideSession(state, event({
      id: "sess9999",
      kind: "guide_session",
      reason: "session",
      traits: 4,
      ageClass: "3.5-4.5",
    }));
    expect(state.events.map((item) => item.id)).toEqual(["open0001", "sess0001"]);
    expect(state.events[1]).toMatchObject({ traits: 4, ageClass: "3.5-4.5" });
    expect(state.guideSessionId).toBe("sess0001");

    state = beginGuideVisit(state, event({ id: "open0002", kind: "guide_open", reason: "open" }));
    state = enqueueGuideSession(state, event({
      id: "sess0002",
      kind: "guide_session",
      reason: "session",
      traits: 1,
      ageClass: "",
    }));
    expect(state.events.map((item) => item.traits)).toEqual([0, 4, 0, 1]);
    expect(state.events[1]?.ageClass).toBe("3.5-4.5");
    expect(enqueueGuideSession(state, event({
      id: "sess0003",
      kind: "guide_session",
      reason: "session",
      traits: 0,
      ageClass: "",
    })).events).toHaveLength(4);
  });

  it("clears only the ids the server accepted or refused", () => {
    const state = appendEvent(
      appendEvent(emptyQueue(), event({ id: "scan0001", kind: "scan", reason: "network" })),
      event({ id: "score001", kind: "score", reason: "timeout", access: "exhausted" }),
    );
    expect(flushDecision(200, { accepted: ["scan0001"], dropped: [] }).ids).toEqual(["scan0001"]);
    expect(flushDecision(200, { accepted: [], dropped: [] }).clear).toBe(false);
    expect(flushDecision(404, { accepted: ["scan0001"] }).clear).toBe(false);
    expect(flushDecision(429, { accepted: ["scan0001"] }).clear).toBe(false);
    expect(flushDecision(400, { dropped: ["score001"] }).ids).toEqual(["score001"]);
    expect(flushDecision(0, null).clear).toBe(false);
    const left = applyFlushResult(state, ["scan0001"]);
    expect(left.events.map((item) => item.id)).toEqual(["score001"]);
  });

  it("posts a batch and saves only when the server accepts it", async () => {
    const saved: string[] = [];
    const posted: unknown[] = [];
    const stored = serializeQueue(appendEvent(
      appendEvent(emptyQueue(), event({ id: "scan0001", kind: "scan", reason: "network", access: "entitled" })),
      event({ id: "score001", kind: "score", reason: "timeout" }),
    ));
    await flushQueue({
      load: async () => stored,
      save: async (raw) => {
        saved.push(raw);
      },
      post: async (body) => {
        posted.push(body);
        return { status: 200, body: { accepted: ["scan0001"], dropped: [] } };
      },
      appUserId: async () => "$RCAnonymousID:11111111-2222-3333-4444-555555555555",
    });
    expect(posted).toHaveLength(1);
    const next = parseQueue(saved[0]);
    expect(next.events.map((item) => item.id)).toEqual(["score001"]);

    saved.length = 0;
    await flushQueue({
      load: async () => stored,
      save: async (raw) => {
        saved.push(raw);
      },
      post: async () => null,
      appUserId: async () => "local-1733000000000-abcd1234",
    });
    expect(saved).toEqual([]);

    await flushQueue({
      load: async () => stored,
      save: async () => {
        throw new Error("disk");
      },
      post: async () => {
        throw new Error("offline");
      },
      appUserId: async () => {
        throw new Error("id");
      },
    });
  });

  it("does not post without an app user id, and replaces unreadable storage", async () => {
    let raw = "{not json";
    const posts: unknown[] = [];
    await flushQueue({
      load: async () => raw,
      save: async (next) => {
        raw = next;
      },
      post: async (body) => {
        posts.push(body);
        return { status: 200, body: { accepted: [], dropped: [] } };
      },
      appUserId: async () => "local-1733000000000-abcd1234",
    });
    expect(posts).toEqual([]);
    expect(parseQueue(raw).events).toEqual([]);

    raw = serializeQueue(appendEvent(emptyQueue(), event({ id: "scan0001", kind: "scan", reason: "network" })));
    await flushQueue({
      load: async () => raw,
      save: async (next) => {
        raw = next;
      },
      post: async (body) => {
        posts.push(body);
        return { status: 200, body: { accepted: ["scan0001"] } };
      },
      appUserId: async () => "   ",
    });
    expect(posts).toEqual([]);
    expect(parseQueue(raw).events).toHaveLength(1);
  });

  it("builds a short id", () => {
    expect(newEventId(1_700_000_000_000, 0.5)).toMatch(/^[a-z0-9]{8,40}$/);
  });
});
