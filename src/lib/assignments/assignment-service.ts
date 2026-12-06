import { getAdminDb } from "@/lib/firebase/admin";
import { writeAuditLog } from "@/lib/firebase/auth-server";
import {
  rankMechanicsForBreakdown,
  type AssignmentWeights,
  type MechanicRecommendation,
} from "./scoring";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "./notifications-server";
import {
  FIRESTORE_COLLECTIONS,
  type AssignmentDocument,
  type AssignmentMode,
  type AssignmentScoreBreakdown,
  type BreakdownDocument,
  type MechanicDocument,
  type ProductionModuleDocument,
  type SystemSettingsDocument,
} from "@/types/firestore";
import type { UserRole } from "@/types/auth";

export interface AssignmentContext {
  settings: {
    assignmentMode: AssignmentMode;
    autoAssignmentEnabled: boolean;
    assignmentTimeoutMinutes: number;
    weights: AssignmentWeights;
  };
  mechanics: MechanicDocument[];
  modules: ProductionModuleDocument[];
}

export async function loadAssignmentContext(): Promise<AssignmentContext> {
  const db = getAdminDb();
  const [settingsSnap, mechanicsSnap, modulesSnap] = await Promise.all([
    db.collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS).doc("default").get(),
    db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get(),
    db.collection(FIRESTORE_COLLECTIONS.MODULES).get(),
  ]);

  const rawSettings = (settingsSnap.data() ||
    {}) as Partial<SystemSettingsDocument>;
  const autoEnabled = rawSettings.autoAssignmentEnabled ?? true;
  const assignmentMode: AssignmentMode =
    rawSettings.assignmentMode || (autoEnabled ? "automatic" : "manual");

  return {
    settings: {
      assignmentMode,
      autoAssignmentEnabled: autoEnabled,
      assignmentTimeoutMinutes: rawSettings.assignmentTimeoutMinutes ?? 10,
      weights: rawSettings.assignmentWeights || {
        skillMatch: 40,
        availability: 25,
        proximity: 20,
        workload: 15,
      },
    },
    mechanics: mechanicsSnap.docs.map((doc) => ({
      ...(doc.data() as MechanicDocument),
      id: doc.id,
    })),
    modules: modulesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    })),
  };
}

export async function getExcludedMechanicIdsForBreakdown(
  breakdownId: string
): Promise<string[]> {
  const db = getAdminDb();
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
    .where("breakdownId", "==", breakdownId)
    .get();

  const excluded = new Set<string>();
  snap.forEach((doc) => {
    const data = doc.data() as Partial<AssignmentDocument>;
    if (
      (data.status === "rejected" || data.status === "timed_out") &&
      data.mechanicId
    ) {
      excluded.add(data.mechanicId);
    }
  });
  return Array.from(excluded);
}

