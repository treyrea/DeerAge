import { saveContributionForJob } from "./contributions.js";
import { findBodyBoxes, gatewayBoxCaller, withOverlays } from "./body-boxes.js";
import { agingEngineFor, HYDROGEN_MODEL, type AgingEngine } from "./aging-switch.js";
import { costUsd, emptyUsage, geminiInputUsdPerMillion, geminiOutputUsdPerMillion, hydrogenReserveUsd, inputUsdPerMillion, outputUsdPerMillion, plainReserveUsd, type TokenUsage } from "./cost.js";
import { FREE_LIFETIME_ANALYSES, modelName } from "./config.js";
import { readAccess, revenueCatConfigured, writeFreeUses, type AccessSnapshot } from "./entitlement.js";
import {
  LimitStoreError,
  allowRate,
  fairUseLimitMessage,
  fairUsePerDay,
  fairUsePerMonth,
  rateLimitPerMinute,
  reconcileSpend,
  redisConfigured,
  releaseFairUse,
  reserveFairUse,
  reserveSpend,
} from "./limits.js";
import { UpstreamError } from "./openai.js";
import { issueRecord } from "./record.js";
import { runAgeCall } from "./age-pipeline.js";
import { geminiCaller } from "./hydrogen/gemini.js";
import { circuitNote, circuitOpen } from "./hydrogen/circuit.js";
import { resolveHydrogenAge } from "./hydrogen/failover.js";
import { ageWithRouter } from "./hydrogen/age-with-router.js";
import { resolveMultiPhotoAge } from "./hydrogen/multi-age.js";
import { MULTI_PHOTO_COMBINE_ENABLED, walksHeld } from "./hydrogen/multi-photo.js";
import { hydrogenFinishPlan, noDeerCopy, noDeerJobError, noDeerJobForMode } from "./hydrogen/no-deer.js";
import { subjectJobError, type SubjectStop } from "./hydrogen/subject.js";
import { createScanBudget } from "./hydrogen/budget.js";
import { loadRemoteConfig } from "./remote-config.js";
import { leaseRulesOf, quickReserveUsd, runQuickHydrogen, toQuickShape, type QuickConfig, type QuickEngine } from "./quick-engine.js";
import { runScoreCall } from "./score-pipeline.js";
import { consumeCredit, readCredits, returnCredit } from "./scan-credits.js";
import { fingerprintsOf } from "./image-fingerprint.js";
import { recordScanMetric } from "./metrics.js";
import { claimFollowUpWaiver, isScoreJobId, releaseFollowUpWaiver, saveFollowUpTicket } from "./rescore-waiver.js";
import { claimRetakePass, nextFreeCharge, qualifiesForFreeRetake, releaseRetakePass, saveRetakePass } from "./retake-pass.js";
import { keepAlive, loadJob, newJobId, saveJob, saveProgress, type ScanJob } from "./jobs.js";
import { ageProgress, initialProgress } from "./progress.js";
import { optionalHuntRegion } from "./hunt-context.js";
import { prepareScanImages } from "./vignette-crop.js";
import type { ModelCall } from "./gateway.js";
interface HuntContext {
  state?: string;
  ecoregion?: string;
  homeState?: string;
  homeEcoregion?: string;
  landType?: string;
  goal?: string;
  minimumShooterAge?: number;
  /** The app's Lease rules switch (sent by builds after 18). */
  leaseRules?: boolean;
  species?: string;
  month?: number;
  distanceYards?: number;
  fenceType?: string;
}

export interface AnalyzeBody {
  /** "Help improve DeerAge" switch from the app. */
  contribute?: boolean;
  mode?: string;
  appUserId?: string;
  images?: unknown;
  context?: HuntContext;
  baseline?: boolean;
  minimumShooterAge?: number;
  appVersion?: string;
  /** The app's Lease rules switch. Build 18 and older do not send it. */
  leaseRules?: boolean;
  /** Angle names, one per image, when the hunter added sides of the same rack. */
  angles?: unknown;
  /** Finished scan this follow-up continues. One free pass, same hunter, same photo. */
  rescoreOf?: unknown;
}

interface Auth {
  evalToken: string;
}

