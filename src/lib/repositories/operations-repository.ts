import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  BREAKDOWN_METRICS_FIELDS,
  buildFactoryAnalytics,
  type FactoryAnalyticsData,
} from "@/lib/reports/analytics";
import {
  FIRESTORE_COLLECTIONS,
  type AuditLogDocument,
  type BreakdownDocument,
  type MechanicDocument,
  type NotificationDocument,
  type ProductionModuleDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
} from "@/types/firestore";

export async function getFactoryReportsData(filters?: {
  fromDate?: string;
  toDate?: string;
  moduleId?: string;
}): Promise<{
  analytics: FactoryAnalyticsData;
  modules: ProductionModuleDocument[];
}> {
  if (!isFirebaseAdminConfigured()) {
    return {
      analytics: buildFactoryAnalytics({ breakdowns: [], mechanics: [] }),
      modules: [],
    };
  }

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

  const modules = modSnap.docs.map((d) => ({
    ...(d.data() as ProductionModuleDocument),
    id: d.id,
  }));

  const analytics = buildFactoryAnalytics({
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
    fromDate: filters?.fromDate,
    toDate: filters?.toDate,
    moduleId: filters?.moduleId,
  });

  return { analytics, modules };
}

export async function getAuditLogs(limitCount = 200): Promise<AuditLogDocument[]> {
  if (!isFirebaseAdminConfigured()) return [];

  const db = getAdminDb();
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS)
    .orderBy("createdAt", "desc")
    .limit(limitCount)
    .get()
    .catch(() => db.collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS).get());

  return snap.docs
    .map((doc) => ({ ...(doc.data() as AuditLogDocument), id: doc.id }))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function getUserNotifications(
  uid: string
): Promise<NotificationDocument[]> {
  if (!isFirebaseAdminConfigured()) return [];

  const db = getAdminDb();
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS)
    .where("recipientId", "==", uid)
    .limit(100)
    .get()
    .catch(() => db.collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS).get());

  return snap.docs
    .map((doc) => ({ ...(doc.data() as NotificationDocument), id: doc.id }))
    .filter((n) => n.recipientId === uid)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
