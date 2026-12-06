import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "@/lib/assignments/notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "mechanic",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS)
      .orderBy("createdAt", "desc")
      .limit(100)
      .get()
      .catch(() =>
        db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS).get()
      );

    const requests: SparePartRequestDocument[] = [];
    snap.forEach((doc) => {
      const data = { ...(doc.data() as SparePartRequestDocument), id: doc.id };
      if (
        authResult.session.role === "mechanic" &&
        data.requestedBy !== authResult.session.uid
      ) {
        return;
      }
      requests.push(data);
    });

    return NextResponse.json({ requests }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch spare part requests:", error);
    return NextResponse.json(
      { error: "Unable to load spare part requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "mechanic",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const partId = cleanString(body.partId, 100);
    const breakdownId = cleanString(body.breakdownId, 100);
    const quantity = Math.max(1, Math.round(Number(body.quantity ?? 1)));
    const remarks = cleanString(body.remarks, 400);

    if (!partId || !breakdownId || quantity <= 0) {
      return NextResponse.json(
        { error: "Spare part, breakdown incident, and quantity are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const [partSnap, breakdownSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).doc(partId).get(),
      db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).doc(breakdownId).get(),
    ]);

    if (!partSnap.exists || !breakdownSnap.exists) {
      return NextResponse.json(
        { error: "Selected spare part or breakdown incident not found." },
        { status: 404 }
      );
    }

    const part = { ...(partSnap.data() as SparePartDocument), id: partSnap.id };
    const breakdown = {
      ...(breakdownSnap.data() as BreakdownDocument),
      id: breakdownSnap.id,
    };

    const nowIso = new Date().toISOString();
    const docRef = db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS)
      .doc();

    const requestDoc: SparePartRequestDocument = {
      id: docRef.id,
      partId: part.id,
      partCode: part.partCode,
      partName: part.partName,
      unit: part.unit,
      quantity,
      breakdownId: breakdown.id,
      breakdownRef: breakdown.referenceNumber,
      machineNumber: breakdown.machineNumber,
      requestedBy: authResult.session.uid,
      requestedByName: authResult.session.fullName,
      remarks,
      status: "pending",
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      reviewRemarks: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await docRef.set(requestDoc);

    const recipients = await getManagementRecipientIds(breakdown.moduleId);
    await dispatchNotifications({
      recipientIds: recipients,
      type: "spare_part_requested",
      title: `Spare Part Requested: ${part.partName}`,
      message: `${authResult.session.fullName} requested ${quantity} ${part.unit} for ${breakdown.referenceNumber} (${breakdown.machineNumber}).`,
      resourceType: "spare_parts_request",
      resourceId: docRef.id,
    });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "SPARE_PART_REQUESTED",
      resourceType: "spare_parts_request",
      resourceId: docRef.id,
      details: {
        partCode: part.partCode,
        quantity,
        breakdownRef: breakdown.referenceNumber,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ request: requestDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create spare part request:", error);
    return NextResponse.json(
      { error: "Unable to submit spare part request." },
      { status: 500 }
    );
  }
}
