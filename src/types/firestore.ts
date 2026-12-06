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

export interface ProductionModuleDocument {
  id: string;
  code: string;
  name: string;
  location: string;
  description: string;
  supervisorIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionLineDocument {
  id: string;
  moduleId: string;
  code: string;
  name: string;
  description: string;
  targetCapacity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MachineStatus =
  | "operational"
  | "breakdown"
  | "under_maintenance"
  | "inactive";

export interface MachineDocument {
  id: string;
  machineCode: string;
  machineNumber: string;
  machineType: string;
  brand: string;
  model: string;
  serialNumber: string;
  moduleId: string;
  lineId: string;
  status: MachineStatus;
  installationDate: string;
  description: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MechanicAvailability =
  | "available"
  | "busy"
  | "on_break"
  | "off_duty"
  | "inactive";

export type SkillProficiency =
  | "beginner"
  | "intermediate"
  | "advanced"
  | "expert";

export type EmploymentStatus = "active" | "on_leave" | "inactive";

export interface MechanicSkill {
  skill: string;
  proficiency: SkillProficiency;
}

export interface MechanicDocument {
  id: string;
  mechanicCode: string;
  userId?: string | null;
  fullName: string;
  employeeNumber: string;
  email: string;
  contactNumber: string;
  skills: MechanicSkill[];
  skillProficiency: SkillProficiency;
  assignedModuleIds: string[];
  availability: MechanicAvailability;
  currentWorkload: number;
  employmentStatus: EmploymentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SystemSettingsDocument {
  id: string;
  factoryName: string;
  systemAbbreviation: string;
  defaultLanguage: SupportedLanguage;
  machineTypes: string[];
  technicalSkills?: string[];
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
