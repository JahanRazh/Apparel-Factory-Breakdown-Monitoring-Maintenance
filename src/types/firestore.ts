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

export type ProblemCategory =
  | "mechanical"
  | "electrical"
  | "needle_problem"
  | "thread_problem"
  | "motor_problem"
  | "belt_problem"
  | "other";

export type BreakdownPriority = "low" | "medium" | "high" | "critical";

export type BreakdownStatus =
  | "reported"
  | "assigned"
  | "accepted"
  | "on_the_way"
  | "arrived"
  | "repairing"
  | "waiting_for_spare_parts"
  | "repair_completed"
  | "supervisor_verification"
  | "machine_operational";

export interface BreakdownDocument {
  id: string;
  referenceNumber: string;
  moduleId: string;
  moduleName: string;
  lineId: string;
  lineName: string;
  machineId: string;
  machineCode: string;
  machineNumber: string;
  machineType: string;
  problemCategory: ProblemCategory;
  problemDescription: string;
  priority: BreakdownPriority;
  photoDataUrl?: string | null;
  reportedBy: string;
  reportedByName: string;
  reportedByRole: UserRole;
  reportedAt: string;
  status: BreakdownStatus;
  activeAssignmentId?: string | null;
  assignedMechanicId?: string | null;
  assignedMechanicName?: string | null;
  isEscalated?: boolean;
  escalationReason?: string | null;
  assignedAt?: string | null;
  acceptedAt?: string | null;
  onTheWayAt?: string | null;
  arrivedAt?: string | null;
  repairStartedAt?: string | null;
  waitingPartsStartedAt?: string | null;
  waitingPartsTotalMinutes?: number | null;
  repairCompletedAt?: string | null;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  verifiedByName?: string | null;
  operationalAt?: string | null;
  problemDiagnosis?: string | null;
  repairActions?: string | null;
  partsUsed?: string | null;
  repairRemarks?: string | null;
  completionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepairLogDocument {
  id: string;
  breakdownId: string;
  assignmentId?: string | null;
  updatedBy: string;
  updatedByName: string;
  previousStatus: string;
  newStatus: string;
  remarks: string;
  timestamp: string;
  createdAt: string;
}

export type AssignmentMode = "automatic" | "supervisor_approval" | "manual";

export type AssignmentStatus =
  | "pending_approval"
  | "assigned"
  | "accepted"
  | "rejected"
  | "timed_out"
  | "reassigned"
  | "completed";

export interface AssignmentScoreBreakdown {
  totalScore: number;
  skillScore: number;
  availabilityScore: number;
  proximityScore: number;
  workloadScore: number;
  matchedSkills: string[];
  proximityReason: string;
}

export interface AssignmentDocument {
  id: string;
  breakdownId: string;
  breakdownRef: string;
  machineId: string;
  machineNumber: string;
  machineType: string;
  moduleId: string;
  moduleName: string;
  mechanicId: string;
  mechanicCode: string;
  mechanicName: string;
  mechanicUserId?: string | null;
  assignmentType: "automatic" | "supervisor_approved" | "manual" | "reassigned";
  status: AssignmentStatus;
  suitabilityScore: number;
  scoreBreakdown: AssignmentScoreBreakdown;
  assignedBy: string;
  assignedByName: string;
  assignedAt: string;
  expiresAt: string;
  respondedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDocument {
  id?: string;
  recipientId: string;
  type:
    | "breakdown_reported"
    | "mechanic_assigned"
    | "assignment_accepted"
    | "assignment_rejected"
    | "assignment_escalated"
    | "repair_started"
    | "repair_completed"
    | "supervisor_verification_required"
    | "spare_part_requested"
    | "spare_part_approved"
    | "spare_part_rejected"
    | "breakdown_overdue";
  title: string;
  message: string;
  resourceType: string;
  resourceId: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface SystemSettingsDocument {
  id: string;
  factoryName: string;
  systemAbbreviation: string;
  defaultLanguage: SupportedLanguage;
  machineTypes: string[];
  technicalSkills?: string[];
  assignmentMode?: AssignmentMode;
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

export interface SparePartStockMovement {
  id: string;
  type: "initial" | "restock" | "adjustment" | "repair_usage";
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  remarks: string;
  actorId: string;
  actorName: string;
  breakdownRef?: string | null;
  timestamp: string;
}

export interface SparePartDocument {
  id: string;
  partCode: string;
  partName: string;
  category: string;
  compatibleMachineTypes: string[];
  unit: string;
  stockQuantity: number;
  minStockLevel: number;
  unitCost: number;
  location: string;
  description: string;
  stockMovements: SparePartStockMovement[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SparePartRequestStatus = "pending" | "approved" | "rejected";

export interface SparePartRequestDocument {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  unit: string;
  quantity: number;
  breakdownId: string;
  breakdownRef: string;
  machineNumber: string;
  requestedBy: string;
  requestedByName: string;
  remarks: string;
  status: SparePartRequestStatus;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewRemarks?: string | null;
  createdAt: string;
  updatedAt: string;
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
