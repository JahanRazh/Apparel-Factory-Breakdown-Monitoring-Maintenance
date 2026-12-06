import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getUserNotifications } from "@/lib/repositories/operations-repository";
import { NotificationsClient } from "@/components/notifications/NotificationsClient";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const session = await requireServerSession();
  const notifications = await getUserNotifications(session.uid);
  return <NotificationsClient initialNotifications={notifications} />;
}