type FailureCode =
  | "invalid_request"
  | "not_configured"
  | "rate_limited"
  | "quota"
  | "not_deer"
  | "no_body"
  | "no_antlers"
  | "poor_quality"
  | "timeout"
  | "upstream"
  | "fair_use"
  | "busy";

function fail(status: number, code: FailureCode, message: string, extra?: Record<string, string>) {
  return { status, body: { ok: false, code, message, ...extra } };
}

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function imagesOf(body: AnalyzeBody): string[] | null {
  if (!Array.isArray(body.images) || body.images.length === 0 || body.images.length > 4) return null;
  const images: string[] = [];
  for (const image of body.images) {
    if (typeof image !== "string" || image.length < 100 || image.length > 2_000_000) return null;
    images.push(image);
  }
  return images;
}

function contextOf(body: AnalyzeBody): HuntContext {
  const context = body.context ?? {};
  // Region is optional. Empty strings are the default when the hunter skipped it.
  const region = optionalHuntRegion(context);
  return {
    ...context,
    state: region.state,
    ecoregion: region.ecoregion,
    homeState: region.homeState,
    homeEcoregion: region.homeEcoregion,
    minimumShooterAge: body.minimumShooterAge ?? context.minimumShooterAge ?? 4.5,
    month: context.month ?? new Date().getMonth() + 1,
  };
}

export async function getAccess(appUserId: string) {
  if (!appUserId || appUserId.length > 200) {
    return fail(400, "invalid_request", "appUserId is required.");
  }
  if (!revenueCatConfigured()) {
    return fail(503, "not_configured", "Entitlement checks are not configured.");
  }
  try {
    const access = await readAccess(appUserId);
    return {
      status: 200,
      body: {
        ok: true,
        entitled: access.entitled,
        entitlementIds: access.entitlementIds,
        freeUsesRemaining: access.entitled ? null : access.freeUsesRemaining,
        scanCredits: await readCredits(appUserId),
        fairUsePerDay: fairUsePerDay(),
        fairUsePerMonth: fairUsePerMonth(),
        freeLifetimeAnalyses: FREE_LIFETIME_ANALYSES,
      },
    };
  } catch {
    return fail(502, "upstream", "Could not read the subscription. Try again.");
  }
}

