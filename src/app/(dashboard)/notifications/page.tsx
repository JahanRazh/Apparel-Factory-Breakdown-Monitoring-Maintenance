import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type NotificationDocument,
} from "@/types/firestore";
import { NotificationsClient } from "@/components/notifications/NotificationsClient";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const session = await requireServerSession();

  let notifications: NotificationDocument[] = [];

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS)
      .where("recipientId", "==", session.uid)
      .limit(100)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS).get());

    notifications = snap.docs
      .map((doc) => ({ ...(doc.data() as NotificationDocument), id: doc.id }))
      .filter((n) => n.recipientId === session.uid)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  return <NotificationsClient initialNotifications={notifications} />;
}
