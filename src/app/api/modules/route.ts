import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
} from "@/lib/firebase/api-helpers";
import {
  FIRESTORE_COLLECTIONS,
  type ProductionModuleDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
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
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.MODULES)
      .orderBy("code", "asc")
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.MODULES).get());

    const modules: ProductionModuleDocument[] = snap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    }));

    return NextResponse.json({ modules }, { status: 200 });
  } catch (error) {
    console.error("Failed to load modules:", error);
    return NextResponse.json(
      { error: "Failed to load production modules." },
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
    const code = cleanString(body.code, 30).toUpperCase();
    const name = cleanString(body.name, 120);
    const location = cleanString(body.location, 120);
    const description = cleanString(body.description, 400);
    const supervisorIds = cleanStringArray(body.supervisorIds);
    const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

    if (!code || !name) {
      return NextResponse.json(
        { error: "Module code and module name are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const duplicate = await db
      .collection(FIRESTORE_COLLECTIONS.MODULES)
      .where("code", "==", code)
      .limit(1)
      .get();

    if (!duplicate.empty) {
      return NextResponse.json(
        { error: `Module code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.MODULES).doc();
    const moduleDoc: ProductionModuleDocument = {
      id: docRef.id,
      code,
      name,
      location: location || "",
      description: description || "",
      supervisorIds,
      isActive,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(moduleDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "MODULE_CREATED",
      resourceType: "module",
      resourceId: docRef.id,
      details: { code, name, supervisorIds },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ module: moduleDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create module:", error);
    return NextResponse.json(
      { error: "Unable to create production module." },
      { status: 500 }
    );
  }
}
