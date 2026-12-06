import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const db = getAdminDb();

    const [breakdownsSnap, auditSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.BREAKDOWNS)
        .where("machineId", "==", id)
        .limit(30)
        .get()
        .catch(() => null),
      db
        .collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS)
        .where("resourceType", "==", "machine")
        .where("resourceId", "==", id)
        .limit(30)
        .get()
        .catch(() => null),
    ]);

    const breakdowns =
      breakdownsSnap?.docs.map((doc) => ({
        id: doc.id,
        referenceNumber: String(doc.data().referenceNumber || doc.id),
        problemCategory: String(doc.data().problemCategory || ""),
        problemDescription: String(doc.data().problemDescription || ""),
        status: String(doc.data().status || "reported"),
        reportedAt: String(doc.data().reportedAt || doc.data().createdAt || ""),
      })) || [];

    const auditEvents =
      auditSnap?.docs.map((doc) => ({
        id: doc.id,
        action: String(doc.data().action || ""),
        actorEmail: String(doc.data().actorEmail || ""),
        createdAt: String(doc.data().createdAt || ""),
      })) || [];

    return NextResponse.json({ breakdowns, auditEvents }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch machine history:", error);
    return NextResponse.json(
      { error: "Unable to load machine history." },
      { status: 500 }
    );
  }
}