export async function runAnalysis(body: AnalyzeBody, auth: Auth) {
  const started = Date.now();
  const mode = body.mode;
  if (mode !== "quick" && mode !== "age" && mode !== "score") {
    return fail(400, "invalid_request", "mode must be quick, age, or score.");
  }
  const incoming = imagesOf(body);
  if (!incoming) {
    return fail(400, "invalid_request", "Send 1 to 4 JPEG images as base64.");
  }
  const images = await prepareScanImages(incoming);
  const appUserId = typeof body.appUserId === "string" ? body.appUserId.trim() : "";
  if (!appUserId || appUserId.length > 200) {
    return fail(400, "invalid_request", "appUserId is required.");
  }

  const evalToken = process.env.DEERAGE_EVAL_TOKEN?.trim() ?? "";
  const isEval = tokensMatch(auth.evalToken, evalToken);
  if (body.baseline && !isEval) {
    return fail(400, "invalid_request", "The baseline prompt is only for the eval harness.");
  }

  if (!redisConfigured()) {
    return fail(503, "not_configured", "Usage limits are not configured.");
  }
  try {
    const allowed = await allowRate(appUserId, rateLimitPerMinute(isEval));
    if (!allowed) {
      return fail(429, "rate_limited", "Too many requests. Wait a moment and try again.");
    }
  } catch (error) {
    if (error instanceof LimitStoreError) {
      return fail(503, "busy", "DeerAge is busy right now. Try again in a little while.");
    }
    throw error;
  }

  const appVersion = typeof body.appVersion === "string" ? body.appVersion.trim().slice(0, 32) : "";
  const engine: AgingEngine = mode === "age" && !body.baseline ? agingEngineFor(appVersion) : "current";
  const quickConfig: QuickConfig | null = mode === "quick" && !body.baseline
    ? (await loadRemoteConfig().catch(() => null))?.quick ?? null
    : null;
  const quickEngine: QuickEngine = quickConfig?.engine ?? "gateway";
  const leaseRules = leaseRulesOf(body);
  const quickHydrogen = mode === "quick" && quickEngine !== "gateway";
  if (engine === "hydrogen" || quickHydrogen) {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      return fail(503, "not_configured", "The analysis service is not configured.");
    }
  } else if (!process.env.OPENAI_API_KEY?.trim()) {
    return fail(503, "not_configured", "The analysis service is not configured.");
  }

  let access: AccessSnapshot | null = null;
  let creditHeld = false;
  let freeHeld = false;
  let retakePassHeld = false;
  let waivedJob: string | null = null;
  const imageHashes = isEval ? [] : await fingerprintsOf(images);
  if (!isEval) {
    if (!revenueCatConfigured()) {
      return fail(503, "not_configured", "Entitlement checks are not configured.");
    }
    try {
      access = await readAccess(appUserId);
    } catch {
      return fail(502, "upstream", "Could not verify the subscription. Try again.");
    }
    // A subscriber still uses a fair-use slot. The free pass is only for someone who would spend a free scan or a credit.
    const followUpId = (mode === "score" || mode === "age") && isScoreJobId(body.rescoreOf) ? body.rescoreOf : null;
    if (followUpId && !access.entitled) {
      const claimed = await claimFollowUpWaiver({ jobId: followUpId, appUserId, imageHashes });
      if (claimed) waivedJob = followUpId;
    }
    if (!waivedJob && !access.entitled) {
      let spentCredit = false;
      try {
        spentCredit = await consumeCredit(appUserId);
      } catch {
        return fail(503, "busy", "DeerAge is busy right now. Try again in a little while.");
      }
      let claimedRetake = false;
      try {
        claimedRetake = await claimRetakePass(appUserId);
      } catch {
        claimedRetake = false;
      }
      const charge = nextFreeCharge({
        spentCredit,
        claimedRetake,
        freeUsesRemaining: access.freeUsesRemaining == null ? 1 : access.freeUsesRemaining,
      });
      if (claimedRetake) retakePassHeld = true;
      if (charge === "credit") {
        creditHeld = true;
      } else if (charge === "quota") {
        await recordScanMetric("quota");
        return fail(402, "quota", "You've used your 3 free analyses.");
      } else {
        try {
          await writeFreeUses(appUserId, access.freeUsesUsed + 1);
          freeHeld = true;
        } catch {
          return fail(502, "upstream", "Could not reserve a free analysis. Try again.");
        }
      }
    }
  }

  const refund = async () => {
    if (retakePassHeld) {
      retakePassHeld = false;
      await releaseRetakePass(appUserId).catch(() => undefined);
    }
    if (waivedJob) {
      const id = waivedJob;
      waivedJob = null;
      await releaseFollowUpWaiver(id).catch(() => undefined);
    }
    if (creditHeld) {
      creditHeld = false;
      try {
        await returnCredit(appUserId);
      } catch {
        // A failed refund spends the credit. That is the closed direction.
      }
      return;
    }
    if (!freeHeld || !access || access.entitled || isEval) return;
    freeHeld = false;
    try {
      await writeFreeUses(appUserId, access.freeUsesUsed);
    } catch {
      // A failed refund spends a free use. That is the closed direction.
    }
  };

  let fairUseHeld = false;
  let spendReserved = 0;
  const usage = emptyUsage();

  try {
    if (access?.entitled) {
      const fair = await reserveFairUse(appUserId);
      if (fair === "ok") {
        fairUseHeld = true;
      } else {
        // The cap counters are already rolled back. A pack credit pays for this scan and is not counted.
        let spentCredit = false;
        try {
          spentCredit = await consumeCredit(appUserId);
        } catch {
          return fail(503, "busy", "DeerAge is busy right now. Try again in a little while.");
        }
        if (!spentCredit) {
          return fail(429, "fair_use", fairUseLimitMessage(fair), { limit: fair, creditsBypass: "pack" });
        }
        creditHeld = true;
      }
    }

    spendReserved = engine === "hydrogen"
      ? hydrogenReserveUsd() * (MULTI_PHOTO_COMBINE_ENABLED ? walksHeld(images.length) : 1)
      : mode === "quick"
        ? quickReserveUsd({
          engine: quickEngine,
          mayEscalate: leaseRules ?? quickConfig?.leaseUnknown === "escalate",
          hydrogenReserve: hydrogenReserveUsd(),
          plainReserve: plainReserveUsd(),
        })
        : mode === "score" ? 0.05 : 0.12;
    const underCap = await reserveSpend(spendReserved);
    if (!underCap) {
      if (fairUseHeld) await releaseFairUse(appUserId);
      fairUseHeld = false;
      spendReserved = 0;
      await refund();
      return fail(503, "busy", "DeerAge is busy right now. Try again in a little while.");
    }

    const context = contextOf(body);
    const minimum = context.minimumShooterAge ?? 4.5;
    const jobId = newJobId();
    const progressKind = mode === "score" ? "score" : mode === "quick" && quickEngine !== "age" ? "plain" : "age";
    const job: ScanJob = { id: jobId, status: "running", mode, provisional: null, final: null, error: null, progress: initialProgress(progressKind) };
    await saveJob(job);
    const reserved = spendReserved;
    spendReserved = 0;
    // "Help improve DeerAge": only when the hunter opted in; the owner switch is checked inside.
    const contribute = body.contribute === true && !isEval;
    const finished = finishJob({
      job,
      images,
      mode,
      minimum,
      appUserId,
      reserved,
      usage,
      engine,
      quick: quickHydrogen && quickConfig ? { config: quickConfig, engine: quickEngine as Exclude<QuickEngine, "gateway">, leaseRules } : null,
      angles: body.angles,
      issueFollowUp: !isEval && !waivedJob,
      countRescore: Boolean(waivedJob),
      imageHashes,
      recordMetrics: !isEval,
      grantRetakePass: !isEval && !access?.entitled && !retakePassHeld,
      refund,
      releaseFairUse: async () => {
        if (fairUseHeld) await releaseFairUse(appUserId);
      },
    });
    keepAlive(contribute
      ? finished.then(() => saveContributionForJob({ jobId, appUserId, mode, minimum, images }).catch((error: unknown) => {
        console.log(JSON.stringify({ event: "contribution_failed", message: error instanceof Error ? error.message.slice(0, 120) : "failed" }));
      }))
      : finished);
    if (!isEval) await recordScanMetric("started");
    const scanCredits = await readCredits(appUserId);
    const freeUsesRemaining = !access || access.entitled || isEval
      ? null
      : freeHeld
        ? Math.max(0, (access.freeUsesRemaining ?? 0) - 1)
        : access.freeUsesRemaining;
    return { status: 202, body: { ok: true, jobId, mode, entitled: Boolean(access?.entitled), freeUsesRemaining, scanCredits, progress: job.progress, serverNow: Date.now() } };
  } catch (error) {
    if (spendReserved > 0) {
      await settleCost(usage, spendReserved, mode, appUserId).catch(() => undefined);
      spendReserved = 0;
    }
    if (fairUseHeld && usage.promptTokens + usage.completionTokens === 0) {
      await releaseFairUse(appUserId).catch(() => undefined);
    }
    await refund();
    if (error instanceof LimitStoreError) {
      return fail(503, "busy", "DeerAge is busy right now. Try again in a little while.");
    }
    if (error instanceof UpstreamError) {
      if (error.status === 504) return fail(504, "timeout", "Analysis took too long. Try a clearer photo.");
      if (error.status === 429) return fail(429, "rate_limited", "The analysis service is busy. Wait a moment and try again.");
      return fail(502, "upstream", "Analysis failed. Try again in a moment.");
    }
    return fail(502, "upstream", "Analysis failed. Try again in a moment.");
  }
}

