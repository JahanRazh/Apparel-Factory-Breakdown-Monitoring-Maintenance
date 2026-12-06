import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_MACHINE_TYPES } from "@/lib/constants/machines";
import {
  FIRESTORE_COLLECTIONS,
  type MachineDocument,
  type ProductionLineDocument,
  type ProductionModuleDocument,
  type SystemSettingsDocument,
} from "@/types/firestore";
import { MachinesClient } from "@/components/machines/MachinesClient";

export const dynamic = "force-dynamic";

export default async function MachinesPage() {
  await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
  ]);

  let machines: MachineDocument[] = [];
  let modules: ProductionModuleDocument[] = [];
  let lines: ProductionLineDocument[] = [];
  let machineTypes = DEFAULT_MACHINE_TYPES;

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [machinesSnap, modulesSnap, linesSnap, settingsSnap] =
      await Promise.all([
        db
          .collection(FIRESTORE_COLLECTIONS.MACHINES)
          .orderBy("createdAt", "desc")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.MACHINES).get()),
        db
          .collection(FIRESTORE_COLLECTIONS.MODULES)
          .orderBy("code", "asc")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.MODULES).get()),
        db
          .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
          .orderBy("code", "asc")
          .get()
          .catch(() =>
            db.collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES).get()
          ),
        db
          .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
          .doc("default")
          .get(),
      ]);

    machines = machinesSnap.docs.map((doc) => ({
      ...(doc.data() as MachineDocument),
      id: doc.id,
    }));
    modules = modulesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    }));
    lines = linesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionLineDocument),
      id: doc.id,
    }));

    const settingsData = settingsSnap.data() as
      | Partial<SystemSettingsDocument>
      | undefined;
    if (
      Array.isArray(settingsData?.machineTypes) &&
      settingsData.machineTypes.length > 0
    ) {
      machineTypes = settingsData.machineTypes;
    }
  }

  return (
    <MachinesClient
      initialMachines={machines}
      modules={modules}
      lines={lines}
      machineTypes={machineTypes}
    />
  );
}
