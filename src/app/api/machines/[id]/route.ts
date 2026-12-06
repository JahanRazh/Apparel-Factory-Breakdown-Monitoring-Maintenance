import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import { isValidMachineStatus } from "@/lib/constants/machines";
import { FIRESTORE_COLLECTIONS, type MachineDocument } from "@/types/firestore";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const db = getAdminDb();

    const ref = db.collection(FIRESTORE_COLLECTIONS.MACHINES).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Machine not found." }, { status: 404 });
    }

    const existing = snap.data() as MachineDocument;

    // Maintenance Managers can update operational status, while Super Admin can edit all fields
    const isSuperAdmin = authResult.session.role === "super_admin";

    const machineCode =
      isSuperAdmin && body.machineCode !== undefined
        ? cleanString(body.machineCode, 40).toUpperCase()
        : existing.machineCode;
    const machineNumber =
      isSuperAdmin && body.machineNumber !== undefined
        ? cleanString(body.machineNumber, 50)
        : existing.machineNumber;
    const machineType =
      isSuperAdmin && body.machineType !== undefined
        ? cleanString(body.machineType, 80)
        : existing.machineType;
    const brand =
      isSuperAdmin && body.brand !== undefined
        ? cleanString(body.brand, 80)
        : existing.brand;
    const model =
      isSuperAdmin && body.model !== undefined
        ? cleanString(body.model, 80)
        : existing.model;
    const serialNumber =
      isSuperAdmin && body.serialNumber !== undefined
        ? cleanString(body.serialNumber, 80)
        : existing.serialNumber;
    const moduleId =
      isSuperAdmin && body.moduleId !== undefined
        ? cleanString(body.moduleId, 80)
        : existing.moduleId;
    const lineId =
      isSuperAdmin && body.lineId !== undefined
        ? cleanString(body.lineId, 80)
        : existing.lineId;
    const installationDate =
      isSuperAdmin && body.installationDate !== undefined
        ? cleanString(body.installationDate, 30)
        : existing.installationDate;
    const description =
      isSuperAdmin && body.description !== undefined
        ? cleanString(body.description, 400)
        : existing.description;

    const isArchived =
      isSuperAdmin && body.isArchived !== undefined
        ? Boolean(body.isArchived)
        : existing.isArchived;

    const status =
      body.status !== undefined
        ? isValidMachineStatus(body.status)
          ? body.status
          : existing.status
        : isArchived
          ? "inactive"
          : existing.status;

    if (!machineCode || !machineNumber || !machineType || !moduleId || !lineId) {
      return NextResponse.json(
        { error: "Machine ID, number, type, module, and line are required." },
        { status: 400 }
      );
    }

    if (machineCode !== existing.machineCode) {
      const duplicate = await db
        .collection(FIRESTORE_COLLECTIONS.MACHINES)
        .where("machineCode", "==", machineCode)
        .limit(1)
        .get();
      if (!duplicate.empty && duplicate.docs[0].id !== id) {
        return NextResponse.json(
          { error: `Machine ID "${machineCode}" is already registered.` },
          { status: 409 }
        );
      }
    }

    if (moduleId !== existing.moduleId || lineId !== existing.lineId) {
      const lineSnap = await db
        .collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES)
        .doc(lineId)
        .get();
      if (!lineSnap.exists || lineSnap.data()?.moduleId !== moduleId) {
        return NextResponse.json(
          { error: "Selected production line does not belong to the module." },
          { status: 400 }
        );
      }
    }

    const updated: MachineDocument = {
      ...existing,
      id,
      machineCode,
      machineNumber,
      machineType,
      brand,
      model,
      serialNumber,
      moduleId,
      lineId,
      status,
      installationDate,
      description,
      isArchived,
      updatedAt: new Date().toISOString(),
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: isArchived !== existing.isArchived
        ? isArchived
          ? "MACHINE_ARCHIVED"
          : "MACHINE_RESTORED"
        : "MACHINE_UPDATED",
      resourceType: "machine",
      resourceId: id,
      details: {
        machineCode,
        status,
        moduleId,
        lineId,
        isArchived,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ machine: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to update machine:", error);
    return NextResponse.json(
      { error: "Unable to update machine." },
      { status: 500 }
    );
  }
}