async function settleCost(usage: TokenUsage, reserved: number, mode: string, appUserId: string): Promise<number> {
  const estimatedCostUsd = costUsd(usage);
  await reconcileSpend(reserved, estimatedCostUsd);
  console.log(JSON.stringify({
    event: "analysis_cost",
    mode,
    model: modelName(),
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
    inputUsdPerMillion: inputUsdPerMillion(),
    outputUsdPerMillion: outputUsdPerMillion(),
    appUserIdPrefix: appUserId.slice(0, 16),
  }));
  return Number(estimatedCostUsd.toFixed(6));
}

/** Quick Check titles a retake "GET CLOSER". A mount is not a zoom problem, so that path uses not_deer and keeps this sentence. */
function subjectWireError(mode: "quick" | "age", kind: SubjectStop, message: string): { code: "retake" | "no_antlers" | "no_body" | "not_deer"; message: string } {
  const error = subjectJobError(kind, message);
  if (mode === "quick" && kind === "not_live") return { code: "not_deer", message: error.message };
  return error;
}

interface CountedJob {
  job: { id: string };
  appUserId: string;
  issueFollowUp?: boolean;
  countRescore?: boolean;
  imageHashes?: string[];
  recordMetrics?: boolean;
  grantRetakePass?: boolean;
}

