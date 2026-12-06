import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import {
  FIRESTORE_COLLECTIONS,
  type ProductionLineDocument,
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
    const moduleId = request.nextUrl.searchParams.get("moduleId");
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
      .orderBy("code", "asc")
      .get()
      .catch(() =>
        db.collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES).get()
      );

    const lines: ProductionLineDocument[] = [];
    snap.forEach((doc) => {
      const data = doc.data() as ProductionLineDocument;
      if (moduleId && data.moduleId !== moduleId) return;
      lines.push({ ...data, id: doc.id });
    });

    return NextResponse.json({ lines }, { status: 200 });
  } catch (error) {
    console.error("Failed to load lines:", error);
    return NextResponse.json(
      { error: "Failed to load production lines." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const moduleId = cleanString(body.moduleId, 80);
    const code = cleanString(body.code, 30).toUpperCase();
    const name = cleanString(body.name, 120);
    const description = cleanString(body.description, 300);
    const rawCapacity = Number(body.targetCapacity ?? 0);
    const targetCapacity =
      Number.isFinite(rawCapacity) && rawCapacity >= 0
        ? Math.round(rawCapacity)
        : 0;
    const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

    if (!moduleId || !code || !name) {
      return NextResponse.json(
        { error: "Module, line code, and line name are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const moduleSnap = await db
      .collection(FIRESTORE_COLLECTIONS.MODULES)
      .doc(moduleId)
      .get();
    if (!moduleSnap.exists) {
      return NextResponse.json(
        { error: "Selected production module does not exist." },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const docRef = db
      .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
      .doc();
    const lineDoc: ProductionLineDocument = {
      id: docRef.id,
      moduleId,
      code,
      name,
      description,
      targetCapacity,
      isActive,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(lineDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "PRODUCTION_LINE_CREATED",
      resourceType: "production_line",
      resourceId: docRef.id,
      details: { moduleId, code, name },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ line: lineDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create line:", error);
    return NextResponse.json(
      { error: "Unable to create production line." },
      { status: 500 }
    );
  }
}
