import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_MACHINE_TYPES } from "@/lib/constants/machines";
import {
  FIRESTORE_COLLECTIONS,
  type SystemSettingsDocument,
} from "@/types/firestore";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireServerSession(["super_admin"]);

  let settings: SystemSettingsDocument = {
    id: "default",
    factoryName: "JK Garment",
    systemAbbreviation: "AF-BMMS",
    defaultLanguage: "en",
    machineTypes: DEFAULT_MACHINE_TYPES,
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

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
      .doc("default")
      .get();
    if (snap.exists) {
      const data = snap.data() as Partial<SystemSettingsDocument>;
      settings = {
        ...settings,
        ...data,
        machineTypes:
          Array.isArray(data.machineTypes) && data.machineTypes.length > 0
            ? data.machineTypes
            : DEFAULT_MACHINE_TYPES,
      };
    }
  }

  return <SettingsClient initialSettings={settings} />;
}