async function noteFinished(input: CountedJob, ageResult?: unknown): Promise<void> {
  if (input.grantRetakePass && qualifiesForFreeRetake(ageResult)) {
    await saveRetakePass(input.appUserId);
  }
  if (input.issueFollowUp) {
    await saveFollowUpTicket({
      jobId: input.job.id,
      appUserId: input.appUserId,
      imageHashes: input.imageHashes ?? [],
    });
  }
  if (!input.recordMetrics) return;
  await recordScanMetric("completed");
  if (input.countRescore) await recordScanMetric("rescore");
}

async function noteRejected(input: { recordMetrics?: boolean }, reason: string): Promise<void> {
  if (input.recordMetrics) await recordScanMetric("rejected", reason);
}

const STOP_MESSAGE = {
  not_deer: "This photo doesn't show a deer.",
  no_antlers: "No antlers are visible in this photo.",
  unreadable: "The photo is too dark or blurry to read.",
} as const;

async function finishJob(input: {
  job: ScanJob;
  images: string[];
  mode: "quick" | "age" | "score";
  minimum: number;
  appUserId: string;
  reserved: number;
  usage: TokenUsage;
  engine: AgingEngine;
  quick?: { config: QuickConfig; engine: Exclude<QuickEngine, "gateway">; leaseRules: boolean | undefined } | null;
  angles?: unknown;
  issueFollowUp?: boolean;
  countRescore?: boolean;
  imageHashes?: string[];
  recordMetrics?: boolean;
  grantRetakePass?: boolean;
  refund: () => Promise<void>;
  releaseFairUse: () => Promise<void>;
}): Promise<void> {
  try {
    if (input.mode === "quick" && input.quick) {
      const handled = await finishQuickHydrogen(input, input.quick);
      if (handled) return;
      // The plain read never came back (provider down). Fall through to the gateway pipeline below.
    }
    if (input.mode === "score") {
      const score = await runScoreCall(input.images, input.angles);
      const usd = await settleCalls(score.costs, input.reserved, input.mode, input.appUserId, input.usage);
      if (score.noDeer || !score.result) {
        await input.refund();
        await input.releaseFairUse();
        const remote = await loadRemoteConfig().catch(() => null);
        await noteRejected(input, "no_deer");
        await saveJob({
          ...input.job,
          status: "error",
          provisional: null,
          error: noDeerJobForMode("score", noDeerCopy(remote?.copy)),
        });
        return;
      }
      const record = await issueRecord({
        appUserId: input.appUserId,
        images: input.images,
        mode: input.mode,
        result: score.result,
        minimum: input.minimum,
      });
      await noteFinished(input);
      await saveJob({
        ...input.job,
        status: "done",
        final: { ok: true, mode: input.mode, estimatedCostUsd: usd, record, result: score.result, backupEstimate: score.backup },
      });
      return;
    }
    if (input.mode === "age" && input.engine === "hydrogen") {
      await saveJob({
        ...input.job,
        provisional: { fieldCall: "HOLD", note: "Hold, checking his body.", ageClass: "" },
      });
      const started = Date.now();
      const remote = await loadRemoteConfig();
      const aging = remote.aging;
      const budget = createScanBudget(aging.callTimeoutMs);
      const caller = geminiCaller(input.images[0], input.usage, { timeoutMs: aging.callTimeoutMs, budget });
      const progress = ageProgress((next) => saveProgress(input.job, next), {
        startedAt: input.job.progress?.startedAt,
        crossCheck: aging.crossCheck,
      });
      // Runs beside the age read; it only draws outlines and never changes the age.
      const outlines = aging.bodyBoxes ? findBodyBoxes(input.images[0], gatewayBoxCaller) : null;
      const resolved = MULTI_PHOTO_COMBINE_ENABLED && input.images.length > 1
        ? await resolveMultiPhotoAge({
          images: input.images,
          usage: input.usage,
          minimum: input.minimum,
          aging,
          budget,
          progress,
        })
        : await resolveHydrogenAge({
          minimum: input.minimum,
          rangeNote: aging.rangeNote,
          backupOnStop: aging.router === "c4nr",
          circuitOpen: () => circuitOpen("gemini"),
          note: (ok) => circuitNote("gemini", ok),
          primary: () => ageWithRouter({ call: caller, settings: aging, progress }),
          backup: async () => {
            const age = await runAgeCall(input.images[0], input.minimum);
            if (age.stop === "not_deer") return { kind: "no_deer" };
            return age.result;
          },
        });
      console.log(JSON.stringify({
        event: "provider_latency",
        provider: resolved.kind === "age" && resolved.backup ? "gateway" : "gemini",
        ms: Date.now() - started,
        backup: resolved.kind === "age" && resolved.backup,
      }));
      if (resolved.kind !== "age") {
        const plan = hydrogenFinishPlan(resolved.kind);
        if (!plan.charge) {
          await input.refund();
          await input.releaseFairUse();
        }
        const gated = resolved.kind === "harvested" || resolved.kind === "no_antlers" || resolved.kind === "not_live" || resolved.kind === "no_body"
          ? resolved
          : null;
        const error = resolved.kind === "no_deer"
          ? noDeerJobError(noDeerCopy(remote.copy))
          : gated
            ? subjectWireError("age", gated.kind, gated.message)
            : resolved.kind === "retake"
              ? { code: "retake", message: resolved.message }
              : { code: "upstream", message: "DeerAge couldn't finish this photo. Try it once more." };
        const reason = resolved.kind === "no_deer"
          ? "no_deer"
          : gated
            ? gated.kind
            : resolved.kind === "retake"
              ? "retake"
              : "upstream";
        await noteRejected(input, reason);
        await saveJob({
          ...input.job,
          status: "error",
          provisional: resolved.kind === "no_deer" || gated ? null : input.job.provisional,
          error,
        });
        return;
      }
      progress.finishing();
      const found = outlines ? await outlines : null;
      const result = found ? withOverlays(resolved.result, found.boxes) : resolved.result;
      if (found) {
        console.log(JSON.stringify({
          event: "body_boxes",
          parts: Object.keys(found.boxes).length,
          overlays: Array.isArray(result.overlays) ? result.overlays.length : 0,
          usd: Number(found.usd.toFixed(6)),
        }));
      }
      const usd = await settleHydrogen(input.usage, input.reserved, input.mode, input.appUserId, found?.usd ?? 0);
      const record = await issueRecord({
        appUserId: input.appUserId,
        images: input.images,
        mode: input.mode,
        result,
        minimum: input.minimum,
      });
      await noteFinished(input, result);
      await saveJob({
        ...input.job,
        status: "done",
        provisional: { fieldCall: "HOLD", note: "Hold, checking his body.", ageClass: "" },
        final: {
          ok: true,
          mode: input.mode,
          model: resolved.backup ? "gateway-backup" : HYDROGEN_MODEL,
          estimatedCostUsd: usd,
          record,
          result,
          backup: resolved.backup,
        },
      });
      return;
    }
    const age = await runAgeCall(input.images[0], input.minimum, (provisional) => {
      void saveJob({ ...input.job, provisional });
    });
    if (age.error === "upstream" || (!age.stop && !age.result)) {
      if (age.costs.length > 0) {
        await settleCalls(age.costs, input.reserved, input.mode, input.appUserId, input.usage);
      }
      await input.refund();
      await input.releaseFairUse();
      console.log(JSON.stringify({ event: "analysis_failed", mode: input.mode, reason: "no_reading", calls: age.costs.length }));
      await noteRejected(input, "upstream");
      await saveJob({
        ...input.job,
        status: "error",
        error: { code: "upstream", message: "Analysis failed. Try again in a moment." },
      });
      return;
    }
    if (age.stop || !age.result) {
      if (age.costs.length > 0) {
        await settleCalls(age.costs, input.reserved, input.mode, input.appUserId, input.usage);
      }
      await input.refund();
      await input.releaseFairUse();
      const code = age.stop ?? "unreadable";
      const remote = code === "not_deer" ? await loadRemoteConfig().catch(() => null) : null;
      const stopped = code === "harvested" || code === "no_antlers";
      await noteRejected(input, code === "not_deer" && input.mode !== "quick" ? "no_deer" : code);
      await saveJob({
        ...input.job,
        status: "error",
        provisional: code === "not_deer" || stopped ? null : input.job.provisional,
        error: code === "not_deer"
          ? noDeerJobForMode(input.mode === "quick" ? "quick" : "age", noDeerCopy(remote?.copy))
          : stopped
            ? subjectJobError(code)
            : { code, message: STOP_MESSAGE[code] },
      });
      return;
    }
    const usd = await settleCalls(age.costs, input.reserved, input.mode, input.appUserId, input.usage);
    const record = await issueRecord({
      appUserId: input.appUserId,
      images: input.images,
      mode: input.mode,
      result: age.result,
      minimum: input.minimum,
    });
    await noteFinished(input, age.result);
    await saveJob({
      ...input.job,
      status: "done",
      provisional: age.provisional,
      final: {
        ok: true,
        mode: input.mode,
        estimatedCostUsd: usd,
        record,
        readings: age.readings,
        result: age.result,
      },
    });
  } catch (error) {
    console.log(JSON.stringify({
      event: "analysis_failed",
      mode: input.mode,
      reason: "exception",
      message: error instanceof Error ? error.message.slice(0, 160) : String(error).slice(0, 160),
    }));
    await input.refund().catch(() => undefined);
    await input.releaseFairUse().catch(() => undefined);
    await noteRejected(input, "upstream");
    await saveJob({
      ...input.job,
      status: "error",
      error: { code: "upstream", message: "Analysis failed. Try again in a moment." },
    });
  }
}

