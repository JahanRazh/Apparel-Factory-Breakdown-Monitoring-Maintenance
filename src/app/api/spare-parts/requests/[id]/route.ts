import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import { dispatchNotifications } from "@/lib/assignments/notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
  type SparePartStockMovement,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const action = cleanString(body.action, 20);
    const reviewRemarks = cleanString(body.reviewRemarks, 300);

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { error: "Invalid review action. Must be approve or reject." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const reqRef = db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS)
      .doc(id);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) {
      return NextResponse.json(
        { error: "Spare part request not found." },
        { status: 404 }
      );
    }

    const reqDoc = {
      ...(reqSnap.data() as SparePartRequestDocument),
      id: reqSnap.id,
    };

    if (reqDoc.status !== "pending") {
      return NextResponse.json(
        { error: `Request has already been ${reqDoc.status}.` },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const ipAddress = getClientIp(request);

    if (action === "approve") {
      const partRef = db
        .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS)
        .doc(reqDoc.partId);
      const partSnap = await partRef.get();
      if (!partSnap.exists) {
        return NextResponse.json(
          { error: "Referenced spare part no longer exists." },
          { status: 404 }
        );
      }

      const part = { ...(partSnap.data() as SparePartDocument), id: partSnap.id };
      if (part.stockQuantity < reqDoc.quantity) {
        return NextResponse.json(
          {
            error: `Insufficient stock (${part.stockQuantity} ${part.unit} available, ${reqDoc.quantity} requested).`,
          },
          { status: 400 }
        );
      }

      const nextStock = part.stockQuantity - reqDoc.quantity;
      const movement: SparePartStockMovement = {
        id: `${part.id}-req-${Date.now()}`,
        type: "repair_usage",
        quantityDelta: -reqDoc.quantity,
        previousStock: part.stockQuantity,
        newStock: nextStock,
        remarks: `Issued for ${reqDoc.breakdownRef} (${reqDoc.machineNumber})`,
        actorId: authResult.session.uid,
        actorName: authResult.session.fullName,
        breakdownRef: reqDoc.breakdownRef,
        timestamp: nowIso,
      };

      await partRef.set(
        {
          stockQuantity: nextStock,
          stockMovements: [movement, ...(part.stockMovements || [])].slice(
            0,
            50
          ),
          updatedAt: nowIso,
        },
        { merge: true }
      );

      // Append issued part to breakdown.partsUsed
      const breakdownRef = db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .doc(reqDoc.breakdownId);
      const bSnap = await breakdownRef.get();
      if (bSnap.exists) {
        const bData = bSnap.data() as BreakdownDocument;
        const entry = `${part.partName} (${reqDoc.quantity} ${part.unit})`;
        const nextPartsUsed = bData.partsUsed
          ? `${bData.partsUsed}, ${entry}`
          : entry;
        await breakdownRef.set(
          { partsUsed: nextPartsUsed, updatedAt: nowIso },
          { merge: true }
        );
      }
    }

    const nextStatus = action === "approve" ? "approved" : "rejected";
    await reqRef.set(
      {
        status: nextStatus,
        reviewedBy: authResult.session.uid,
        reviewedByName: authResult.session.fullName,
        reviewedAt: nowIso,
        reviewRemarks,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await dispatchNotifications({
      recipientIds: [reqDoc.requestedBy],
      type:
        action === "approve" ? "spare_part_approved" : "spare_part_rejected",
      title: `Spare Part Request ${action === "approve" ? "Approved" : "Rejected"}`,
      message: `${reqDoc.quantity} ${reqDoc.unit} of ${reqDoc.partName} for ${reqDoc.breakdownRef}${reviewRemarks ? ` — ${reviewRemarks}` : ""}`,
      resourceType: "spare_parts_request",
      resourceId: id,
    });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action:
        action === "approve"
          ? "SPARE_PART_REQUEST_APPROVED"
          : "SPARE_PART_REQUEST_REJECTED",
      resourceType: "spare_parts_request",
      resourceId: id,
      details: {
        partCode: reqDoc.partCode,
        quantity: reqDoc.quantity,
        breakdownRef: reqDoc.breakdownRef,
      },
      ipAddress,
    });

    return NextResponse.json(
      {
        request: {
          ...reqDoc,
          status: nextStatus,
          reviewedBy: authResult.session.uid,
          reviewedByName: authResult.session.fullName,
          reviewedAt: nowIso,
          reviewRemarks,
          updatedAt: nowIso,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to review spare part request:", error);
    return NextResponse.json(
      { error: "Unable to process spare part request." },
      { status: 500 }
    );
  }
}
