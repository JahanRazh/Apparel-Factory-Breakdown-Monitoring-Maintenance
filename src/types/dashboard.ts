import type { FactoryAnalyticsData } from "@/lib/reports/analytics";

export interface DashboardStats {
  totalMachines: number;
  workingMachines: number;
  machinesUnderBreakdown: number;
  totalProductionModules: number;
  totalMechanics: number;
  availableMechanics: number;
  busyMechanics: number;
  pendingBreakdowns: number;
  activeAssignments: number;
  completedRepairs: number;
  totalDowntimeMinutes: number | null;
  averageRepairTimeMinutes: number | null;
}

export interface RecentActivityItem {
  id: string;
  type: "breakdown" | "assignment" | "repair" | "approval" | "audit";
  title: string;
  description: string;
  timestamp: string;
  status?: string;
}

export interface DashboardSummaryResponse {
  stats: DashboardStats;
  recentBreakdowns: RecentActivityItem[];
  recentAssignments: RecentActivityItem[];
  recentRepairs: RecentActivityItem[];
  pendingApprovals: RecentActivityItem[];
  analytics?: FactoryAnalyticsData;
  firebaseConnected: boolean;
  lastSyncedAt: string;
}
