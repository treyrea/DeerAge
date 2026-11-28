/**
 * The scan id to send when Score this rack or a full age read continues
 * a deer that was just scanned. The server decides whether that follow-up is free.
 */

const JOB_ID = /^job_[a-f0-9]{8,32}$/;

let pending: string | null = null;

export function beginScanFollowUp(jobId: string | null | undefined): void {
  pending = typeof jobId === "string" && JOB_ID.test(jobId) ? jobId : null;
}

export function peekScanFollowUp(): string | null {
  return pending;
}

export function consumeScanFollowUp(): string | null {
  const next = pending;
  pending = null;
  return next;
}
