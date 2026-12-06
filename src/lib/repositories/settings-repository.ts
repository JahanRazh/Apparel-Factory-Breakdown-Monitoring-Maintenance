import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_MACHINE_TYPES } from "@/lib/constants/machines";
import { DEFAULT_TECHNICAL_SKILLS } from "@/lib/constants/mechanics";
import {
  FIRESTORE_COLLECTIONS,
  type SystemSettingsDocument,
} from "@/types/firestore";

export function buildDefaultSystemSettings(): SystemSettingsDocument {
  return {
    id: "default",
    factoryName: "JK Garment",
    systemAbbreviation: "AF-BMMS",
    defaultLanguage: "en",
    machineTypes: [...DEFAULT_MACHINE_TYPES],
    technicalSkills: [...DEFAULT_TECHNICAL_SKILLS],
    assignmentMode: "automatic",
    assignmentWeights: {
      skillMatch: 40,
      availability: 25,
      proximity: 20,
      workload: 15,
    },
    assignmentTimeoutMinutes: 10,
    requireSupervisorVerification: true,
    autoAssignmentEnabled: true,
    updatedAt: new Date().toISOString(),
    updatedBy: "system",
  };
}

export async function getSystemSettings(): Promise<SystemSettingsDocument> {
  const defaults = buildDefaultSystemSettings();
  if (!isFirebaseAdminConfigured()) {
    return defaults;
  }

  const db = getAdminDb();
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
    .doc("default")
    .get();

  if (!snap.exists) {
    return defaults;
  }

  const data = snap.data() as Partial<SystemSettingsDocument>;
  const machineTypes =
    Array.isArray(data.machineTypes) && data.machineTypes.length > 0
      ? data.machineTypes
      : defaults.machineTypes;

  const technicalSkills =
    Array.isArray(data.technicalSkills) && data.technicalSkills.length > 0
      ? data.technicalSkills
      : Array.from(new Set([...machineTypes, ...DEFAULT_TECHNICAL_SKILLS]));

  const autoEnabled = data.autoAssignmentEnabled ?? true;

  return {
    id: "default",
    factoryName: data.factoryName || defaults.factoryName,
    systemAbbreviation:
      data.systemAbbreviation || defaults.systemAbbreviation,
    defaultLanguage: data.defaultLanguage === "si" ? "si" : "en",
    machineTypes,
    technicalSkills,
    assignmentMode:
      data.assignmentMode || (autoEnabled ? "automatic" : "manual"),
    assignmentWeights: data.assignmentWeights || defaults.assignmentWeights,
    assignmentTimeoutMinutes:
      data.assignmentTimeoutMinutes ?? defaults.assignmentTimeoutMinutes,
    requireSupervisorVerification:
      data.requireSupervisorVerification ??
      defaults.requireSupervisorVerification,
    autoAssignmentEnabled: autoEnabled,
    updatedAt: data.updatedAt || defaults.updatedAt,
    updatedBy: data.updatedBy || defaults.updatedBy,
  };
}
