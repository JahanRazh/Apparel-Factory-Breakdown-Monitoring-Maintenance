import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import {
  BREAKDOWN_METRICS_FIELDS,
  buildFactoryAnalytics,
} from "@/lib/reports/analytics";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type MechanicDocument,
  type SparePartDocument,
  type SparePartRequestDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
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
    const db = getAdminDb();
    const fromDate = request.nextUrl.searchParams.get("from") || undefined;
    const toDate = request.nextUrl.searchParams.get("to") || undefined;
    const moduleId = request.nextUrl.searchParams.get("moduleId") || undefined;

    const [breakdownsSnap, mechanicsSnap, partsSnap, reqSnap] =
      await Promise.all([
        db
          .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
          .select(...BREAKDOWN_METRICS_FIELDS)
          .get(),
        db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get(),
        db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).get(),
        db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS).get(),
      ]);

    const analytics = buildFactoryAnalytics({
      breakdowns: breakdownsSnap.docs.map((d) => ({
        ...(d.data() as BreakdownDocument),
        id: d.id,
      })),
      mechanics: mechanicsSnap.docs.map((d) => ({
        ...(d.data() as MechanicDocument),
        id: d.id,
      })),
      spareParts: partsSnap.docs.map((d) => ({
        ...(d.data() as SparePartDocument),
        id: d.id,
      })),
      sparePartRequests: reqSnap.docs.map((d) => ({
        ...(d.data() as SparePartRequestDocument),
        id: d.id,
      })),
      fromDate,
      toDate,
      moduleId,
    });

    return NextResponse.json({ analytics }, { status: 200 });
  } catch (error) {
    console.error("Failed to generate analytics report:", error);
    return NextResponse.json(
      { error: "Unable to build analytics reports." },
      { status: 500 }
    );
  }
}
