import { calculateBreakdownDowntime } from "@/lib/repairs/downtime";
import type {
  BreakdownDocument,
  MechanicDocument,
  SparePartDocument,
  SparePartRequestDocument,
} from "@/types/firestore";

export const BREAKDOWN_METRICS_FIELDS = [
  "referenceNumber",
  "moduleId",
  "moduleName",
  "machineId",
  "machineCode",
  "machineNumber",
  "machineType",
  "problemCategory",
  "problemDescription",
  "assignedMechanicId",
  "status",
  "reportedAt",
  "assignedAt",
  "acceptedAt",
  "arrivedAt",
  "repairStartedAt",
  "waitingPartsStartedAt",
  "waitingPartsTotalMinutes",
  "repairCompletedAt",
  "operationalAt",
  "createdAt",
] as const;

export interface DailyTrendPoint {
  date: string;
  breakdowns: number;
  resolved: number;
  downtimeMinutes: number;
}

export interface WeeklyTrendPoint {
  week: string;
  breakdowns: number;
  resolved: number;
  downtimeMinutes: number;
}

export interface MonthlyTrendPoint {
  month: string;
  breakdowns: number;
  resolved: number;
  downtimeMinutes: number;
}

export interface ModuleDowntimePoint {
  moduleId: string;
  moduleName: string;
  breakdownCount: number;
  totalDowntimeMinutes: number;
  avgDowntimeMinutes: number;
}

export interface MachineFrequencyPoint {
  machineId: string;
  machineCode: string;
  machineNumber: string;
  machineType: string;
  breakdownCount: number;
  totalDowntimeMinutes: number;
}

export interface MechanicPerformancePoint {
  mechanicId: string;
  mechanicCode: string;
  mechanicName: string;
  assignedJobs: number;
  completedRepairs: number;
  avgRepairMinutes: number;
  availability: string;
}

export interface RepairDurationBucket {
  range: string;
  count: number;
}

export interface SparePartsUsagePoint {
  partCode: string;
  partName: string;
  unit: string;
  approvedQty: number;
  requestCount: number;
  currentStock: number;
}

export interface FactoryAnalyticsData {
  dailyTrends: DailyTrendPoint[];
  weeklyTrends: WeeklyTrendPoint[];
  monthlyTrends: MonthlyTrendPoint[];
  moduleDowntime: ModuleDowntimePoint[];
  machineFrequency: MachineFrequencyPoint[];
  mechanicPerformance: MechanicPerformancePoint[];
  repairDurationBuckets: RepairDurationBucket[];
  sparePartsUsage: SparePartsUsagePoint[];
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function buildFactoryAnalytics(params: {
  breakdowns: BreakdownDocument[];
  mechanics: MechanicDocument[];
  spareParts?: SparePartDocument[];
  sparePartRequests?: SparePartRequestDocument[];
  fromDate?: string;
  toDate?: string;
  moduleId?: string;
}): FactoryAnalyticsData {
  const {
    breakdowns,
    mechanics,
    spareParts = [],
    sparePartRequests = [],
    fromDate,
    toDate,
    moduleId,
  } = params;

  const fromMs = fromDate ? Date.parse(`${fromDate}T00:00:00.000Z`) : null;
  const toMs = toDate ? Date.parse(`${toDate}T23:59:59.999Z`) : null;

  const filteredBreakdowns = breakdowns.filter((b) => {
    if (moduleId && moduleId !== "all" && b.moduleId !== moduleId) return false;
    const ms = Date.parse(b.reportedAt);
    if (Number.isNaN(ms)) return true;
    if (fromMs !== null && !Number.isNaN(fromMs) && ms < fromMs) return false;
    if (toMs !== null && !Number.isNaN(toMs) && ms > toMs) return false;
    return true;
  });

  const dailyMap = new Map<string, DailyTrendPoint>();
  const weeklyMap = new Map<string, WeeklyTrendPoint>();
  const monthlyMap = new Map<string, MonthlyTrendPoint>();
  const moduleMap = new Map<
    string,
    { name: string; count: number; downtime: number; closedCount: number }
  >();
  const machineMap = new Map<string, MachineFrequencyPoint>();
  const mechanicStatsMap = new Map<
    string,
    { assigned: number; completed: number; repairSum: number; repairCount: number }
  >();

  const buckets: Record<string, number> = {
    "< 15m": 0,
    "15-30m": 0,
    "30-60m": 0,
    "1-2h": 0,
    "> 2h": 0,
  };

  for (const b of filteredBreakdowns) {
    const dt = calculateBreakdownDowntime(b);
    const downtime = Math.round(dt.totalDowntimeMinutes ?? 0);
    const isResolved = b.status === "machine_operational";

    const reportedDate = new Date(b.reportedAt);
    if (!Number.isNaN(reportedDate.getTime())) {
      const dayKey = b.reportedAt.slice(0, 10);
      const dayEntry = dailyMap.get(dayKey) || {
        date: dayKey,
        breakdowns: 0,
        resolved: 0,
        downtimeMinutes: 0,
      };
      dayEntry.breakdowns += 1;
      if (isResolved) dayEntry.resolved += 1;
      dayEntry.downtimeMinutes += downtime;
      dailyMap.set(dayKey, dayEntry);

      const weekKey = getIsoWeekKey(reportedDate);
      const weekEntry = weeklyMap.get(weekKey) || {
        week: weekKey,
        breakdowns: 0,
        resolved: 0,
        downtimeMinutes: 0,
      };
      weekEntry.breakdowns += 1;
      if (isResolved) weekEntry.resolved += 1;
      weekEntry.downtimeMinutes += downtime;
      weeklyMap.set(weekKey, weekEntry);

      const monthKey = b.reportedAt.slice(0, 7);
      const monthEntry = monthlyMap.get(monthKey) || {
        month: monthKey,
        breakdowns: 0,
        resolved: 0,
        downtimeMinutes: 0,
      };
      monthEntry.breakdowns += 1;
      if (isResolved) monthEntry.resolved += 1;
      monthEntry.downtimeMinutes += downtime;
      monthlyMap.set(monthKey, monthEntry);
    }

    // Module downtime
    const modRec = moduleMap.get(b.moduleId) || {
      name: b.moduleName || b.moduleId,
      count: 0,
      downtime: 0,
      closedCount: 0,
    };
    modRec.count += 1;
    modRec.downtime += downtime;
    if (isResolved) modRec.closedCount += 1;
    moduleMap.set(b.moduleId, modRec);

    // Machine frequency
    const mRec = machineMap.get(b.machineId) || {
      machineId: b.machineId,
      machineCode: b.machineCode,
      machineNumber: b.machineNumber,
      machineType: b.machineType,
      breakdownCount: 0,
      totalDowntimeMinutes: 0,
    };
    mRec.breakdownCount += 1;
    mRec.totalDowntimeMinutes += downtime;
    machineMap.set(b.machineId, mRec);

    // Mechanic stats & repair duration buckets
    if (b.assignedMechanicId) {
      const mechRec = mechanicStatsMap.get(b.assignedMechanicId) || {
        assigned: 0,
        completed: 0,
        repairSum: 0,
        repairCount: 0,
      };
      mechRec.assigned += 1;
      if (isResolved) mechRec.completed += 1;
      if (dt.repairDurationMinutes !== null) {
        mechRec.repairSum += dt.repairDurationMinutes;
        mechRec.repairCount += 1;
      }
      mechanicStatsMap.set(b.assignedMechanicId, mechRec);
    }

    if (dt.repairDurationMinutes !== null) {
      const rm = dt.repairDurationMinutes;
      if (rm < 15) buckets["< 15m"] += 1;
      else if (rm < 30) buckets["15-30m"] += 1;
      else if (rm < 60) buckets["30-60m"] += 1;
      else if (rm <= 120) buckets["1-2h"] += 1;
      else buckets["> 2h"] += 1;
    }
  }

  const dailyTrends = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  const weeklyTrends = Array.from(weeklyMap.values())
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-12);

