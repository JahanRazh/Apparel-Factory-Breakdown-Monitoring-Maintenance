import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { FIRESTORE_COLLECTIONS, type AuditLogDocument } from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS)
      .orderBy("createdAt", "desc")
      .limit(200)
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS).get());

    const logs: AuditLogDocument[] = snap.docs
      .map((doc) => ({ ...(doc.data() as AuditLogDocument), id: doc.id }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return NextResponse.json({ logs }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch audit logs:", error);
    return NextResponse.json(
      { error: "Unable to load audit logs." },
      { status: 500 }
    );
  }
}
