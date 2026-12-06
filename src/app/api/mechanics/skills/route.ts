import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanStringArray, getClientIp } from "@/lib/firebase/api-helpers";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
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
    const technicalSkills = cleanStringArray(body.technicalSkills, 60);

    if (technicalSkills.length === 0) {
      return NextResponse.json(
        { error: "At least one technical skill is required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    await db
      .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
      .doc("default")
      .set(
        {
          technicalSkills,
          updatedAt: now,
          updatedBy: authResult.session.uid,
        },
        { merge: true }
      );

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "TECHNICAL_SKILLS_CATALOG_UPDATED",
      resourceType: "system_settings",
      resourceId: "default",
      details: { count: technicalSkills.length },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ technicalSkills }, { status: 200 });
  } catch (error) {
    console.error("Failed to update technical skills catalog:", error);
    return NextResponse.json(
      { error: "Unable to save technical skills catalog." },
      { status: 500 }
    );
  }
}
