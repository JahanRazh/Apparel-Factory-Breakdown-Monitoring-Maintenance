import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
} from "@/lib/firebase/api-helpers";
import { isValidUserRole } from "@/lib/constants/roles";
import { FIRESTORE_COLLECTIONS, type RoleDocument } from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
  ]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const snapshot = await db.collection(FIRESTORE_COLLECTIONS.ROLES).get();
    const roles: RoleDocument[] = [];
    snapshot.forEach((doc) => {
      roles.push({ ...(doc.data() as RoleDocument), id: doc.id as RoleDocument["id"] });
    });

    return NextResponse.json({ roles }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch roles:", error);
    return NextResponse.json(
      { error: "Failed to load RBAC roles." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (!isValidUserRole(body.id)) {
      return NextResponse.json(
        { error: "Invalid role identifier." },
        { status: 400 }
      );
    }

    const description = cleanString(body.description, 300);
    const permissions = cleanStringArray(body.permissions, 50);

    if (body.id === "super_admin" && !permissions.includes("*")) {
      permissions.unshift("*");
    }

    const db = getAdminDb();
    const roleRef = db.collection(FIRESTORE_COLLECTIONS.ROLES).doc(body.id);
    const existingSnap = await roleRef.get();
    const existing = existingSnap.data() as Partial<RoleDocument> | undefined;

    const now = new Date().toISOString();
    const updatedRole: RoleDocument = {
      id: body.id,
      name: existing?.name || body.id,
      description: description || existing?.description || "",
      permissions,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await roleRef.set(updatedRole, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "ROLE_PERMISSIONS_UPDATED",
      resourceType: "role",
      resourceId: body.id,
      details: { permissions },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ role: updatedRole }, { status: 200 });
  } catch (error) {
    console.error("Failed to update role:", error);
    return NextResponse.json(
      { error: "Unable to update role permissions." },
      { status: 500 }
    );
  }
}
