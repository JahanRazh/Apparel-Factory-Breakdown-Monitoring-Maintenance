import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_MACHINE_TYPES } from "@/lib/constants/machines";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
  type SystemSettingsDocument,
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
  let machineTypes = DEFAULT_MACHINE_TYPES;

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [partsSnap, reqSnap, breakdownsSnap, settingsSnap] =
      await Promise.all([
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
        db
          .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
          .doc("default")
          .get(),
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
    <SparePartsClient
      initialParts={parts}
      initialRequests={requests}
      openBreakdowns={openBreakdowns}
      machineTypes={machineTypes}
    />
  );
}
