import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import {
  FIRESTORE_COLLECTIONS,
  type ProductionLineDocument,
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

    const ref = db
      .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
      .doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Production line not found." },
        { status: 404 }
      );
    }

    const existing = snap.data() as ProductionLineDocument;
    const moduleId =
      body.moduleId !== undefined
        ? cleanString(body.moduleId, 80)
        : existing.moduleId;
    const code =
      body.code !== undefined
        ? cleanString(body.code, 30).toUpperCase()
        : existing.code;
    const name =
      body.name !== undefined ? cleanString(body.name, 120) : existing.name;
    const description =
      body.description !== undefined
        ? cleanString(body.description, 300)
        : existing.description;
    const targetCapacity =
      body.targetCapacity !== undefined
        ? Math.max(0, Math.round(Number(body.targetCapacity) || 0))
        : existing.targetCapacity;
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

    if (!moduleId || !code || !name) {
      return NextResponse.json(
        { error: "Module, line code, and line name are required." },
        { status: 400 }
      );
    }

    const updated: ProductionLineDocument = {
      ...existing,
      id,
      moduleId,
      code,
      name,
      description,
      targetCapacity,
      isActive,
      updatedAt: new Date().toISOString(),
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "PRODUCTION_LINE_UPDATED",
      resourceType: "production_line",
      resourceId: id,
      details: { moduleId, code, name, isActive },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ line: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to update line:", error);
    return NextResponse.json(
      { error: "Unable to update production line." },
      { status: 500 }
    );
  }
}