  const monthlyTrends = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12);

  const moduleDowntime: ModuleDowntimePoint[] = Array.from(
    moduleMap.entries()
  )
    .map(([id, rec]) => ({
      moduleId: id,
      moduleName: rec.name,
      breakdownCount: rec.count,
      totalDowntimeMinutes: rec.downtime,
      avgDowntimeMinutes:
        rec.closedCount > 0 ? Math.round(rec.downtime / rec.closedCount) : 0,
    }))
    .sort((a, b) => b.totalDowntimeMinutes - a.totalDowntimeMinutes);

  const machineFrequency = Array.from(machineMap.values())
    .sort((a, b) => b.breakdownCount - a.breakdownCount)
    .slice(0, 10);

  const mechanicPerformance: MechanicPerformancePoint[] = mechanics.map(
    (mech) => {
      const st = mechanicStatsMap.get(mech.id) || {
        assigned: 0,
        completed: 0,
        repairSum: 0,
        repairCount: 0,
      };
      return {
        mechanicId: mech.id,
        mechanicCode: mech.mechanicCode,
        mechanicName: mech.fullName,
        assignedJobs: st.assigned,
        completedRepairs: st.completed,
        avgRepairMinutes:
          st.repairCount > 0 ? Math.round(st.repairSum / st.repairCount) : 0,
        availability: mech.availability,
      };
    }
  );

  const repairDurationBuckets: RepairDurationBucket[] = Object.entries(
    buckets
  ).map(([range, count]) => ({ range, count }));

  // Spare parts usage aggregation
  const partsById = new Map<string, SparePartDocument>();
  for (const p of spareParts) partsById.set(p.id, p);

  const usageMap = new Map<string, SparePartsUsagePoint>();
  for (const req of sparePartRequests) {
    const ms = Date.parse(req.createdAt);
    if (fromMs !== null && !Number.isNaN(fromMs) && !Number.isNaN(ms) && ms < fromMs) {
      continue;
    }
    if (toMs !== null && !Number.isNaN(toMs) && !Number.isNaN(ms) && ms > toMs) {
      continue;
    }
    const existing = usageMap.get(req.partId) || {
      partCode: req.partCode,
      partName: req.partName,
      unit: req.unit,
      approvedQty: 0,
      requestCount: 0,
      currentStock: partsById.get(req.partId)?.stockQuantity ?? 0,
    };
    existing.requestCount += 1;
    if (req.status === "approved") {
      existing.approvedQty += req.quantity;
    }
    usageMap.set(req.partId, existing);
  }

  const sparePartsUsage = Array.from(usageMap.values()).sort(
    (a, b) => b.approvedQty - a.approvedQty
  );

  return {
    dailyTrends,
    weeklyTrends,
    monthlyTrends,
    moduleDowntime,
    machineFrequency,
    mechanicPerformance,
    repairDurationBuckets,
    sparePartsUsage,
  };
}
