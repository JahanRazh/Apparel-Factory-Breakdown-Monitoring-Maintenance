import type { MachineStatus } from "@/types/firestore";

export const DEFAULT_MACHINE_TYPES: string[] = [
  "Single Needle Lockstitch",
  "Overlock",
  "Flatlock",
  "Coverstitch",
  "Other",
];

export const MACHINE_STATUS_META: Record<
  MachineStatus,
  {
    labelKey: string;
    badgeClass: string;
  }
> = {
  operational: {
    labelKey: "machines.statuses.operational",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  breakdown: {
    labelKey: "machines.statuses.breakdown",
    badgeClass:
      "bg-red-500/10 text-red-700 border-red-500/25 dark:bg-red-500/15 dark:text-red-300",
  },
  under_maintenance: {
    labelKey: "machines.statuses.under_maintenance",
    badgeClass:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
  },
  inactive: {
    labelKey: "machines.statuses.inactive",
    badgeClass:
      "bg-slate-500/10 text-slate-700 border-slate-500/25 dark:bg-slate-500/20 dark:text-slate-300",
  },
};

export function isValidMachineStatus(value: unknown): value is MachineStatus {
  return (
    value === "operational" ||
    value === "breakdown" ||
    value === "under_maintenance" ||
    value === "inactive"
  );
}
