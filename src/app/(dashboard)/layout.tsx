import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireServerSession();

  return <AppShell session={session}>{children}</AppShell>;
}
