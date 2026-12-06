import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSystemSettings } from "@/lib/repositories/settings-repository";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MechanicDocument,
} from "@/types/firestore";
import { RepairsClient } from "@/components/repairs/RepairsClient";

export const dynamic = "force-dynamic";

export default async function RepairsPage() {
  const session = await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
    "mechanic",
  ]);

  let breakdowns: BreakdownDocument[] = [];
  const settings = await getSystemSettings();

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [bSnap, mechSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .orderBy("reportedAt", "desc")
        .limit(100)
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get()),
      session.role === "mechanic"
        ? db
            .collection(FIRESTORE_COLLECTIONS.MECHANICS)
            .where("userId", "==", session.uid)
            .get()
        : Promise.resolve(null),
    ]);

    const mechanicIds = mechSnap
      ? mechSnap.docs.map((d) => (d.data() as MechanicDocument).id || d.id)
      : [];

    breakdowns = bSnap.docs
      .map((doc) => ({ ...(doc.data() as BreakdownDocument), id: doc.id }))
      .filter((b) => {
        if (session.role === "mechanic") {
          return Boolean(
            b.assignedMechanicId && mechanicIds.includes(b.assignedMechanicId)
          );
        }
        return true;
      });
  }

  return (
    <RepairsClient
      initialBreakdowns={breakdowns}
      requireSupervisorVerification={settings.requireSupervisorVerification}
    />
  );
}
