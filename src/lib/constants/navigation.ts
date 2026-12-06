import type { UserRole } from "@/types/auth";

export interface NavItemConfig {
  id: string;
  labelKey: string;
  href: string;
  iconName:
    | "LayoutDashboard"
    | "AlertTriangle"
    | "Cog"
    | "Factory"
    | "Wrench"
    | "Sparkles"
    | "ClipboardCheck"
    | "Package"
    | "Bell"
    | "BarChart3"
    | "Users"
    | "Settings"
    | "ShieldCheck";
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  enabled: boolean;
  allowedRoles: UserRole[];
}

export const SIDEBAR_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "dashboard",
    labelKey: "nav.dashboard",
    href: "/dashboard",
    iconName: "LayoutDashboard",
    phase: 1,
    enabled: true,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor", "operator", "mechanic"],
  },
  {
    id: "breakdowns",
    labelKey: "nav.breakdowns",
    href: "/breakdowns",
    iconName: "AlertTriangle",
    phase: 4,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor", "operator", "mechanic"],
  },
  {
    id: "machines",
    labelKey: "nav.machines",
    href: "/machines",
    iconName: "Cog",
    phase: 2,
    enabled: true,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor"],
  },
  {
    id: "modules",
    labelKey: "nav.modules",
    href: "/modules",
    iconName: "Factory",
    phase: 2,
    enabled: true,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor"],
  },
  {
    id: "mechanics",
    labelKey: "nav.mechanics",
    href: "/mechanics",
    iconName: "Wrench",
    phase: 3,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager"],
  },
  {
    id: "assignments",
    labelKey: "nav.assignments",
    href: "/assignments",
    iconName: "Sparkles",
    phase: 4,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor", "mechanic"],
  },
  {
    id: "repairs",
    labelKey: "nav.repairs",
    href: "/repairs",
    iconName: "ClipboardCheck",
    phase: 5,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor", "mechanic"],
  },
  {
    id: "spare_parts",
    labelKey: "nav.spareParts",
    href: "/spare-parts",
    iconName: "Package",
    phase: 6,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "mechanic"],
  },
  {
    id: "notifications",
    labelKey: "nav.notifications",
    href: "/notifications",
    iconName: "Bell",
    phase: 6,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor", "operator", "mechanic"],
  },
  {
    id: "reports",
    labelKey: "nav.reports",
    href: "/reports",
    iconName: "BarChart3",
    phase: 6,
    enabled: false,
    allowedRoles: ["super_admin", "maintenance_manager", "supervisor"],
  },
  {
    id: "users",
    labelKey: "nav.users",
    href: "/users",
    iconName: "Users",
    phase: 2,
    enabled: true,
    allowedRoles: ["super_admin"],
  },
  {
    id: "settings",
    labelKey: "nav.settings",
    href: "/settings",
    iconName: "Settings",
    phase: 2,
    enabled: true,
    allowedRoles: ["super_admin"],
  },
  {
    id: "audit_logs",
    labelKey: "nav.auditLogs",
    href: "/audit-logs",
    iconName: "ShieldCheck",
    phase: 6,
    enabled: false,
    allowedRoles: ["super_admin"],
  },
];
