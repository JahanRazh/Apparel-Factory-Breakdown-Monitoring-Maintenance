export type UserRole =
  | "super_admin"
  | "maintenance_manager"
  | "supervisor"
  | "operator"
  | "mechanic";

export type SupportedLanguage = "en" | "si";

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  employeeNumber: string;
  role: UserRole;
  assignedModuleIds: string[];
  isActive: boolean;
  status: "active" | "inactive" | "suspended";
  preferredLanguage: SupportedLanguage;
  phoneNumber?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface AuthenticatedSession {
  uid: string;
  email: string;
  role: UserRole;
  fullName: string;
  employeeNumber: string;
  isActive: boolean;
  preferredLanguage: SupportedLanguage;
}
