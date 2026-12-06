import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import { adjustMechanicWorkload } from "@/lib/assignments/assignment-service";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "@/lib/assignments/notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type BreakdownStatus,
  type MechanicDocument,
  type SystemSettingsDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

const VALID_REPAIR_STATUSES: BreakdownStatus[] = [
  "on_the_way",
  "arrived",
  "repairing",
  "waiting_for_spare_parts",
  "repair_completed",
  "supervisor_verification",
  "machine_operational",
];

function isValidRepairStatus(val: unknown): val is BreakdownStatus {
  return (
    typeof val === "string" &&
    VALID_REPAIR_STATUSES.includes(val as BreakdownStatus)
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ breakdownId: string }> }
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
    const { breakdownId } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const db = getAdminDb();

    const breakdownRef = db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(breakdownId);
    const snap = await breakdownRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Breakdown incident not found." },
        { status: 404 }
      );
    }

    const existing = { ...(snap.data() as BreakdownDocument), id: snap.id };
    if (existing.status === "machine_operational") {
      return NextResponse.json(
        { error: "This repair is already verified and closed." },
        { status: 400 }
      );
    }

    const isMechanic = authResult.session.role === "mechanic";
    let assignedMechanic: MechanicDocument | null = null;
    if (existing.assignedMechanicId) {
      const mSnap = await db
        .collection(FIRESTORE_COLLECTIONS.MECHANICS)
        .doc(existing.assignedMechanicId)
        .get();
      if (mSnap.exists) {
        assignedMechanic = {
          ...(mSnap.data() as MechanicDocument),
          id: mSnap.id,
        };
      }
    }

    if (isMechanic) {
      if (!assignedMechanic || assignedMechanic.userId !== authResult.session.uid) {
        return NextResponse.json(
          { error: "You can only update repairs assigned to you." },
          { status: 403 }
        );
      }
    }

    const settingsSnap = await db
      .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
      .doc("default")
      .get();
    const requireVerification =
      (settingsSnap.data() as Partial<SystemSettingsDocument> | undefined)
        ?.requireSupervisorVerification ?? true;

    const requestedStatus = body.newStatus;
    if (
      requestedStatus !== undefined &&
      !isValidRepairStatus(requestedStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid repair status requested." },
        { status: 400 }
      );
    }

    if (isMechanic && requestedStatus === "machine_operational" && requireVerification) {
      return NextResponse.json(
        {
          error:
            "Supervisor verification is required before marking the machine operational.",
        },
        { status: 403 }
      );
    }

    if (
      isMechanic &&
      (requestedStatus === "supervisor_verification" ||
        requestedStatus === "machine_operational") &&
      existing.status !== "repair_completed" &&
      requestedStatus === "machine_operational"
    ) {
      return NextResponse.json(
        { error: "Complete the repair before closing the incident." },
        { status: 400 }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const remarks = cleanString(body.remarks, 500);

    const problemDiagnosis =
      body.problemDiagnosis !== undefined
        ? cleanString(body.problemDiagnosis, 800)
        : existing.problemDiagnosis ?? null;
    const repairActions =
      body.repairActions !== undefined
        ? cleanString(body.repairActions, 800)
        : existing.repairActions ?? null;
    const partsUsed =
      body.partsUsed !== undefined
        ? cleanString(body.partsUsed, 500)
        : existing.partsUsed ?? null;
    const repairRemarks =
      body.repairRemarks !== undefined
        ? cleanString(body.repairRemarks, 500)
        : existing.repairRemarks ?? null;
    const completionNotes =
      body.completionNotes !== undefined
        ? cleanString(body.completionNotes, 800)
        : existing.completionNotes ?? null;

    let finalStatus: BreakdownStatus =
      requestedStatus || existing.status;

    // If mechanic submits repair_completed and supervisor verification is required,
    // advance straight to supervisor_verification after logging repair_completed
    const autoMoveToVerification =
      finalStatus === "repair_completed" && requireVerification;
    if (autoMoveToVerification) {
      finalStatus = "supervisor_verification";
    } else if (finalStatus === "repair_completed" && !requireVerification) {
      finalStatus = "machine_operational";
    }

    const updates: Partial<BreakdownDocument> = {
      status: finalStatus,
      problemDiagnosis,
      repairActions,
      partsUsed,
      repairRemarks,
      completionNotes,
      updatedAt: nowIso,
    };

    // Accumulate waiting-for-spare-parts duration when leaving waiting_for_spare_parts
    if (
      existing.status === "waiting_for_spare_parts" &&
      finalStatus !== "waiting_for_spare_parts" &&
      existing.waitingPartsStartedAt
    ) {
      const startMs = Date.parse(existing.waitingPartsStartedAt);
      if (!Number.isNaN(startMs) && nowMs >= startMs) {
        const addedMinutes = (nowMs - startMs) / 60000;
        updates.waitingPartsTotalMinutes =
          Math.round(
            ((existing.waitingPartsTotalMinutes || 0) + addedMinutes) * 10
          ) / 10;
      }
      updates.waitingPartsStartedAt = null;
    }

    // Milestone timestamps
    if (finalStatus === "on_the_way" && !existing.onTheWayAt) {
      updates.onTheWayAt = nowIso;
    }
    if (finalStatus === "arrived" && !existing.arrivedAt) {
      updates.arrivedAt = nowIso;
    }
    if (finalStatus === "repairing") {
      if (!existing.repairStartedAt) {
        updates.repairStartedAt = nowIso;
      }
      await db
        .collection(FIRESTORE_COLLECTIONS.MACHINES)
        .doc(existing.machineId)
        .set({ status: "under_maintenance", updatedAt: nowIso }, { merge: true });

      if (existing.status !== "repairing") {
        const recipients = await getManagementRecipientIds(existing.moduleId);
        await dispatchNotifications({
          recipientIds: recipients,
          type: "repair_started",
          title: `Repair Started: ${existing.referenceNumber}`,
          message: `${existing.assignedMechanicName || authResult.session.fullName} started repairing ${existing.machineNumber}.`,
          resourceType: "breakdown",
          resourceId: existing.id,
        });
      }
    }

    if (
      finalStatus === "waiting_for_spare_parts" &&
      existing.status !== "waiting_for_spare_parts"
    ) {
      updates.waitingPartsStartedAt = nowIso;
    }

    if (
      (requestedStatus === "repair_completed" ||
        finalStatus === "supervisor_verification" ||
        finalStatus === "machine_operational") &&
      !existing.repairCompletedAt
    ) {
      updates.repairCompletedAt = nowIso;
    }

    if (finalStatus === "supervisor_verification") {
      const recipients = await getManagementRecipientIds(existing.moduleId);
      await dispatchNotifications({
        recipientIds: recipients,
        type: "supervisor_verification_required",
        title: `Verification Required: ${existing.referenceNumber}`,
        message: `${existing.assignedMechanicName || authResult.session.fullName} completed repair on ${existing.machineNumber}. Please verify.`,
        resourceType: "breakdown",
        resourceId: existing.id,
      });
    }

    if (finalStatus === "machine_operational") {
      updates.verifiedAt = nowIso;
      updates.verifiedBy = authResult.session.uid;
      updates.verifiedByName = authResult.session.fullName;
      updates.operationalAt = nowIso;

      // Return machine to operational status
      await db
        .collection(FIRESTORE_COLLECTIONS.MACHINES)
        .doc(existing.machineId)
        .set({ status: "operational", updatedAt: nowIso }, { merge: true });

      // Mark active assignment completed and release mechanic workload
      if (existing.activeAssignmentId) {
        await db
          .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
          .doc(existing.activeAssignmentId)
          .set({ status: "completed", updatedAt: nowIso }, { merge: true });
      }
      if (existing.assignedMechanicId) {
        await adjustMechanicWorkload(existing.assignedMechanicId, -1);
      }

      const recipients = await getManagementRecipientIds(existing.moduleId);
      if (assignedMechanic?.userId) recipients.push(assignedMechanic.userId);
      await dispatchNotifications({
        recipientIds: recipients,
        type: "repair_completed",
        title: `Machine Operational: ${existing.referenceNumber}`,
        message: `${existing.machineNumber} verified operational by ${authResult.session.fullName}.`,
        resourceType: "breakdown",
        resourceId: existing.id,
      });
    }

    await breakdownRef.set(updates, { merge: true });

    // Record repair_logs entry whenever status changes or details are logged
    if (requestedStatus && requestedStatus !== existing.status) {
      await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
        breakdownId: existing.id,
        assignmentId: existing.activeAssignmentId || null,
        updatedBy: authResult.session.uid,
        updatedByName: authResult.session.fullName,
        previousStatus: existing.status,
        newStatus: requestedStatus,
        remarks:
          remarks ||
          completionNotes ||
          repairActions ||
          `Status updated to ${requestedStatus}`,
        timestamp: nowIso,
        createdAt: nowIso,
      });

      if (autoMoveToVerification) {
        await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
          breakdownId: existing.id,
          assignmentId: existing.activeAssignmentId || null,
          updatedBy: authResult.session.uid,
          updatedByName: authResult.session.fullName,
          previousStatus: "repair_completed",
          newStatus: "supervisor_verification",
          remarks: "Routed for supervisor completion verification.",
          timestamp: nowIso,
          createdAt: nowIso,
        });
      }
    } else if (remarks || problemDiagnosis || repairActions || partsUsed) {
      await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
        breakdownId: existing.id,
        assignmentId: existing.activeAssignmentId || null,
        updatedBy: authResult.session.uid,
        updatedByName: authResult.session.fullName,
        previousStatus: existing.status,
        newStatus: existing.status,
        remarks: remarks || "Updated repair diagnosis and activity notes.",
        timestamp: nowIso,
        createdAt: nowIso,
      });
    }

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action:
        finalStatus === "machine_operational"
          ? "REPAIR_VERIFIED_OPERATIONAL"
          : "REPAIR_PROGRESS_UPDATED",
      resourceType: "breakdown",
      resourceId: existing.id,
      details: {
        referenceNumber: existing.referenceNumber,
        previousStatus: existing.status,
        newStatus: finalStatus,
      },
      ipAddress: getClientIp(request),
    });

    const refreshedSnap = await breakdownRef.get();
    return NextResponse.json(
      {
        breakdown: {
          ...(refreshedSnap.data() as BreakdownDocument),
          id: breakdownRef.id,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Repair update failed:", error);
    return NextResponse.json(
      { error: "Unable to update repair tracking record." },
      { status: 500 }
    );
  }
}
