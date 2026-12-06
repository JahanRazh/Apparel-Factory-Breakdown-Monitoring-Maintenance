import { getAdminDb } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type NotificationDocument,
} from "@/types/firestore";

export async function dispatchNotifications(params: {
  recipientIds: string[];
  type: NotificationDocument["type"];
  title: string;
  message: string;
  resourceType: string;
  resourceId: string;
}): Promise<void> {
  const uniqueIds = Array.from(
    new Set(params.recipientIds.filter((id) => Boolean(id && id.trim())))
  );
  if (uniqueIds.length === 0) return;

  try {
    const db = getAdminDb();
    const now = new Date().toISOString();
    const batch = db.batch();

    for (const recipientId of uniqueIds) {
      const ref = db.collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS).doc();
      const doc: NotificationDocument = {
        recipientId,
        type: params.type,
        title: params.title,
        message: params.message,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        isRead: false,
        readAt: null,
        createdAt: now,
      };
      batch.set(ref, doc);
    }

    await batch.commit();
  } catch (err) {
    console.error("Failed to dispatch notifications:", err);
  }
}

export async function getManagementRecipientIds(
  moduleId?: string
): Promise<string[]> {
  try {
    const db = getAdminDb();
    const [usersSnap, moduleSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.USERS)
        .where("isActive", "==", true)
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.USERS).get()),
      moduleId
        ? db.collection(FIRESTORE_COLLECTIONS.MODULES).doc(moduleId).get()
        : Promise.resolve(null),
    ]);

    const ids: string[] = [];
    usersSnap.forEach((doc) => {
      const data = doc.data();
      if (!data.isActive) return;
      if (
        data.role === "super_admin" ||
        data.role === "maintenance_manager"
      ) {
        ids.push(doc.id);
      }
    });

    if (moduleSnap && moduleSnap.exists) {
      const supIds = moduleSnap.data()?.supervisorIds;
      if (Array.isArray(supIds)) {
        for (const sid of supIds) {
          if (typeof sid === "string") ids.push(sid);
        }
      }
    }

    return Array.from(new Set(ids));
  } catch {
    return [];
  }
}
