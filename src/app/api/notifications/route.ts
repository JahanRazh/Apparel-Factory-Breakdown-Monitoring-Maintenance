import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString } from "@/lib/firebase/api-helpers";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "@/lib/assignments/notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type NotificationDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS)
      .where("recipientId", "==", authResult.session.uid)
      .limit(100)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS).get());

    const notifications: NotificationDocument[] = snap.docs
      .map((doc) => ({ ...(doc.data() as NotificationDocument), id: doc.id }))
      .filter((n) => n.recipientId === authResult.session.uid)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return NextResponse.json(
      { notifications, unreadCount },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { error: "Unable to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await verifyRequestSession();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const db = getAdminDb();
    const nowIso = new Date().toISOString();

    if (body.markAllRead === true) {
      const snap = await db
        .collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS)
        .where("recipientId", "==", authResult.session.uid)
        .where("isRead", "==", false)
        .get()
        .catch(() => null);

      if (snap && !snap.empty) {
        const batch = db.batch();
        snap.forEach((doc) => {
          batch.set(
            doc.ref,
            { isRead: true, readAt: nowIso },
            { merge: true }
          );
        });
        await batch.commit();
      }
      return NextResponse.json({ updated: true }, { status: 200 });
    }

    const id = cleanString(body.id, 120);
    if (!id) {
      return NextResponse.json(
        { error: "Notification ID is required." },
        { status: 400 }
      );
    }

    const ref = db.collection(FIRESTORE_COLLECTIONS.NOTIFICATIONS).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Notification not found." },
        { status: 404 }
      );
    }

    if (snap.data()?.recipientId !== authResult.session.uid) {
      return NextResponse.json(
        { error: "Cannot modify another user's notification." },
        { status: 403 }
      );
    }

    await ref.set({ isRead: true, readAt: nowIso }, { merge: true });
    return NextResponse.json({ updated: true }, { status: 200 });
  } catch (error) {
    console.error("Failed to update notification:", error);
    return NextResponse.json(
      { error: "Unable to update notification status." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const thresholdMinutes = Math.max(
      15,
      Math.round(Number(body.thresholdMinutes ?? 60))
    );

    const db = getAdminDb();
    const snap = await db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get();
    const nowMs = Date.now();
    let overdueCount = 0;

    for (const doc of snap.docs) {
      const b = { ...(doc.data() as BreakdownDocument), id: doc.id };
      if (b.status === "machine_operational") continue;
      const reportedMs = Date.parse(b.reportedAt);
      if (Number.isNaN(reportedMs)) continue;
      const elapsedMinutes = Math.round((nowMs - reportedMs) / 60000);
      if (elapsedMinutes >= thresholdMinutes) {
        overdueCount += 1;
        const recipients = await getManagementRecipientIds(b.moduleId);
        await dispatchNotifications({
          recipientIds: recipients,
          type: "breakdown_overdue",
          title: `Overdue Breakdown Alert: ${b.referenceNumber}`,
          message: `${b.machineNumber} (${b.moduleName}) has been open for ${elapsedMinutes} minutes (status: ${b.status}).`,
          resourceType: "breakdown",
          resourceId: b.id,
        });
      }
    }

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "OVERDUE_BREAKDOWNS_CHECKED",
      resourceType: "notification",
      resourceId: "overdue_scan",
      details: { thresholdMinutes, overdueCount },
    });

    return NextResponse.json({ overdueCount }, { status: 200 });
  } catch (error) {
    console.error("Failed to check overdue breakdowns:", error);
    return NextResponse.json(
      { error: "Unable to scan overdue breakdowns." },
      { status: 500 }
    );
  }
}
