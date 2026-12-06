import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import { rankMechanicsForBreakdown } from "@/lib/assignments/scoring";
import {
  createOrDispatchAssignment,
  getExcludedMechanicIdsForBreakdown,
  loadAssignmentContext,
} from "@/lib/assignments/assignment-service";
import {
  FIRESTORE_COLLECTIONS,
  type AssignmentDocument,
  type BreakdownDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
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
    const db = getAdminDb();
    const breakdownId = request.nextUrl.searchParams.get("breakdownId");

    const assignmentsSnap = await db
      .collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS)
      .orderBy("createdAt", "desc")
      .limit(100)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.ASSIGNMENTS).get());

    const assignments: AssignmentDocument[] = assignmentsSnap.docs.map((doc) => ({
      ...(doc.data() as AssignmentDocument),
      id: doc.id,
    }));

    let recommendations = null;
    if (breakdownId && authResult.session.role !== "mechanic") {
      const breakdownSnap = await db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .doc(breakdownId)
        .get();
      if (breakdownSnap.exists) {
        const breakdown = {
          ...(breakdownSnap.data() as BreakdownDocument),
          id: breakdownSnap.id,
        };
        const [context, excluded] = await Promise.all([
          loadAssignmentContext(),
          getExcludedMechanicIdsForBreakdown(breakdownId),
        ]);
        recommendations = rankMechanicsForBreakdown({
          breakdown,
          mechanics: context.mechanics,
          modules: context.modules,
          weights: context.settings.weights,
          excludeMechanicIds: excluded,
        });
      }
    }

    return NextResponse.json(
      { assignments, recommendations },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to load assignments:", error);
    return NextResponse.json(
      { error: "Failed to load assignments." },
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
    const body = (await request.json()) as Record<string, unknown>;
    const breakdownId = cleanString(body.breakdownId, 100);
    const mechanicId = cleanString(body.mechanicId, 100);
    const isReassign = Boolean(body.isReassign);

    if (!breakdownId || !mechanicId) {
      return NextResponse.json(
        { error: "Breakdown ID and Mechanic ID are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const breakdownSnap = await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .doc(breakdownId)
      .get();

    if (!breakdownSnap.exists) {
      return NextResponse.json(
        { error: "Breakdown record not found." },
        { status: 404 }
      );
    }

    const breakdown = {
      ...(breakdownSnap.data() as BreakdownDocument),
      id: breakdownSnap.id,
    };

    if (breakdown.status === "machine_operational") {
      return NextResponse.json(
        { error: "Cannot assign mechanic to a closed breakdown." },
        { status: 400 }
      );
    }

    const context = await loadAssignmentContext();
    const ranked = rankMechanicsForBreakdown({
      breakdown,
      mechanics: context.mechanics,
      modules: context.modules,
      weights: context.settings.weights,
    });

    const selectedRec = ranked.find((r) => r.mechanic.id === mechanicId);
    if (!selectedRec) {
      return NextResponse.json(
        { error: "Selected mechanic does not exist." },
        { status: 404 }
      );
    }

    if (!selectedRec.eligible) {
      return NextResponse.json(
        {
          error: `Cannot assign unavailable or inactive mechanic (${selectedRec.ineligibleReason || selectedRec.mechanic.availability}).`,
        },
        { status: 400 }
      );
    }

    const assignment = await createOrDispatchAssignment({
      breakdown,
      recommendation: selectedRec,
      assignmentType: isReassign ? "reassigned" : "manual",
      pendingApprovalOnly: false,
      actor: authResult.session,
      timeoutMinutes: context.settings.assignmentTimeoutMinutes,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    console.error("Manual assignment failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to assign mechanic.",
      },
      { status: 500 }
    );
  }
}
