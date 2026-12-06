import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSystemSettings } from "@/lib/repositories/settings-repository";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
} from "@/types/firestore";
import { SparePartsClient } from "@/components/spare-parts/SparePartsClient";

export const dynamic = "force-dynamic";

export default async function SparePartsPage() {
  const session = await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "mechanic",
  ]);

  let parts: SparePartDocument[] = [];
  let requests: SparePartRequestDocument[] = [];
  let openBreakdowns: BreakdownDocument[] = [];
  const settings = await getSystemSettings();

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [partsSnap, reqSnap, breakdownsSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS)
        .orderBy("partCode", "asc")
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).get()),
      db
        .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS)
        .orderBy("createdAt", "desc")
        .limit(100)
        .get()
        .catch(() =>
          db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS).get()
        ),
      db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get(),
    ]);

    parts = partsSnap.docs.map((doc) => ({
      ...(doc.data() as SparePartDocument),
      id: doc.id,
    }));

    requests = reqSnap.docs
      .map((doc) => ({
        ...(doc.data() as SparePartRequestDocument),
        id: doc.id,
      }))
      .filter((r) =>
        session.role === "mechanic" ? r.requestedBy === session.uid : true
      );

    openBreakdowns = breakdownsSnap.docs
      .map((doc) => ({ ...(doc.data() as BreakdownDocument), id: doc.id }))
      .filter((b) => b.status !== "machine_operational");
  }

  return (
    <SparePartsClient
      initialParts={parts}
      initialRequests={requests}
      openBreakdowns={openBreakdowns}
      machineTypes={settings.machineTypes}
    />
  );
}
