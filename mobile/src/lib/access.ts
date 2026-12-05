import { FREE_LIFETIME_ANALYSES } from "./products";

/** A cancelled store sheet is not an error the hunter needs to read. */
export function purchaseNotice(errorText: string): string | null {
  if (errorText.toLowerCase().includes("cancel")) return null;
  return "The purchase didn't go through. You have not been charged for a plan that didn't activate.";
}

/** RevenueCat cancel errors are objects. A dismissed sheet is not a failed pack purchase. */
export function purchaseWasCancelled(error: unknown): boolean {
  if (typeof error === "string") return error.toLowerCase().includes("cancel");
  if (!error || typeof error !== "object") return false;
  const record = error as Record<string, unknown>;
  if (record.userCancelled === true) return true;
  return [record.message, record.readableErrorCode, record.code].some(
    (part) => typeof part === "string" && part.toLowerCase().includes("cancel"),
  );
}

export function canStartScan(input: {
  entitled: boolean;
  scanCredits: number;
  lifetimeAnalysesUsed: number;
  freeLifetime?: number;
}): boolean {
  const freeLifetime = input.freeLifetime ?? FREE_LIFETIME_ANALYSES;
  if (input.entitled) return true;
  if (input.scanCredits > 0) return true;
  return input.lifetimeAnalysesUsed < freeLifetime;
}
