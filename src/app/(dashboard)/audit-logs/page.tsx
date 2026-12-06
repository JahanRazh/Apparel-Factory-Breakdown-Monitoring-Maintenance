import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAuditLogs } from "@/lib/repositories/operations-repository";
import { AuditLogsClient } from "@/components/audit-logs/AuditLogsClient";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  await requireServerSession(["super_admin"]);
  const logs = await getAuditLogs(200);
  return <AuditLogsClient initialLogs={logs} />;
}
