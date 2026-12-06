import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type AssignmentDocument,
  type BreakdownDocument,
} from "@/types/firestore";
import { AssignmentsClient } from "@/components/assignments/AssignmentsClient";

export const dynamic = "force-dynamic";

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ breakdownId?: string }>;
}) {
  await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
    "mechanic",
  ]);

  const resolvedParams = await searchParams;
  let assignments: AssignmentDocument[] = [];
  let openBreakdowns: BreakdownDocument[] = [];

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [assignmentsSnap, breakdownsSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
        .orderBy("createdAt", "desc")
        .limit(100)
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS).get()),
      db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .orderBy("reportedAt", "desc")
        .limit(100)
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get()),
    ]);

    assignments = assignmentsSnap.docs.map((doc) => ({
      ...(doc.data() as AssignmentDocument),
      id: doc.id,
    }));

    openBreakdowns = breakdownsSnap.docs
      .map((doc) => ({ ...(doc.data() as BreakdownDocument), id: doc.id }))
      .filter((b) => b.status !== "machine_operational");
  }

  return (
    <AssignmentsClient
      initialAssignments={assignments}
      openBreakdowns={openBreakdowns}
      initialSelectedBreakdownId={resolvedParams.breakdownId}
    />
  );
}