export async function adjustMechanicWorkload(
  mechanicId: string,
  delta: number
): Promise<void> {
  const db = getAdminDb();
  const ref = db.collection(FIRESTORE_COLLECTIONS.MECHANICS).doc(mechanicId);
  const snap = await ref.get();
  if (!snap.exists) return;

  const mech = snap.data() as MechanicDocument;
  const nextWorkload = Math.max(0, (mech.currentWorkload || 0) + delta);
  let nextAvailability = mech.availability;

  if (mech.employmentStatus === "active") {
    if (delta > 0 && mech.availability === "available") {
      nextAvailability = "busy";
    } else if (delta < 0 && nextWorkload === 0 && mech.availability === "busy") {
      nextAvailability = "available";
    }
  }

  await ref.set(
    {
      currentWorkload: nextWorkload,
      availability: nextAvailability,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function createOrDispatchAssignment(params: {
  breakdown: BreakdownDocument;
  recommendation: MechanicRecommendation;
  assignmentType: AssignmentDocument["assignmentType"];
  pendingApprovalOnly?: boolean;
  actor: { uid: string; email: string; role: UserRole; fullName: string };
  timeoutMinutes: number;
  ipAddress?: string;
}): Promise<AssignmentDocument> {
  const {
    breakdown,
    recommendation,
    assignmentType,
    pendingApprovalOnly = false,
    actor,
    timeoutMinutes,
    ipAddress,
  } = params;

  const { mechanic, suitabilityScore, scoreBreakdown } = recommendation;

  if (
    !recommendation.eligible ||
    mechanic.employmentStatus !== "active" ||
    mechanic.availability !== "available"
  ) {
    throw new Error(
      `Mechanic ${mechanic.fullName} is not eligible (${recommendation.ineligibleReason || mechanic.availability}).`
    );
  }

  const db = getAdminDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(
    nowMs + Math.max(1, timeoutMinutes) * 60 * 1000
  ).toISOString();

  // If breakdown already has an active assignment, mark it reassigned
  if (breakdown.activeAssignmentId) {
    const prevRef = db
      .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
      .doc(breakdown.activeAssignmentId);
    const prevSnap = await prevRef.get();
    if (prevSnap.exists) {
      const prev = prevSnap.data() as AssignmentDocument;
      if (
        prev.status === "assigned" ||
        prev.status === "accepted" ||
        prev.status === "pending_approval"
      ) {
        await prevRef.set(
          { status: "reassigned", updatedAt: nowIso },
          { merge: true }
        );
        if (prev.status === "assigned" || prev.status === "accepted") {
          await adjustMechanicWorkload(prev.mechanicId, -1);
        }
      }
    }
  }

  const assignmentRef = db.collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS).doc();
  const status: AssignmentDocument["status"] = pendingApprovalOnly
    ? "pending_approval"
    : "assigned";

  const assignmentDoc: AssignmentDocument = {
    id: assignmentRef.id,
    breakdownId: breakdown.id,
    breakdownRef: breakdown.referenceNumber,
    machineId: breakdown.machineId,
    machineNumber: breakdown.machineNumber,
    machineType: breakdown.machineType,
    moduleId: breakdown.moduleId,
    moduleName: breakdown.moduleName,
    mechanicId: mechanic.id,
    mechanicCode: mechanic.mechanicCode,
    mechanicName: mechanic.fullName,
    mechanicUserId: mechanic.userId || null,
    assignmentType,
    status,
    suitabilityScore,
    scoreBreakdown: scoreBreakdown as AssignmentScoreBreakdown,
    assignedBy: actor.uid,
    assignedByName: actor.fullName,
    assignedAt: nowIso,
    expiresAt,
    respondedAt: null,
    rejectionReason: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await assignmentRef.set(assignmentDoc);

  if (!pendingApprovalOnly) {
    await adjustMechanicWorkload(mechanic.id, 1);

    await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(breakdown.id)
      .set(
        {
          status: "assigned",
          activeAssignmentId: assignmentRef.id,
          assignedMechanicId: mechanic.id,
          assignedMechanicName: mechanic.fullName,
          assignedAt: nowIso,
          isEscalated: false,
          escalationReason: null,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
      breakdownId: breakdown.id,
      assignmentId: assignmentRef.id,
      updatedBy: actor.uid,
      updatedByName: actor.fullName,
      previousStatus: breakdown.status,
      newStatus: "assigned",
      remarks: `Assigned to ${mechanic.fullName} (${mechanic.mechanicCode}) — Suitability ${suitabilityScore}%`,
      timestamp: nowIso,
      createdAt: nowIso,
    });

    const recipients = await getManagementRecipientIds(breakdown.moduleId);
    if (mechanic.userId) recipients.push(mechanic.userId);

    await dispatchNotifications({
      recipientIds: recipients,
      type: "mechanic_assigned",
      title: `Mechanic Assigned: ${breakdown.referenceNumber}`,
      message: `${mechanic.fullName} (${suitabilityScore}% match) assigned to ${breakdown.machineNumber} (${breakdown.moduleName}).`,
      resourceType: "assignment",
      resourceId: assignmentRef.id,
    });
  } else {
    await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(breakdown.id)
      .set(
        {
          activeAssignmentId: assignmentRef.id,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    const recipients = await getManagementRecipientIds(breakdown.moduleId);
    await dispatchNotifications({
      recipientIds: recipients,
      type: "mechanic_assigned",
      title: `Approval Required: ${breakdown.referenceNumber}`,
      message: `Recommended ${mechanic.fullName} (${suitabilityScore}% match) for ${breakdown.machineNumber}. Awaiting supervisor approval.`,
      resourceType: "assignment",
      resourceId: assignmentRef.id,
    });
  }

  await writeAuditLog({
    actorId: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: pendingApprovalOnly
      ? "ASSIGNMENT_RECOMMENDED_FOR_APPROVAL"
      : "MECHANIC_ASSIGNED",
    resourceType: "assignment",
    resourceId: assignmentRef.id,
    details: {
      breakdownId: breakdown.id,
      breakdownRef: breakdown.referenceNumber,
      mechanicId: mechanic.id,
      suitabilityScore,
      assignmentType,
    },
    ipAddress,
  });

  return assignmentDoc;
}

export async function runAutoRecommendForBreakdown(params: {
  breakdown: BreakdownDocument;
  actor: { uid: string; email: string; role: UserRole; fullName: string };
  ipAddress?: string;
}): Promise<{
  assignment: AssignmentDocument | null;
  escalated: boolean;
}> {
  const context = await loadAssignmentContext();
  if (context.settings.assignmentMode === "manual") {
    return { assignment: null, escalated: false };
  }

  const excluded = await getExcludedMechanicIdsForBreakdown(params.breakdown.id);
  const ranked = rankMechanicsForBreakdown({
    breakdown: params.breakdown,
    mechanics: context.mechanics,
    modules: context.modules,
    weights: context.settings.weights,
    excludeMechanicIds: excluded,
  });

  const topEligible = ranked.find((r) => r.eligible);
  if (!topEligible) {
    const db = getAdminDb();
    const nowIso = new Date().toISOString();
    await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(params.breakdown.id)
      .set(
        {
          isEscalated: true,
          escalationReason:
            "No eligible available mechanic matched for automatic assignment.",
          updatedAt: nowIso,
        },
        { merge: true }
      );

    const recipients = await getManagementRecipientIds(
      params.breakdown.moduleId
    );
    await dispatchNotifications({
      recipientIds: recipients,
      type: "assignment_escalated",
      title: `Escalation: ${params.breakdown.referenceNumber}`,
      message: `No eligible available mechanic found for ${params.breakdown.machineNumber} (${params.breakdown.machineType}). Manual intervention required.`,
      resourceType: "breakdown",
      resourceId: params.breakdown.id,
    });

    return { assignment: null, escalated: true };
  }

  const pendingApprovalOnly =
    context.settings.assignmentMode === "supervisor_approval";

  const assignment = await createOrDispatchAssignment({
    breakdown: params.breakdown,
    recommendation: topEligible,
    assignmentType: "automatic",
    pendingApprovalOnly,
    actor: params.actor,
    timeoutMinutes: context.settings.assignmentTimeoutMinutes,
    ipAddress: params.ipAddress,
  });

  return { assignment, escalated: false };
}

export async function checkAndEscalateTimeouts(actor: {
  uid: string;
  email: string;
  role: UserRole;
}): Promise<AssignmentDocument[]> {
  const db = getAdminDb();
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
    .where("status", "==", "assigned")
    .get();

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const timedOut: AssignmentDocument[] = [];

  for (const doc of snap.docs) {
    const data = { ...(doc.data() as AssignmentDocument), id: doc.id };
    const expiresMs = Date.parse(data.expiresAt);
    if (Number.isNaN(expiresMs) || expiresMs > nowMs) continue;

    await doc.ref.set(
      {
        status: "timed_out",
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await adjustMechanicWorkload(data.mechanicId, -1);

    await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(data.breakdownId)
      .set(
        {
          status: "reported",
          assignedMechanicId: null,
          assignedMechanicName: null,
          isEscalated: true,
          escalationReason: `Assignment to ${data.mechanicName} timed out without acceptance.`,
          updatedAt: nowIso,
        },
        { merge: true }
      );

    await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
      breakdownId: data.breakdownId,
      assignmentId: data.id,
      updatedBy: actor.uid,
      updatedByName: actor.email,
      previousStatus: "assigned",
      newStatus: "reported",
      remarks: `Assignment to ${data.mechanicName} timed out and escalated.`,
      timestamp: nowIso,
      createdAt: nowIso,
    });

    const recipients = await getManagementRecipientIds(data.moduleId);
    await dispatchNotifications({
      recipientIds: recipients,
      type: "assignment_escalated",
      title: `Assignment Timed Out: ${data.breakdownRef}`,
      message: `${data.mechanicName} did not respond before deadline. Breakdown escalated for reassignment.`,
      resourceType: "breakdown",
      resourceId: data.breakdownId,
    });

    await writeAuditLog({
      actorId: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "ASSIGNMENT_TIMED_OUT_ESCALATED",
      resourceType: "assignment",
      resourceId: data.id,
      details: {
        breakdownId: data.breakdownId,
        mechanicId: data.mechanicId,
      },
    });

    timedOut.push({ ...data, status: "timed_out", updatedAt: nowIso });
  }

  return timedOut;
}
