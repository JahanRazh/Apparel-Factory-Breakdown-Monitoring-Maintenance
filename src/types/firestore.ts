import type { UserRole, SupportedLanguage } from "./auth";

export const FIRESTORE_COLLECTIONS = {
  USERS: "users",
  ROLES: "roles",
  MODULES: "modules",
  PRODUCTION_LINES: "production_lines",
  MACHINES: "machines",
  MECHANICS: "mechanics",
  BREAKDOWNS: "breakdowns",
  ASSIGNMENTS: "assignments",
  REPAIR_LOGS: "repair_logs",
  SPARE_PARTS: "spare_parts",
  SPARE_PARTS_REQUESTS: "spare_parts_requests",
  NOTIFICATIONS: "notifications",
  AUDIT_LOGS: "audit_logs",
  SYSTEM_SETTINGS: "system_settings",
} as const;

export type FirestoreCollectionName =
  (typeof FIRESTORE_COLLECTIONS)[keyof typeof FIRESTORE_COLLECTIONS];

export interface RoleDocument {
  id: UserRole;
  name: string;
  description: string;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SystemSettingsDocument {
  id: string;
  factoryName: string;
  systemAbbreviation: string;
  defaultLanguage: SupportedLanguage;
  assignmentWeights: {
    skillMatch: number;
    availability: number;
    proximity: number;
    workload: number;
  };
  assignmentTimeoutMinutes: number;
  requireSupervisorVerification: boolean;
  autoAssignmentEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface AuditLogDocument {
  id?: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}
