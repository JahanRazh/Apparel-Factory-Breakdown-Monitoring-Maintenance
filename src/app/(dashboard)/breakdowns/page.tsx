import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MachineDocument,
  type ProductionLineDocument,
  type ProductionModuleDocument,
} from "@/types/firestore";
import { BreakdownsClient } from "@/components/breakdowns/BreakdownsClient";

export const dynamic = "force-dynamic";

export default async function BreakdownsPage() {
  await requireServerSession();

  let breakdowns: BreakdownDocument[] = [];
  let modules: ProductionModuleDocument[] = [];
  let lines: ProductionLineDocument[] = [];
  let machines: MachineDocument[] = [];

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [breakdownsSnap, modulesSnap, linesSnap, machinesSnap] =
      await Promise.all([
        db
          .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
          .orderBy("reportedAt", "desc")
          .limit(100)
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get()),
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
      ]);

    breakdowns = breakdownsSnap.docs.map((doc) => ({
      ...(doc.data() as BreakdownDocument),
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
    machines = machinesSnap.docs.map((doc) => ({
      ...(doc.data() as MachineDocument),
      id: doc.id,
    }));
  }

  return (
    <BreakdownsClient
      initialBreakdowns={breakdowns}
      modules={modules}
      lines={lines}
      machines={machines}
    />
  );
}
