import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getDashboardSummary } from "@/lib/firebase/dashboard-server";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requireServerSession();
  const initialSummary = await getDashboardSummary();

  return <DashboardOverview initialSummary={initialSummary} />;
}
