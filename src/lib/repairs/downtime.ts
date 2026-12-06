import type { BreakdownDocument } from "@/types/firestore";

export interface BreakdownDowntimeMetrics {
  assignmentResponseMinutes: number | null;
  mechanicAcceptanceMinutes: number | null;
  mechanicArrivalMinutes: number | null;
  repairDurationMinutes: number | null;
  waitingForPartsMinutes: number | null;
  totalDowntimeMinutes: number | null;
  ongoingDurationMinutes: number | null;
}

function parseMs(value?: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

function diffMinutes(
  startMs: number | null,
  endMs: number | null
): number | null {
  if (startMs === null || endMs === null || endMs < startMs) return null;
  return Math.round(((endMs - startMs) / 60000) * 10) / 10;
}

export function calculateBreakdownDowntime(
  breakdown: BreakdownDocument,
  nowMs: number = Date.now()
): BreakdownDowntimeMetrics {
  const reportedMs = parseMs(breakdown.reportedAt);
  const assignedMs = parseMs(breakdown.assignedAt);
  const acceptedMs = parseMs(breakdown.acceptedAt);
  const arrivedMs = parseMs(breakdown.arrivedAt);
  const repairStartMs = parseMs(breakdown.repairStartedAt);
  const repairEndMs = parseMs(breakdown.repairCompletedAt);
  const operationalMs = parseMs(breakdown.operationalAt);

  // Waiting-for-parts duration: accumulated closed intervals + active interval if currently waiting
  let waitingForPartsMinutes: number | null =
    typeof breakdown.waitingPartsTotalMinutes === "number" &&
    breakdown.waitingPartsTotalMinutes > 0
      ? Math.round(breakdown.waitingPartsTotalMinutes * 10) / 10
      : null;

  const waitingStartMs = parseMs(breakdown.waitingPartsStartedAt);
  if (
    breakdown.status === "waiting_for_spare_parts" &&
    waitingStartMs !== null &&
    nowMs >= waitingStartMs
  ) {
    const activeWait = (nowMs - waitingStartMs) / 60000;
    waitingForPartsMinutes =
      Math.round(((waitingForPartsMinutes || 0) + activeWait) * 10) / 10;
  }

  const totalDowntimeMinutes =
    breakdown.status === "machine_operational"
      ? diffMinutes(reportedMs, operationalMs)
      : null;

  const ongoingDurationMinutes =
    breakdown.status !== "machine_operational"
      ? diffMinutes(reportedMs, nowMs)
      : null;

  return {
    assignmentResponseMinutes: diffMinutes(reportedMs, assignedMs),
    mechanicAcceptanceMinutes: diffMinutes(assignedMs, acceptedMs),
    mechanicArrivalMinutes: diffMinutes(acceptedMs, arrivedMs),
    repairDurationMinutes: diffMinutes(repairStartMs, repairEndMs),
    waitingForPartsMinutes,
    totalDowntimeMinutes,
    ongoingDurationMinutes,
  };
}

export function formatMinutesLabel(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}
