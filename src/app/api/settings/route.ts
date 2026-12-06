import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
} from "@/lib/firebase/api-helpers";
import { DEFAULT_MACHINE_TYPES } from "@/lib/constants/machines";
import {
  FIRESTORE_COLLECTIONS,
  type SystemSettingsDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
      .doc("default")
      .get();

    const data = snap.exists
      ? (snap.data() as Partial<SystemSettingsDocument>)
      : {};

    const settings: SystemSettingsDocument = {
      id: "default",
      factoryName: data.factoryName || "JK Garment",
      systemAbbreviation: data.systemAbbreviation || "AF-BMMS",
      defaultLanguage: data.defaultLanguage === "si" ? "si" : "en",
      machineTypes:
        Array.isArray(data.machineTypes) && data.machineTypes.length > 0
          ? data.machineTypes
          : DEFAULT_MACHINE_TYPES,
      assignmentMode:
        data.assignmentMode ||
        ((data.autoAssignmentEnabled ?? true) ? "automatic" : "manual"),
      assignmentWeights: data.assignmentWeights || {
        skillMatch: 40,
        availability: 25,
        proximity: 20,
        workload: 15,
      },
      assignmentTimeoutMinutes: data.assignmentTimeoutMinutes ?? 10,
      requireSupervisorVerification:
        data.requireSupervisorVerification ?? true,
      autoAssignmentEnabled: data.autoAssignmentEnabled ?? true,
      updatedAt: data.updatedAt || new Date().toISOString(),
      updatedBy: data.updatedBy || "system",
    };

    return NextResponse.json({ settings }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch settings:", error);
    return NextResponse.json(
      { error: "Unable to load system settings." },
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
    const db = getAdminDb();
    const ref = db
      .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
      .doc("default");
    const snap = await ref.get();
    const existing = (snap.data() || {}) as Partial<SystemSettingsDocument>;

    const factoryName =
      body.factoryName !== undefined
        ? cleanString(body.factoryName, 120)
        : existing.factoryName || "JK Garment";
    const systemAbbreviation =
      body.systemAbbreviation !== undefined
        ? cleanString(body.systemAbbreviation, 30)
        : existing.systemAbbreviation || "AF-BMMS";
    const defaultLanguage =
      body.defaultLanguage !== undefined
        ? body.defaultLanguage === "si"
          ? "si"
          : "en"
        : existing.defaultLanguage || "en";
    const machineTypes =
      body.machineTypes !== undefined
        ? cleanStringArray(body.machineTypes, 40)
        : existing.machineTypes || DEFAULT_MACHINE_TYPES;
    const assignmentTimeoutMinutes =
      body.assignmentTimeoutMinutes !== undefined
        ? Math.max(1, Math.min(120, Math.round(Number(body.assignmentTimeoutMinutes) || 10)))
        : existing.assignmentTimeoutMinutes ?? 10;
    const requireSupervisorVerification =
      body.requireSupervisorVerification !== undefined
        ? Boolean(body.requireSupervisorVerification)
        : existing.requireSupervisorVerification ?? true;
    const autoAssignmentEnabled =
      body.autoAssignmentEnabled !== undefined
        ? Boolean(body.autoAssignmentEnabled)
        : existing.autoAssignmentEnabled ?? true;

    const rawMode = body.assignmentMode;
    const assignmentMode =
      rawMode === "automatic" ||
      rawMode === "supervisor_approval" ||
      rawMode === "manual"
        ? rawMode
        : existing.assignmentMode ||
          (autoAssignmentEnabled ? "automatic" : "manual");

    let assignmentWeights = existing.assignmentWeights || {
      skillMatch: 40,
      availability: 25,
      proximity: 20,
      workload: 15,
    };
    if (body.assignmentWeights && typeof body.assignmentWeights === "object") {
      const w = body.assignmentWeights as Record<string, unknown>;
      const skillMatch = Math.max(0, Math.round(Number(w.skillMatch ?? 40)));
      const availability = Math.max(
        0,
        Math.round(Number(w.availability ?? 25))
      );
      const proximity = Math.max(0, Math.round(Number(w.proximity ?? 20)));
      const workload = Math.max(0, Math.round(Number(w.workload ?? 15)));
      if (skillMatch + availability + proximity + workload !== 100) {
        return NextResponse.json(
          { error: "Smart assignment weights must total exactly 100%." },
          { status: 400 }
        );
      }
      assignmentWeights = { skillMatch, availability, proximity, workload };
    }

    if (!factoryName || machineTypes.length === 0) {
      return NextResponse.json(
        { error: "Factory name and at least one machine type are required." },
        { status: 400 }
      );
    }

    const updated: SystemSettingsDocument = {
      id: "default",
      factoryName,
      systemAbbreviation,
      defaultLanguage,
      machineTypes,
      assignmentMode,
      assignmentWeights,
      assignmentTimeoutMinutes,
      requireSupervisorVerification,
      autoAssignmentEnabled: assignmentMode !== "manual",
      updatedAt: new Date().toISOString(),
      updatedBy: authResult.session.uid,
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "SYSTEM_SETTINGS_UPDATED",
      resourceType: "system_settings",
      resourceId: "default",
      details: {
        factoryName,
        machineTypesCount: machineTypes.length,
        assignmentTimeoutMinutes,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ settings: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to save settings:", error);
    return NextResponse.json(
      { error: "Unable to save system settings." },
      { status: 500 }
    );
  }
}
