import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MechanicDocument,
  type RepairLogDocument,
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

    if (breakdownId) {
      const [bSnap, logsSnap] = await Promise.all([
        db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).doc(breakdownId).get(),
        db
          .collection(FIRESTORE_COLLECTIONS.REPAIR_LOGS)
          .where("breakdownId", "==", breakdownId)
          .get(),
      ]);

      if (!bSnap.exists) {
        return NextResponse.json(
          { error: "Breakdown not found." },
          { status: 404 }
        );
      }

      const logs: RepairLogDocument[] = logsSnap.docs
        .map((doc) => ({ ...(doc.data() as RepairLogDocument), id: doc.id }))
        .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

      return NextResponse.json(
        {
          breakdown: {
            ...(bSnap.data() as BreakdownDocument),
            id: bSnap.id,
          },
          logs,
        },
        { status: 200 }
      );
    }

    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
      .orderBy("reportedAt", "desc")
      .limit(100)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.BREAKDOWNS).get());

    let mechanicIds: string[] = [];
    if (authResult.session.role === "mechanic") {
      const mechSnap = await db
        .collection(FIRESTORE_COLLECTIONS.MECHANICS)
        .where("userId", "==", authResult.session.uid)
        .get();
      mechanicIds = mechSnap.docs.map((d) => (d.data() as MechanicDocument).id || d.id);
    }

    const breakdowns: BreakdownDocument[] = [];
    snap.forEach((doc) => {
      const data = { ...(doc.data() as BreakdownDocument), id: doc.id };
      if (
        authResult.session.role === "mechanic" &&
        (!data.assignedMechanicId ||
          !mechanicIds.includes(data.assignedMechanicId))
      ) {
        return;
      }
      breakdowns.push(data);
    });

    return NextResponse.json({ breakdowns }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch repairs:", error);
    return NextResponse.json(
      { error: "Unable to load repair records." },
      { status: 500 }
    );
  }
}
