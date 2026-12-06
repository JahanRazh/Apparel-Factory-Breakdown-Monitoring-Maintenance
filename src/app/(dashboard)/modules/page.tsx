import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type MachineDocument,
  type ProductionLineDocument,
  type ProductionModuleDocument,
} from "@/types/firestore";
import type { UserProfile } from "@/types/auth";
import { ModulesClient } from "@/components/modules/ModulesClient";

export const dynamic = "force-dynamic";

export default async function ModulesPage() {
  await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
  ]);

  let modules: ProductionModuleDocument[] = [];
  let lines: ProductionLineDocument[] = [];
  let machines: MachineDocument[] = [];
  let supervisors: UserProfile[] = [];
  const openBreakdownsByModule: Record<string, number> = {};

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [modulesSnap, linesSnap, machinesSnap, usersSnap, breakdownsSnap] =
      await Promise.all([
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
        db.collection(FIRESTORE_COLLECTIONS.MACHINES).get(),
        db
          .collection(FIRESTORE_COLLECTIONS.USERS)
          .where("role", "==", "supervisor")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.USERS).get()),
        db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get(),
      ]);

    modules = modulesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    }));

    lines = linesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionLineDocument),
      id: doc.id,
    }));

    machines = machinesSnap.docs.map((doc) => ({
      ...(doc.data() as MachineDocument),
      id: doc.id,
    }));

    supervisors = usersSnap.docs
      .map((doc) => ({ ...(doc.data() as UserProfile), uid: doc.id }))
      .filter((u) => u.role === "supervisor" && u.isActive);

    breakdownsSnap.forEach((doc) => {
      const data = doc.data();
      const status = String(data.status || "").toLowerCase();
      if (
        status !== "machine_operational" &&
        status !== "closed" &&
        status !== "resolved"
      ) {
        const moduleId = String(data.moduleId || "");
        if (moduleId) {
          openBreakdownsByModule[moduleId] =
            (openBreakdownsByModule[moduleId] || 0) + 1;
        }
      }
    });
  }

  return (
    <ModulesClient
      initialModules={modules}
      initialLines={lines}
      machines={machines}
      supervisors={supervisors}
      openBreakdownsByModule={openBreakdownsByModule}
    />
  );
}
