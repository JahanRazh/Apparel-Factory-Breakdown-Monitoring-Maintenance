import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import { cleanString, getClientIp } from "@/lib/firebase/api-helpers";
import { isValidMachineStatus } from "@/lib/constants/machines";
import { FIRESTORE_COLLECTIONS, type MachineDocument } from "@/types/firestore";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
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
    const includeArchived =
      request.nextUrl.searchParams.get("includeArchived") === "true";

    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.MACHINES)
      .orderBy("createdAt", "desc")
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.MACHINES).get());

    const machines: MachineDocument[] = [];
    snap.forEach((doc) => {
      const data = doc.data() as MachineDocument;
      if (!includeArchived && data.isArchived) return;
      machines.push({ ...data, id: doc.id });
    });

    return NextResponse.json({ machines }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch machines:", error);
    return NextResponse.json(
      { error: "Failed to load machines." },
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
    const machineCode = cleanString(body.machineCode, 40).toUpperCase();
    const machineNumber = cleanString(body.machineNumber, 50);
    const machineType = cleanString(body.machineType, 80);
    const brand = cleanString(body.brand, 80);
    const model = cleanString(body.model, 80);
    const serialNumber = cleanString(body.serialNumber, 80);
    const moduleId = cleanString(body.moduleId, 80);
    const lineId = cleanString(body.lineId, 80);
    const installationDate = cleanString(body.installationDate, 30);
    const description = cleanString(body.description, 400);
    const status = isValidMachineStatus(body.status)
      ? body.status
      : "operational";

    if (!machineCode || !machineNumber || !machineType || !moduleId || !lineId) {
      return NextResponse.json(
        {
          error:
            "Machine ID, machine number, machine type, module, and production line are required.",
        },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    const duplicate = await db
      .collection(FIRESTORE_COLLECTIONS.MACHINES)
      .where("machineCode", "==", machineCode)
      .limit(1)
      .get();
    if (!duplicate.empty) {
      return NextResponse.json(
        { error: `Machine ID "${machineCode}" is already registered.` },
        { status: 409 }
      );
    }

    const [moduleSnap, lineSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.MODULES).doc(moduleId).get(),
      db.collection(FIRESTORE_COLLECTIONS.PRODUCTION_LINES).doc(lineId).get(),
    ]);

    if (!moduleSnap.exists || !lineSnap.exists) {
      return NextResponse.json(
        { error: "Selected production module or line does not exist." },
        { status: 404 }
      );
    }

    if (lineSnap.data()?.moduleId !== moduleId) {
      return NextResponse.json(
        { error: "Selected production line does not belong to the chosen module." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.MACHINES).doc();
    const machineDoc: MachineDocument = {
      id: docRef.id,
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
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(machineDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "MACHINE_CREATED",
      resourceType: "machine",
      resourceId: docRef.id,
      details: { machineCode, machineNumber, machineType, moduleId, lineId },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ machine: machineDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create machine:", error);
    return NextResponse.json(
      { error: "Unable to register sewing machine." },
      { status: 500 }
    );
  }
}
