import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { FIRESTORE_COLLECTIONS, type AuditLogDocument } from "@/types/firestore";
import { AuditLogsClient } from "@/components/audit-logs/AuditLogsClient";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  await requireServerSession(["super_admin"]);

  let logs: AuditLogDocument[] = [];
  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS)
      .orderBy("createdAt", "desc")
      .limit(200)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS).get());

    logs = snap.docs
      .map((doc) => ({ ...(doc.data() as AuditLogDocument), id: doc.id }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  return <AuditLogsClient initialLogs={logs} />;
}
