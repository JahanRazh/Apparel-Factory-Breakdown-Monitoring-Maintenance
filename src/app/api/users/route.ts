import { NextResponse, type NextRequest } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
  isValidEmail,
} from "@/lib/firebase/api-helpers";
import { isValidUserRole } from "@/lib/constants/roles";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";
import type { UserProfile } from "@/types/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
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
    const roleFilter = request.nextUrl.searchParams.get("role");
    const snapshot = await db
      .collection(FIRESTORE_COLLECTIONS.USERS)
      .orderBy("createdAt", "desc")
      .get();

    const users: UserProfile[] = [];
    snapshot.forEach((doc) => {
      const data = doc.data() as UserProfile;
      if (roleFilter && data.role !== roleFilter) return;
      users.push({ ...data, uid: doc.id });
    });

    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch users:", error);
    return NextResponse.json(
      { error: "Failed to load users from Firestore." },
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
    const email = cleanString(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = cleanString(body.fullName, 120);
    const employeeNumber = cleanString(body.employeeNumber, 60);
    const phoneNumber = cleanString(body.phoneNumber, 40);
    const preferredLanguage = body.preferredLanguage === "si" ? "si" : "en";
    const assignedModuleIds = cleanStringArray(body.assignedModuleIds);
    const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please provide a valid work email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Initial password must be at least 8 characters long." },
        { status: 400 }
      );
    }
    if (!fullName || !employeeNumber) {
      return NextResponse.json(
        { error: "Full name and employee number are required." },
        { status: 400 }
      );
    }
    if (!isValidUserRole(body.role)) {
      return NextResponse.json(
        { error: "Invalid user role specified." },
        { status: 400 }
      );
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const createdUser = await adminAuth.createUser({
      email,
      password,
      displayName: fullName,
      disabled: !isActive,
      emailVerified: true,
    });

    await adminAuth.setCustomUserClaims(createdUser.uid, {
      role: body.role,
      isActive,
    });

    const now = new Date().toISOString();
    const userDoc: UserProfile = {
      uid: createdUser.uid,
      email,
      fullName,
      employeeNumber,
      role: body.role,
      assignedModuleIds,
      isActive,
      status: isActive ? "active" : "inactive",
      preferredLanguage,
      phoneNumber: phoneNumber || "",
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };

    await adminDb
      .collection(FIRESTORE_COLLECTIONS.USERS)
      .doc(createdUser.uid)
      .set(userDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "USER_CREATED",
      resourceType: "user",
      resourceId: createdUser.uid,
      details: {
        email,
        role: body.role,
        employeeNumber,
        isActive,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ user: userDoc }, { status: 201 });
  } catch (error: unknown) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "auth/email-already-exists") {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
    }
    console.error("Failed to create user:", error);
    return NextResponse.json(
      { error: "Unable to create user account." },
      { status: 500 }
    );
  }
}
