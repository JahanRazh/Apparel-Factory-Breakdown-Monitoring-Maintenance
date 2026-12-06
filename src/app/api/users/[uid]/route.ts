import { NextResponse, type NextRequest } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
} from "@/lib/firebase/api-helpers";
import { isValidUserRole } from "@/lib/constants/roles";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";
import type { UserProfile } from "@/types/auth";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const { uid } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const userRef = adminDb.collection(FIRESTORE_COLLECTIONS.USERS).doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const existing = snap.data() as UserProfile;
    const fullName =
      body.fullName !== undefined
        ? cleanString(body.fullName, 120)
        : existing.fullName;
    const employeeNumber =
      body.employeeNumber !== undefined
        ? cleanString(body.employeeNumber, 60)
        : existing.employeeNumber;
    const phoneNumber =
      body.phoneNumber !== undefined
        ? cleanString(body.phoneNumber, 40)
        : existing.phoneNumber || "";
    const preferredLanguage =
      body.preferredLanguage !== undefined
        ? body.preferredLanguage === "si"
          ? "si"
          : "en"
        : existing.preferredLanguage;
    const assignedModuleIds =
      body.assignedModuleIds !== undefined
        ? cleanStringArray(body.assignedModuleIds)
        : existing.assignedModuleIds || [];
    const role =
      body.role !== undefined ? body.role : existing.role;
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

    if (!fullName || !employeeNumber) {
      return NextResponse.json(
        { error: "Full name and employee number are required." },
        { status: 400 }
      );
    }

    if (!isValidUserRole(role)) {
      return NextResponse.json(
        { error: "Invalid role specified." },
        { status: 400 }
      );
    }

    if (
      uid === authResult.session.uid &&
      (!isActive || role !== "super_admin")
    ) {
      return NextResponse.json(
        {
          error:
            "You cannot deactivate your own account or remove your own Super Admin role.",
        },
        { status: 400 }
      );
    }

    await adminAuth.updateUser(uid, {
      displayName: fullName,
      disabled: !isActive,
    });

    await adminAuth.setCustomUserClaims(uid, {
      role,
      isActive,
    });

    const now = new Date().toISOString();
    const updates: Partial<UserProfile> = {
      fullName,
      employeeNumber,
      phoneNumber,
      preferredLanguage,
      assignedModuleIds,
      role,
      isActive,
      status: isActive ? "active" : "inactive",
      updatedAt: now,
    };

    await userRef.set(updates, { merge: true });

    const updatedSnap = await userRef.get();
    const updatedUser = {
      ...(updatedSnap.data() as UserProfile),
      uid,
    };

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "USER_UPDATED",
      resourceType: "user",
      resourceId: uid,
      details: {
        previousRole: existing.role,
        newRole: role,
        previousActive: existing.isActive,
        newActive: isActive,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ user: updatedUser }, { status: 200 });
  } catch (error) {
    console.error("Failed to update user:", error);
    return NextResponse.json(
      { error: "Unable to update user account." },
      { status: 500 }
    );
  }
}
