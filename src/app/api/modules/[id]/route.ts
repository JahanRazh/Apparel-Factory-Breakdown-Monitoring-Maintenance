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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const db = getAdminDb();

    const ref = db.collection(FIRESTORE_COLLECTIONS.MODULES).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Production module not found." },
        { status: 404 }
      );
    }

    const existing = snap.data() as ProductionModuleDocument;
    const code =
      body.code !== undefined
        ? cleanString(body.code, 30).toUpperCase()
        : existing.code;
    const name =
      body.name !== undefined ? cleanString(body.name, 120) : existing.name;
    const location =
      body.location !== undefined
        ? cleanString(body.location, 120)
        : existing.location;
    const description =
      body.description !== undefined
        ? cleanString(body.description, 400)
        : existing.description;
    const supervisorIds =
      body.supervisorIds !== undefined
        ? cleanStringArray(body.supervisorIds)
        : existing.supervisorIds || [];
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

    if (!code || !name) {
      return NextResponse.json(
        { error: "Module code and module name are required." },
        { status: 400 }
      );
    }

    if (code !== existing.code) {
      const duplicate = await db
        .collection(FIRESTORE_COLLECTIONS.MODULES)
        .where("code", "==", code)
        .limit(1)
        .get();
      if (!duplicate.empty && duplicate.docs[0].id !== id) {
        return NextResponse.json(
          { error: `Module code "${code}" already exists.` },
          { status: 409 }
        );
      }
    }

    const updated: ProductionModuleDocument = {
      ...existing,
      id,
      code,
      name,
      location,
      description,
      supervisorIds,
      isActive,
      updatedAt: new Date().toISOString(),
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "MODULE_UPDATED",
      resourceType: "module",
      resourceId: id,
      details: { code, name, isActive, supervisorIds },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ module: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to update module:", error);
    return NextResponse.json(
      { error: "Unable to update production module." },
      { status: 500 }
    );
  }
}
