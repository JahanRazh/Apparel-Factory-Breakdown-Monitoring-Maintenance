import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  BREAKDOWN_METRICS_FIELDS,
  buildFactoryAnalytics,
} from "@/lib/reports/analytics";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MechanicDocument,
  type ProductionModuleDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
} from "@/types/firestore";
import { ReportsClient } from "@/components/reports/ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
  ]);

  let modules: ProductionModuleDocument[] = [];
  let initialAnalytics = buildFactoryAnalytics({
    breakdowns: [],
    mechanics: [],
  });

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [bSnap, mechSnap, modSnap, partsSnap, reqSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .select(...BREAKDOWN_METRICS_FIELDS)
        .get(),
      db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get(),
      db
        .collection(FIRESTORE_COLLECTIONS.MODULES)
        .orderBy("code", "asc")
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.MODULES).get()),
      db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).get(),
      db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS).get(),
    ]);

    modules = modSnap.docs.map((d) => ({
      ...(d.data() as ProductionModuleDocument),
      id: d.id,
    }));

    initialAnalytics = buildFactoryAnalytics({
      breakdowns: bSnap.docs.map((d) => ({
        ...(d.data() as BreakdownDocument),
        id: d.id,
      })),
      mechanics: mechSnap.docs.map((d) => ({
        ...(d.data() as MechanicDocument),
        id: d.id,
      })),
      spareParts: partsSnap.docs.map((d) => ({
        ...(d.data() as SparePartDocument),
        id: d.id,
      })),
      sparePartRequests: reqSnap.docs.map((d) => ({
        ...(d.data() as SparePartRequestDocument),
        id: d.id,
      })),
    });
  }

  return (
    <ReportsClient initialAnalytics={initialAnalytics} modules={modules} />
  );
}
