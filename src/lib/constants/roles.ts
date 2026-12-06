import type { UserRole } from "@/types/auth";

export const USER_ROLES: Record<UserRole, { labelKey: string; badgeClass: string }> = {
  super_admin: {
    labelKey: "roles.super_admin",
    badgeClass: "bg-blue-900/10 text-blue-900 dark:bg-blue-400/15 dark:text-blue-300 border-blue-900/20",
  },
  maintenance_manager: {
    labelKey: "roles.maintenance_manager",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
  },
  supervisor: {
    labelKey: "roles.supervisor",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  operator: {
    labelKey: "roles.operator",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  mechanic: {
    labelKey: "roles.mechanic",
    badgeClass: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
  },
};

export const ADMIN_ACCESS_ROLES: UserRole[] = [
  "super_admin",
  "maintenance_manager",
  "supervisor",
  "operator",
  "mechanic",
];

export function isValidUserRole(value: unknown): value is UserRole {
  return (
    value === "super_admin" ||
    value === "maintenance_manager" ||
    value === "supervisor" ||
    value === "operator" ||
    value === "mechanic"
  );
}
