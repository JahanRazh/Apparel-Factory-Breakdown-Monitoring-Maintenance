import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import {
  isValidBreakdownPriority,
  isValidProblemCategory,
} from "@/lib/constants/breakdowns";
import {
  dispatchNotifications,
  getManagementRecipientIds,
} from "@/lib/assignments/notifications-server";
import { runAutoRecommendForBreakdown } from "@/lib/assignments/assignment-service";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MachineDocument,
  type ProductionLineDocument,
  type ProductionModuleDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

function generateBreakdownRef(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = randomBytes(3).toString("hex").toUpperCase();
  return `BRK-${datePart}-${randPart}`;
}

export async function GET(request: NextRequest) {
  const authResult = await verifyRequestSession();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const statusFilter = request.nextUrl.searchParams.get("status");
    const moduleId = request.nextUrl.searchParams.get("moduleId");

    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .orderBy("reportedAt", "desc")
      .limit(100)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get());

    const breakdowns: BreakdownDocument[] = [];
    snap.forEach((doc) => {
      const data = { ...(doc.data() as BreakdownDocument), id: doc.id };
      if (statusFilter && statusFilter !== "all" && data.status !== statusFilter) {
        return;
      }
      if (moduleId && moduleId !== "all" && data.moduleId !== moduleId) {
        return;
      }
      breakdowns.push(data);
    });

    return NextResponse.json({ breakdowns }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch breakdowns:", error);
    return NextResponse.json(
      { error: "Failed to load breakdowns." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "supervisor",
    "operator",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const machineId = cleanString(body.machineId, 100);
    const problemDescription = cleanString(body.problemDescription, 1000);
    const allowDuplicateOverride = Boolean(body.allowDuplicateOverride);

    const rawPhoto =
      typeof body.photoDataUrl === "string" ? body.photoDataUrl.trim() : "";
    let photoDataUrl: string | null = null;
    if (rawPhoto) {
      if (!rawPhoto.startsWith("data:image/")) {
        return NextResponse.json(
          { error: "Invalid photograph attachment format." },
          { status: 400 }
        );
      }
      if (rawPhoto.length > 450_000) {
        return NextResponse.json(
          {
            error:
              "Compressed photograph exceeds 300KB limit for free-tier Firestore.",
          },
          { status: 400 }
        );
      }
      photoDataUrl = rawPhoto;
    }

    if (!machineId || !problemDescription) {
      return NextResponse.json(
        { error: "Machine selection and problem description are required." },
        { status: 400 }
      );
    }

    if (!isValidProblemCategory(body.problemCategory)) {
      return NextResponse.json(
        { error: "Invalid problem category selected." },
        { status: 400 }
      );
    }

    if (!isValidBreakdownPriority(body.priority)) {
      return NextResponse.json(
        { error: "Invalid breakdown priority selected." },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Load machine, module, and line from Firestore (server-authoritative)
    const machineSnap = await db
      .collection(FIRESTORE_COLLECTIONS.MACHINES)
      .doc(machineId)
      .get();
    if (!machineSnap.exists) {
      return NextResponse.json(
        { error: "Selected machine does not exist." },
        { status: 404 }
      );
    }
    const machine = {
      ...(machineSnap.data() as MachineDocument),
      id: machineSnap.id,
    };
    if (machine.isArchived || machine.status === "inactive") {
      return NextResponse.json(
        { error: "Cannot report breakdown on an inactive or archived machine." },
        { status: 400 }
      );
    }

    // Duplicate active breakdown prevention
    const existingSnap = await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .where("machineId", "==", machineId)
      .get();

    const activeExisting = existingSnap.docs
      .map((d) => ({ ...(d.data() as BreakdownDocument), id: d.id }))
      .find((b) => b.status !== "machine_operational");

    if (activeExisting) {
      const canOverride =
        authResult.session.role !== "operator" && allowDuplicateOverride;
      if (!canOverride) {
        return NextResponse.json(
          {
            error: `Machine ${machine.machineNumber} already has an active breakdown (${activeExisting.referenceNumber}).`,
            existingReference: activeExisting.referenceNumber,
            canOverride: authResult.session.role !== "operator",
          },
          { status: 409 }
        );
      }
    }

    const [moduleSnap, lineSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.MODULES).doc(machine.moduleId).get(),
      db
        .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
        .doc(machine.lineId)
        .get(),
    ]);

    const mod = moduleSnap.data() as Partial<ProductionModuleDocument> | undefined;
    const line = lineSnap.data() as Partial<ProductionLineDocument> | undefined;

    const nowIso = new Date().toISOString();
    const breakdownRef = db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).doc();
    const referenceNumber = generateBreakdownRef();

    const breakdownDoc: BreakdownDocument = {
      id: breakdownRef.id,
      referenceNumber,
      moduleId: machine.moduleId,
      moduleName: mod ? `${mod.code} — ${mod.name}` : machine.moduleId,
      lineId: machine.lineId,
      lineName: line ? `${line.code} — ${line.name}` : machine.lineId,
      machineId: machine.id,
      machineCode: machine.machineCode,
      machineNumber: machine.machineNumber,
      machineType: machine.machineType,
      problemCategory: body.problemCategory,
      problemDescription,
      priority: body.priority,
      photoDataUrl,
      reportedBy: authResult.session.uid,
      reportedByName: authResult.session.fullName,
      reportedByRole: authResult.session.role,
      reportedAt: nowIso,
      status: "reported",
      activeAssignmentId: null,
      assignedMechanicId: null,
      assignedMechanicName: null,
      isEscalated: false,
      escalationReason: null,
      repairStartedAt: null,
      repairCompletedAt: null,
      operationalAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await breakdownRef.set(breakdownDoc);

    // Update machine status to breakdown
    await db
      .collection(FIRESTORE_COLLECTIONS.MACHINES)
      .doc(machine.id)
      .set(
        {
          status: "breakdown",
          updatedAt: nowIso,
        },
        { merge: true }
      );

    // Record initial repair log
    await db.collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS).add({
      breakdownId: breakdownRef.id,
      updatedBy: authResult.session.uid,
      updatedByName: authResult.session.fullName,
      previousStatus: "operational",
      newStatus: "reported",
      remarks: `Breakdown reported (${body.priority}): ${problemDescription}`,
      timestamp: nowIso,
      createdAt: nowIso,
    });

    const ipAddress = getClientIp(request);

    // Notify supervisors & management
    const recipients = await getManagementRecipientIds(machine.moduleId);
    await dispatchNotifications({
      recipientIds: recipients,
      type: "breakdown_reported",
      title: `Breakdown Reported: ${referenceNumber}`,
      message: `${machine.machineNumber} (${machine.machineType}) in ${breakdownDoc.moduleName} — ${body.priority.toUpperCase()} priority.`,
      resourceType: "breakdown",
      resourceId: breakdownRef.id,
    });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "BREAKDOWN_REPORTED",
      resourceType: "breakdown",
      resourceId: breakdownRef.id,
      details: {
        referenceNumber,
        machineId: machine.id,
        machineNumber: machine.machineNumber,
        priority: body.priority,
        category: body.problemCategory,
      },
      ipAddress,
    });

    // Run Smart Mechanic Assignment Engine according to configured assignmentMode
    const autoResult = await runAutoRecommendForBreakdown({
      breakdown: breakdownDoc,
      actor: authResult.session,
      ipAddress,
    });

    const refreshedSnap = await breakdownRef.get();
    const finalBreakdown = {
      ...(refreshedSnap.data() as BreakdownDocument),
      id: breakdownRef.id,
    };

    return NextResponse.json(
      {
        breakdown: finalBreakdown,
        assignment: autoResult.assignment,
        escalated: autoResult.escalated,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create breakdown:", error);
    return NextResponse.json(
      { error: "Unable to submit breakdown report." },
      { status: 500 }
    );
  }
}