/** Hydrogen Quick Check. Returns false only when the plain call failed and the gateway should try. */
async function finishQuickHydrogen(
  input: Parameters<typeof finishJob>[0],
  quick: { config: QuickConfig; engine: Exclude<QuickEngine, "gateway">; leaseRules: boolean | undefined },
): Promise<boolean> {
  await saveJob({
    ...input.job,
    provisional: { fieldCall: "HOLD", note: "Hold, checking his body.", ageClass: "" },
  });
  const remote = await loadRemoteConfig();
  const aging = remote.aging;
  const budget = createScanBudget(aging.callTimeoutMs);
  const caller = geminiCaller(input.images[0], input.usage, { timeoutMs: aging.callTimeoutMs, budget });
  const started = Date.now();
  const outcome = await runQuickHydrogen({
    engine: quick.engine,
    call: caller,
    minimum: input.minimum,
    leaseRules: quick.leaseRules,
    config: quick.config,
    rangeNote: aging.rangeNote,
    resolveFull: (plain) => resolveHydrogenAge({
      minimum: input.minimum,
      rangeNote: aging.rangeNote,
      backupOnStop: aging.router === "c4nr",
      circuitOpen: () => circuitOpen("gemini"),
      note: (ok) => circuitNote("gemini", ok),
      primary: () => ageWithRouter({
        call: caller,
        settings: aging,
        plain,
        progress: ageProgress((next) => saveProgress(input.job, next), {
          startedAt: input.job.progress?.startedAt,
          crossCheck: aging.crossCheck,
        }),
      }),
      backup: async () => {
        if (plain) return { ageYears: plain[0] };
        const age = await runAgeCall(input.images[0], input.minimum);
        if (age.stop === "not_deer") return { kind: "no_deer" };
        return age.result;
      },
    }),
  });
  if (outcome.kind === "fail" && outcome.reason === "plain_call_failed") {
    console.log(JSON.stringify({ event: "provider_fallback", provider: "gemini", mode: "quick", to: "gateway" }));
    return false;
  }
  const usd = await settleHydrogen(input.usage, input.reserved, input.mode, input.appUserId);
  console.log(JSON.stringify({
    event: "quick_engine",
    engine: quick.engine,
    leaseRules: quick.leaseRules ?? null,
    outcome: outcome.kind,
    escalated: outcome.kind === "age" ? outcome.escalated : false,
    backup: outcome.kind === "age" ? outcome.backup : false,
    estimatedCostUsd: usd,
    ms: Date.now() - started,
  }));
  if (outcome.kind === "no_deer") {
    await input.refund();
    await input.releaseFairUse();
    await noteRejected(input, "not_deer");
    await saveJob({ ...input.job, status: "error", provisional: null, error: noDeerJobForMode("quick", noDeerCopy(remote.copy)) });
    return true;
  }
  if (outcome.kind === "harvested" || outcome.kind === "no_antlers" || outcome.kind === "not_live" || outcome.kind === "no_body") {
    await input.refund();
    await input.releaseFairUse();
    await noteRejected(input, outcome.kind);
    await saveJob({ ...input.job, status: "error", provisional: null, error: subjectWireError("quick", outcome.kind, outcome.message) });
    return true;
  }
  if (outcome.kind === "retake") {
    await input.refund();
    await input.releaseFairUse();
    await noteRejected(input, "retake");
    await saveJob({ ...input.job, status: "error", provisional: null, error: { code: "retake", message: outcome.message } });
    return true;
  }
  if (outcome.kind === "fail") {
    await input.refund();
    await input.releaseFairUse();
    console.log(JSON.stringify({ event: "analysis_failed", mode: input.mode, reason: outcome.reason }));
    await noteRejected(input, "upstream");
    await saveJob({ ...input.job, status: "error", error: { code: "upstream", message: "Analysis failed. Try again in a moment." } });
    return true;
  }
  const result = toQuickShape(outcome.result, { engine: quick.engine, escalated: outcome.escalated, plainAge: outcome.plainAge });
  const record = await issueRecord({
    appUserId: input.appUserId,
    images: input.images,
    mode: input.mode,
    result,
    minimum: input.minimum,
  });
  await noteFinished(input, result);
  await saveJob({
    ...input.job,
    status: "done",
    final: {
      ok: true,
      mode: input.mode,
      model: HYDROGEN_MODEL,
      quickEngine: quick.engine,
      escalated: outcome.escalated,
      estimatedCostUsd: usd,
      record,
      result,
      backup: outcome.backup,
    },
  });
  return true;
}

