export interface PermissionOption {
  key: string;
  group: string;
  label: string;
}

export const SYSTEM_PERMISSIONS: PermissionOption[] = [
  { key: "*", group: "System", label: "Full System Access (Wildcard)" },
  { key: "users:manage", group: "Users & Roles", label: "Create, edit & deactivate users" },
  { key: "roles:manage", group: "Users & Roles", label: "Manage roles & permissions" },
  { key: "modules:view", group: "Factory", label: "View production modules & lines" },
  { key: "modules:manage", group: "Factory", label: "Create & edit modules & lines" },
  { key: "machines:view", group: "Machines", label: "View machines & history" },
  { key: "machines:manage", group: "Machines", label: "Register, edit & archive machines" },
  { key: "mechanics:manage", group: "Mechanics", label: "Manage mechanics & technical skills" },
  { key: "breakdowns:create", group: "Breakdowns", label: "Report machine breakdowns" },
  { key: "breakdowns:view_own", group: "Breakdowns", label: "View own reported breakdowns" },
  { key: "breakdowns:manage", group: "Breakdowns", label: "Monitor & manage all breakdowns" },
  { key: "breakdowns:verify", group: "Breakdowns", label: "Verify repair completions" },
  { key: "assignments:manage", group: "Assignments", label: "Assign & reassign mechanics" },
  { key: "assignments:respond", group: "Assignments", label: "Accept or reject mechanic jobs" },
  { key: "repairs:update", group: "Repairs", label: "Update repair progress & diagnosis" },
  { key: "spare_parts:request", group: "Spare Parts", label: "Request spare parts for repairs" },
  { key: "spare_parts:approve", group: "Spare Parts", label: "Approve spare parts & manage stock" },
  { key: "reports:module", group: "Reports", label: "View module-level reports" },
  { key: "reports:view", group: "Reports", label: "Access all reports & analytics" },
  { key: "settings:manage", group: "System", label: "Manage system settings" },
  { key: "audit_logs:view", group: "System", label: "View audit logs" },
];
