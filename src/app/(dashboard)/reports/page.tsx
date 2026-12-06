import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getFactoryReportsData } from "@/lib/repositories/operations-repository";
import { ReportsClient } from "@/components/reports/ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireServerSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
  ]);

  const { analytics, modules } = await getFactoryReportsData();

  return <ReportsClient initialAnalytics={analytics} modules={modules} />;
}