async function settleHydrogen(usage: TokenUsage, reserved: number, mode: string, appUserId: string, extraUsd = 0): Promise<number> {
  const estimated = costUsd(usage, {
    inputPerMillion: geminiInputUsdPerMillion(),
    outputPerMillion: geminiOutputUsdPerMillion(),
  }) + Math.max(0, extraUsd);
  await reconcileSpend(reserved, estimated);
  console.log(JSON.stringify({
    event: "analysis_cost",
    mode,
    model: HYDROGEN_MODEL,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    estimatedCostUsd: Number(estimated.toFixed(6)),
    appUserIdPrefix: appUserId.slice(0, 16),
  }));
  return Number(estimated.toFixed(6));
}

async function settleCalls(calls: ModelCall[], reserved: number, mode: string, appUserId: string, usage: TokenUsage): Promise<number> {
  for (const call of calls) {
    usage.promptTokens += call.promptTokens;
    usage.completionTokens += call.completionTokens;
  }
  const gateway = calls.reduce((sum, call) => sum + call.usd, 0);
  const estimated = gateway > 0 ? gateway : costUsd(usage);
  await reconcileSpend(reserved, estimated);
  console.log(JSON.stringify({
    event: "analysis_cost",
    mode,
    model: calls.map((call) => `${call.role}:${call.model}`).join(","),
    models: calls.map((call) => ({ role: call.role, model: call.model, usd: call.usd, ms: call.ms })),
    estimatedCostUsd: Number(estimated.toFixed(6)),
    appUserIdPrefix: appUserId.slice(0, 16),
  }));
  return Number(estimated.toFixed(6));
}

export async function handleJobStatus(id: string): Promise<{ status: number; body: unknown }> {
  if (!/^job_[a-f0-9]{16}$/.test(id)) {
    return { status: 400, body: { ok: false, code: "invalid_request", message: "That job id is not valid." } };
  }
  const job = await loadJob(id);
  if (!job) return { status: 404, body: { ok: false, code: "invalid_request", message: "No scan with that id." } };
  return { status: 200, body: { ok: true, ...job, serverNow: Date.now() } };
}

