import { NextResponse, type NextRequest } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
  isValidEmail,
} from "@/lib/firebase/api-helpers";
import {
  computeOverallProficiency,
  isValidEmploymentStatus,
  isValidMechanicAvailability,
  isValidSkillProficiency,
  normalizeMechanicSkills,
} from "@/lib/constants/mechanics";
import { FIRESTORE_COLLECTIONS, type MechanicDocument } from "@/types/firestore";
import type { UserProfile } from "@/types/auth";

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
      .collection(FIRESTORE_COLLECTIONS.MECHANICS)
      .orderBy("createdAt", "desc")
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get());

    const mechanics: MechanicDocument[] = snap.docs.map((doc) => ({
      ...(doc.data() as MechanicDocument),
      id: doc.id,
    }));

    return NextResponse.json({ mechanics }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch mechanics:", error);
    return NextResponse.json(
      { error: "Failed to load mechanics." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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
    const body = (await request.json()) as Record<string, unknown>;
    const mechanicCode = cleanString(body.mechanicCode, 40).toUpperCase();
    const fullName = cleanString(body.fullName, 120);
    const employeeNumber = cleanString(body.employeeNumber, 60);
    const email = cleanString(body.email, 160).toLowerCase();
    const contactNumber = cleanString(body.contactNumber, 40);
    const assignedModuleIds = cleanStringArray(body.assignedModuleIds);
    const skills = normalizeMechanicSkills(body.skills);
    const employmentStatus = isValidEmploymentStatus(body.employmentStatus)
      ? body.employmentStatus
      : "active";
    const requestedAvailability = isValidMechanicAvailability(body.availability)
      ? body.availability
      : "available";
    const availability =
      employmentStatus === "inactive" ? "inactive" : requestedAvailability;
    const skillProficiency = isValidSkillProficiency(body.skillProficiency)
      ? body.skillProficiency
      : computeOverallProficiency(skills);

    const createLoginAccount = Boolean(body.createLoginAccount);
    const initialPassword =
      typeof body.initialPassword === "string" ? body.initialPassword : "";
    let linkedUserId = cleanString(body.userId, 120) || null;

    if (!mechanicCode || !fullName || !employeeNumber) {
      return NextResponse.json(
        { error: "Mechanic ID, full name, and employee number are required." },
        { status: 400 }
      );
    }

    if (email && !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (createLoginAccount) {
      if (authResult.session.role !== "super_admin") {
        return NextResponse.json(
          { error: "Only Super Admin can create new user login accounts." },
          { status: 403 }
        );
      }
      if (!email || !isValidEmail(email)) {
        return NextResponse.json(
          { error: "A valid email is required to create a login account." },
          { status: 400 }
        );
      }
      if (initialPassword.length < 8) {
        return NextResponse.json(
          { error: "Initial password must be at least 8 characters long." },
          { status: 400 }
        );
      }
    }

    const db = getAdminDb();

    const duplicate = await db
      .collection(FIRESTORE_COLLECTIONS.MECHANICS)
      .where("mechanicCode", "==", mechanicCode)
      .limit(1)
      .get();

    if (!duplicate.empty) {
      return NextResponse.json(
        { error: `Mechanic ID "${mechanicCode}" already exists.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();

    if (createLoginAccount) {
      const adminAuth = getAdminAuth();
      const isUserActive = employmentStatus === "active";
      const createdAuth = await adminAuth.createUser({
        email,
        password: initialPassword,
        displayName: fullName,
        disabled: !isUserActive,
        emailVerified: true,
      });
      await adminAuth.setCustomUserClaims(createdAuth.uid, {
        role: "mechanic",
        isActive: isUserActive,
      });

      const userDoc: UserProfile = {
        uid: createdAuth.uid,
        email,
        fullName,
        employeeNumber,
        role: "mechanic",
        assignedModuleIds,
        isActive: isUserActive,
        status: isUserActive ? "active" : "inactive",
        preferredLanguage: "en",
        phoneNumber: contactNumber,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };

      await db
        .collection(FIRESTORE_COLLECTIONS.USERS)
        .doc(createdAuth.uid)
        .set(userDoc);
      linkedUserId = createdAuth.uid;
    }

    const docRef = db.collection(FIRESTORE_COLLECTIONS.MECHANICS).doc();
    const mechanicDoc: MechanicDocument = {
      id: docRef.id,
      mechanicCode,
      userId: linkedUserId,
      fullName,
      employeeNumber,
      email,
      contactNumber,
      skills,
      skillProficiency,
      assignedModuleIds,
      availability,
      currentWorkload: 0,
      employmentStatus,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(mechanicDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "MECHANIC_CREATED",
      resourceType: "mechanic",
      resourceId: docRef.id,
      details: {
        mechanicCode,
        employeeNumber,
        availability,
        skillsCount: skills.length,
        linkedUserId,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ mechanic: mechanicDoc }, { status: 201 });
  } catch (error: unknown) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "auth/email-already-exists") {
      return NextResponse.json(
        { error: "A user account with this email already exists." },
        { status: 409 }
      );
    }
    console.error("Failed to create mechanic:", error);
    return NextResponse.json(
      { error: "Unable to register mechanic." },
      { status: 500 }
    );
  }
}
