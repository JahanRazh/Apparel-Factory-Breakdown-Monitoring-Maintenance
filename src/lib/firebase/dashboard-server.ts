import { getAdminDb, isFirebaseAdminConfigured } from "./admin";
import {
  BREAKDOWN_METRICS_FIELDS,
  buildFactoryAnalytics,
} from "@/lib/reports/analytics";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MechanicDocument,
} from "@/types/firestore";
import type {
  DashboardStats,
  DashboardSummaryResponse,
  RecentActivityItem,
} from "@/types/dashboard";

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().getTime();
  }
  return null;
}

function toIsoString(value: unknown): string {
  const ms = toMillis(value);
  return ms !== null ? new Date(ms).toISOString() : new Date().toISOString();
}

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  if (!isFirebaseAdminConfigured()) {
    return {
      stats: {
        totalMachines: 0,
        workingMachines: 0,
        machinesUnderBreakdown: 0,
        totalProductionModules: 0,
        totalMechanics: 0,
        availableMechanics: 0,
        busyMechanics: 0,
        pendingBreakdowns: 0,
        activeAssignments: 0,
        completedRepairs: 0,
        totalDowntimeMinutes: null,
        averageRepairTimeMinutes: null,
      },
      recentBreakdowns: [],
      recentAssignments: [],
      recentRepairs: [],
      pendingApprovals: [],
      firebaseConnected: false,
      lastSyncedAt: new Date().toISOString(),
    };
  }

  const db = getAdminDb();

  const [
    machinesSnap,
    modulesSnap,
    mechanicsSnap,
    breakdownsSnap,
    assignmentsSnap,
    repairLogsSnap,
    spareRequestsSnap,
  ] = await Promise.all([
    db.collection(FIRESTORE_COLLECTIONS.MACHINES).get(),
    db.collection(FIRESTORE_COLLECTIONS.MODULES).get(),
    db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get(),
    db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .select(...BREAKDOWN_METRICS_FIELDS)
      .orderBy("reportedAt", "desc")
      .limit(500)
      .get()
      .catch(() =>
        db
          .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
          .select(...BREAKDOWN_METRICS_FIELDS)
          .get()
      ),
    db
      .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
      .orderBy("createdAt", "desc")
      .limit(20)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS).get()),
    db
      .collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS)
      .orderBy("timestamp", "desc")
      .limit(10)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).get()),
    db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS)
      .where("status", "==", "pending")
      .limit(10)
      .get()
      .catch(() =>
        db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS).get()
      ),
  ]);

  let totalMachines = 0;
  let workingMachines = 0;
  let machinesUnderBreakdown = 0;
  machinesSnap.forEach((doc) => {
    const data = doc.data();
    if (data.isArchived === true) return;
    totalMachines += 1;
    const status = String(data.status || "").toLowerCase();
    if (status === "operational") workingMachines += 1;
    if (status === "breakdown" || status === "under_maintenance") {
      machinesUnderBreakdown += 1;
    }
  });

  let availableMechanics = 0;
  let busyMechanics = 0;
  mechanicsSnap.forEach((doc) => {
    const availability = String(doc.data().availability || "").toLowerCase();
    if (availability === "available") availableMechanics += 1;
    if (availability === "busy") busyMechanics += 1;
  });

  let pendingBreakdowns = 0;
  let completedRepairs = 0;
  let totalDowntimeMinutes = 0;
  let downtimeRecordCount = 0;
  let totalRepairMinutes = 0;
  let repairDurationCount = 0;

  const recentBreakdowns: RecentActivityItem[] = [];

  breakdownsSnap.forEach((doc) => {
    const data = doc.data();
    const status = String(data.status || "").toLowerCase();
    if (
      status !== "machine_operational" &&
      status !== "closed" &&
      status !== "resolved"
    ) {
      pendingBreakdowns += 1;
    } else {
      completedRepairs += 1;
    }

    const reportedMs = toMillis(data.reportedAt);
    const operationalMs = toMillis(data.operationalAt);
    if (
      reportedMs !== null &&
      operationalMs !== null &&
      operationalMs >= reportedMs
    ) {
      totalDowntimeMinutes += (operationalMs - reportedMs) / 60000;
      downtimeRecordCount += 1;
    }

    const repairStartMs = toMillis(data.repairStartedAt);
    const repairEndMs = toMillis(data.repairCompletedAt);
    if (
      repairStartMs !== null &&
      repairEndMs !== null &&
      repairEndMs >= repairStartMs
    ) {
      totalRepairMinutes += (repairEndMs - repairStartMs) / 60000;
      repairDurationCount += 1;
    }

    if (recentBreakdowns.length < 5) {
      recentBreakdowns.push({
        id: doc.id,
        type: "breakdown",
        title: String(data.referenceNumber || doc.id),
        description: String(
          data.problemDescription ||
            data.problemCategory ||
            "Breakdown reported"
        ),
        timestamp: toIsoString(data.reportedAt || data.createdAt),
        status: String(data.status || "reported"),
      });
    }
  });

  let activeAssignments = 0;
  const recentAssignments: RecentActivityItem[] = [];
  assignmentsSnap.forEach((doc) => {
    const data = doc.data();
    const status = String(data.status || "").toLowerCase();
    if (
      status === "assigned" ||
      status === "accepted" ||
      status === "on_the_way" ||
      status === "arrived" ||
      status === "repairing"
    ) {
      activeAssignments += 1;
    }
    if (recentAssignments.length < 5) {
      recentAssignments.push({
        id: doc.id,
        type: "assignment",
        title: String(data.mechanicName || data.mechanicId || doc.id),
        description: String(
          data.breakdownRef || data.breakdownId || "Assignment"
        ),
        timestamp: toIsoString(data.createdAt),
        status: String(data.status || "assigned"),
      });
    }
  });

  const recentRepairs: RecentActivityItem[] = [];
  repairLogsSnap.forEach((doc) => {
    if (recentRepairs.length < 5) {
      const data = doc.data();
      recentRepairs.push({
        id: doc.id,
        type: "repair",
        title: String(data.newStatus || "Status Update"),
        description: String(data.remarks || data.breakdownId || ""),
        timestamp: toIsoString(data.timestamp || data.createdAt),
        status: String(data.newStatus || ""),
      });
    }
  });

  const pendingApprovals: RecentActivityItem[] = [];
  spareRequestsSnap.forEach((doc) => {
    const data = doc.data();
    if (
      String(data.status || "").toLowerCase() === "pending" &&
      pendingApprovals.length < 5
    ) {
      pendingApprovals.push({
        id: doc.id,
        type: "approval",
        title: String(data.partName || data.partId || "Spare Part Request"),
        description: `Qty: ${String(data.quantity || 1)}`,
        timestamp: toIsoString(data.createdAt),
        status: "pending",
      });
    }
  });

  const stats: DashboardStats = {
    totalMachines,
    workingMachines,
    machinesUnderBreakdown,
    totalProductionModules: modulesSnap.size,
    totalMechanics: mechanicsSnap.size,
    availableMechanics,
    busyMechanics,
    pendingBreakdowns,
    activeAssignments,
    completedRepairs,
    totalDowntimeMinutes:
      downtimeRecordCount > 0 ? Math.round(totalDowntimeMinutes) : null,
    averageRepairTimeMinutes:
      repairDurationCount > 0
        ? Math.round(totalRepairMinutes / repairDurationCount)
        : null,
  };

  const allBreakdowns = breakdownsSnap.docs.map((doc) => ({
    ...(doc.data() as BreakdownDocument),
    id: doc.id,
  }));
  const allMechanics = mechanicsSnap.docs.map((doc) => ({
    ...(doc.data() as MechanicDocument),
    id: doc.id,
  }));

  const analytics = buildFactoryAnalytics({
    breakdowns: allBreakdowns,
    mechanics: allMechanics,
  });

  return {
    stats,
    recentBreakdowns,
    recentAssignments,
    recentRepairs,
    pendingApprovals,
    analytics,
    firebaseConnected: true,
    lastSyncedAt: new Date().toISOString(),
  };
}
