import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSystemSettings } from "@/lib/repositories/settings-repository";
import {
  FIRESTORE_COLLECTIONS,
  type MachineDocument,
  type ProductionLineDocument,
  type ProductionModuleDocument,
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
  const settings = await getSystemSettings();

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [machinesSnap, modulesSnap, linesSnap] = await Promise.all([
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
  }

  return (
    <MachinesClient
      initialMachines={machines}
      modules={modules}
      lines={lines}
      machineTypes={settings.machineTypes}
    />
  );
}
