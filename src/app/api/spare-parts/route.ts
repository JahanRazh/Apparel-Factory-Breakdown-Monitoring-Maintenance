import { NextResponse, type NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRequestSession, writeAuditLog } from "@/lib/firebase/auth-server";
import {
  cleanString,
  cleanStringArray,
  getClientIp,
} from "@/lib/firebase/api-helpers";
import {
  FIRESTORE_COLLECTIONS,
  type SparePartDocument,
} from "@/types/firestore";

export const runtime = "nodejs";

export async function GET() {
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
    const db = getAdminDb();
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS)
      .orderBy("partCode", "asc")
      .get()
      .catch(() => db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).get());

    const parts: SparePartDocument[] = snap.docs.map((doc) => ({
      ...(doc.data() as SparePartDocument),
      id: doc.id,
    }));

    return NextResponse.json({ parts }, { status: 200 });
  } catch (error) {
    console.error("Failed to load spare parts:", error);
    return NextResponse.json(
      { error: "Unable to load spare parts." },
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
    const partCode = cleanString(body.partCode, 40).toUpperCase();
    const partName = cleanString(body.partName, 120);
    const category = cleanString(body.category, 80) || "General";
    const unit = cleanString(body.unit, 30) || "pcs";
    const location = cleanString(body.location, 100);
    const description = cleanString(body.description, 400);
    const compatibleMachineTypes = cleanStringArray(body.compatibleMachineTypes);
    const stockQuantity = Math.max(
      0,
      Math.round(Number(body.stockQuantity ?? 0))
    );
    const minStockLevel = Math.max(
      0,
      Math.round(Number(body.minStockLevel ?? 5))
    );
    const unitCost = Math.max(0, Number(body.unitCost ?? 0) || 0);

    if (!partCode || !partName) {
      return NextResponse.json(
        { error: "Part code and part name are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const dup = await db
      .collection(FIRESTORE_COLLECTIONS.SPARE_PARTS)
      .where("partCode", "==", partCode)
      .limit(1)
      .get();
    if (!dup.empty) {
      return NextResponse.json(
        { error: `Part code "${partCode}" already exists.` },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).doc();
    const partDoc: SparePartDocument = {
      id: docRef.id,
      partCode,
      partName,
      category,
      compatibleMachineTypes,
      unit,
      stockQuantity,
      minStockLevel,
      unitCost,
      location,
      description,
      stockMovements: [
        {
          id: `${docRef.id}-init`,
          type: "initial",
          quantityDelta: stockQuantity,
          previousStock: 0,
          newStock: stockQuantity,
          remarks: "Initial stock registration",
          actorId: authResult.session.uid,
          actorName: authResult.session.fullName,
          timestamp: nowIso,
        },
      ],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await docRef.set(partDoc);

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "SPARE_PART_CREATED",
      resourceType: "spare_part",
      resourceId: docRef.id,
      details: { partCode, partName, stockQuantity, minStockLevel },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ part: partDoc }, { status: 201 });
  } catch (error) {
    console.error("Failed to create spare part:", error);
    return NextResponse.json(
      { error: "Unable to register spare part." },
      { status: 500 }
    );
  }
}
