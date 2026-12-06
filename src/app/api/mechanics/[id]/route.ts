import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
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

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await verifyRequestSession([
    "super_admin",
    "maintenance_manager",
    "mechanic",
  ]);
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

    const ref = db.collection(FIRESTORE_COLLECTIONS.MECHANICS).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Mechanic not found." },
        { status: 404 }
      );
    }

    const existing = snap.data() as MechanicDocument;

    // A mechanic user can only update their own availability
    if (authResult.session.role === "mechanic") {
      if (existing.userId !== authResult.session.uid) {
        return NextResponse.json(
          { error: "You can only update your own availability status." },
          { status: 403 }
        );
      }
      if (!isValidMechanicAvailability(body.availability)) {
        return NextResponse.json(
          { error: "Invalid availability status." },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      await ref.set(
        { availability: body.availability, updatedAt: now },
        { merge: true }
      );

      await writeAuditLog({
        actorId: authResult.session.uid,
        actorEmail: authResult.session.email,
        actorRole: authResult.session.role,
        action: "MECHANIC_AVAILABILITY_UPDATED",
        resourceType: "mechanic",
        resourceId: id,
        details: {
          previous: existing.availability,
          next: body.availability,
        },
        ipAddress: getClientIp(request),
      });

      return NextResponse.json(
        {
          mechanic: {
            ...existing,
            id,
            availability: body.availability,
            updatedAt: now,
          },
        },
        { status: 200 }
      );
    }

    const mechanicCode =
      body.mechanicCode !== undefined
        ? cleanString(body.mechanicCode, 40).toUpperCase()
        : existing.mechanicCode;
    const fullName =
      body.fullName !== undefined
        ? cleanString(body.fullName, 120)
        : existing.fullName;
    const employeeNumber =
      body.employeeNumber !== undefined
        ? cleanString(body.employeeNumber, 60)
        : existing.employeeNumber;
    const email =
      body.email !== undefined
        ? cleanString(body.email, 160).toLowerCase()
        : existing.email;
    const contactNumber =
      body.contactNumber !== undefined
        ? cleanString(body.contactNumber, 40)
        : existing.contactNumber;
    const assignedModuleIds =
      body.assignedModuleIds !== undefined
        ? cleanStringArray(body.assignedModuleIds)
        : existing.assignedModuleIds || [];
    const skills =
      body.skills !== undefined
        ? normalizeMechanicSkills(body.skills)
        : existing.skills || [];
    const employmentStatus =
      body.employmentStatus !== undefined &&
      isValidEmploymentStatus(body.employmentStatus)
        ? body.employmentStatus
        : existing.employmentStatus;
    const requestedAvailability =
      body.availability !== undefined &&
      isValidMechanicAvailability(body.availability)
        ? body.availability
        : existing.availability;
    const availability =
      employmentStatus === "inactive" ? "inactive" : requestedAvailability;
    const skillProficiency =
      body.skillProficiency !== undefined &&
      isValidSkillProficiency(body.skillProficiency)
        ? body.skillProficiency
        : computeOverallProficiency(skills, existing.skillProficiency);
    const userId =
      body.userId !== undefined
        ? cleanString(body.userId, 120) || null
        : existing.userId || null;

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

    if (mechanicCode !== existing.mechanicCode) {
      const duplicate = await db
        .collection(FIRESTORE_COLLECTIONS.MECHANICS)
        .where("mechanicCode", "==", mechanicCode)
        .limit(1)
        .get();
      if (!duplicate.empty && duplicate.docs[0].id !== id) {
        return NextResponse.json(
          { error: `Mechanic ID "${mechanicCode}" already exists.` },
          { status: 409 }
        );
      }
    }

    const updated: MechanicDocument = {
      ...existing,
      id,
      mechanicCode,
      userId,
      fullName,
      employeeNumber,
      email,
      contactNumber,
      skills,
      skillProficiency,
      assignedModuleIds,
      availability,
      employmentStatus,
      updatedAt: new Date().toISOString(),
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "MECHANIC_UPDATED",
      resourceType: "mechanic",
      resourceId: id,
      details: {
        mechanicCode,
        availability,
        employmentStatus,
        skillsCount: skills.length,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ mechanic: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to update mechanic:", error);
    return NextResponse.json(
      { error: "Unable to update mechanic." },
      { status: 500 }
    );
  }
}
