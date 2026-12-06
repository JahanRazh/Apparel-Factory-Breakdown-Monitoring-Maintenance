import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import {
  adjustMechanicWorkload,
  runAutoRecommendForBreakdown,
} from "@/lib/assignments/assignment-service";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "@/lib/assignments/notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type AssignmentDocument,
  type BreakdownDocument,
  type MechanicDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
    "mechanic",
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
    const action = cleanString(body.action, 30);
    const reason = cleanString(body.reason, 400);

    if (action !== "accept" && action !== "reject" && action !== "approve") {
      return NextResponse.json(
        { error: "Invalid assignment response action." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const assignmentRef = db
      .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
      .doc(id);
    const assignmentSnap = await assignmentRef.get();
    if (!assignmentSnap.exists) {
      return NextResponse.json(
        { error: "Assignment record not found." },
        { status: 404 }
      );
    }

    const assignment = {
      ...(assignmentSnap.data() as AssignmentDocument),
      id: assignmentSnap.id,
    };

    const nowIso = new Date().toISOString();
    const ipAddress = getClientIp(request);

    // Supervisor / Manager approval of pending_approval recommendation
    if (action === "approve") {
      if (authResult.session.role === "mechanic") {
        return NextResponse.json(
          { error: "Mechanics cannot approve supervisor recommendations." },
          { status: 403 }
        );
      }
      if (assignment.status !== "pending_approval") {
        return NextResponse.json(
          { error: "Only pending_approval assignments can be approved." },
          { status: 400 }
        );
      }

      const mechSnap = await db
        .collection(FIRESTORE_COLLECTIONS.MECHANICS)
        .doc(assignment.mechanicId)
        .get();
      const mech = mechSnap.data() as MechanicDocument | undefined;
      if (
        !mech ||
        mech.employmentStatus !== "active" ||
        mech.availability !== "available"
      ) {
        return NextResponse.json(
          {
            error:
              "Recommended mechanic is no longer available. Please assign another eligible mechanic.",
          },
          { status: 400 }
        );
      }

      await assignmentRef.set(
        {
          status: "assigned",
          assignmentType: "supervisor_approved",
          assignedBy: authResult.session.uid,
          assignedByName: authResult.session.fullName,
          assignedAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await adjustMechanicWorkload(assignment.mechanicId, 1);

      await db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .doc(assignment.breakdownId)
        .set(
          {
            status: "assigned",
            assignedMechanicId: assignment.mechanicId,
            assignedMechanicName: assignment.mechanicName,
            assignedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );

      await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
        breakdownId: assignment.breakdownId,
        assignmentId: id,
        updatedBy: authResult.session.uid,
        updatedByName: authResult.session.fullName,
        previousStatus: "reported",
        newStatus: "assigned",
        remarks: `Supervisor approved recommendation for ${assignment.mechanicName}.`,
        timestamp: nowIso,
        createdAt: nowIso,
      });

      if (assignment.mechanicUserId) {
        await dispatchNotifications({
          recipientIds: [assignment.mechanicUserId],
          type: "mechanic_assigned",
          title: `New Job Assigned: ${assignment.breakdownRef}`,
          message: `You have been assigned to ${assignment.machineNumber} (${assignment.moduleName}).`,
          resourceType: "assignment",
          resourceId: id,
        });
      }

      await writeAuditLog({
        actorId: authResult.session.uid,
        actorEmail: authResult.session.email,
        actorRole: authResult.session.role,
        action: "ASSIGNMENT_APPROVED",
        resourceType: "assignment",
        resourceId: id,
        ipAddress,
      });

      return NextResponse.json(
        { assignment: { ...assignment, status: "assigned", updatedAt: nowIso } },
        { status: 200 }
      );
    }

    // Mechanic accept / reject
    if (
      authResult.session.role === "mechanic" &&
      assignment.mechanicUserId !== authResult.session.uid
    ) {
      return NextResponse.json(
        { error: "You can only respond to your own assigned jobs." },
        { status: 403 }
      );
    }

    if (assignment.status !== "assigned") {
      return NextResponse.json(
        { error: `Assignment is already ${assignment.status}.` },
        { status: 400 }
      );
    }

    if (action === "accept") {
      await assignmentRef.set(
        {
          status: "accepted",
          respondedAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .doc(assignment.breakdownId)
        .set(
          {
            status: "accepted",
            acceptedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );

      await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
        breakdownId: assignment.breakdownId,
        assignmentId: id,
        updatedBy: authResult.session.uid,
        updatedByName: authResult.session.fullName,
        previousStatus: "assigned",
        newStatus: "accepted",
        remarks: `${assignment.mechanicName} accepted the assignment.`,
        timestamp: nowIso,
        createdAt: nowIso,
      });

      const recipients = await getManagementRecipientIds(assignment.moduleId);
      await dispatchNotifications({
        recipientIds: recipients,
        type: "assignment_accepted",
        title: `Assignment Accepted: ${assignment.breakdownRef}`,
        message: `${assignment.mechanicName} accepted repair job for ${assignment.machineNumber}.`,
        resourceType: "assignment",
        resourceId: id,
      });

      await writeAuditLog({
        actorId: authResult.session.uid,
        actorEmail: authResult.session.email,
        actorRole: authResult.session.role,
        action: "ASSIGNMENT_ACCEPTED",
        resourceType: "assignment",
        resourceId: id,
        ipAddress,
      });

      return NextResponse.json(
        {
          assignment: {
            ...assignment,
            status: "accepted",
            respondedAt: nowIso,
            updatedAt: nowIso,
          },
        },
        { status: 200 }
      );
    }

    // Reject assignment
    if (!reason) {
      return NextResponse.json(
        { error: "Please provide a reason for rejecting this assignment." },
        { status: 400 }
      );
    }

    await assignmentRef.set(
      {
        status: "rejected",
        rejectionReason: reason,
        respondedAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await adjustMechanicWorkload(assignment.mechanicId, -1);

    const breakdownRef = db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(assignment.breakdownId);
    await breakdownRef.set(
      {
        status: "reported",
        assignedMechanicId: null,
        assignedMechanicName: null,
        isEscalated: true,
        escalationReason: `Rejected by ${assignment.mechanicName}: ${reason}`,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
      breakdownId: assignment.breakdownId,
      assignmentId: id,
      updatedBy: authResult.session.uid,
      updatedByName: authResult.session.fullName,
      previousStatus: "assigned",
      newStatus: "reported",
      remarks: `Assignment rejected by ${assignment.mechanicName}: ${reason}`,
      timestamp: nowIso,
      createdAt: nowIso,
    });

    const recipients = await getManagementRecipientIds(assignment.moduleId);
    await dispatchNotifications({
      recipientIds: recipients,
      type: "assignment_rejected",
      title: `Assignment Rejected: ${assignment.breakdownRef}`,
      message: `${assignment.mechanicName} rejected job (${reason}). Evaluating next eligible mechanic.`,
      resourceType: "assignment",
      resourceId: id,
    });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "ASSIGNMENT_REJECTED",
      resourceType: "assignment",
      resourceId: id,
      details: { reason },
      ipAddress,
    });

    // Attempt automatic fallback recommendation/reassignment
    const bSnap = await breakdownRef.get();
    if (bSnap.exists) {
      const bDoc = { ...(bSnap.data() as BreakdownDocument), id: bSnap.id };
      await runAutoRecommendForBreakdown({
        breakdown: bDoc,
        actor: authResult.session,
        ipAddress,
      });
    }

    return NextResponse.json(
      {
        assignment: {
          ...assignment,
          status: "rejected",
          rejectionReason: reason,
          respondedAt: nowIso,
          updatedAt: nowIso,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Assignment response failed:", error);
    return NextResponse.json(
      { error: "Unable to process assignment response." },
      { status: 500 }
    );
  }
}
