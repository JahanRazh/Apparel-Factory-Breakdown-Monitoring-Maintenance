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
  type SparePartStockMovement,
} from "@/types/firestore";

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

    const ref = db.collection(FIRESTORE_COLLECTIONS.SPARE_PARTS).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { error: "Spare part not found." },
        { status: 404 }
      );
    }

    const existing = { ...(snap.data() as SparePartDocument), id: snap.id };
    const nowIso = new Date().toISOString();

    // Stock adjustment / restock flow
    if (body.stockDelta !== undefined) {
      const delta = Math.round(Number(body.stockDelta) || 0);
      if (delta === 0) {
        return NextResponse.json(
          { error: "Quantity change cannot be zero." },
          { status: 400 }
        );
      }
      const nextStock = existing.stockQuantity + delta;
      if (nextStock < 0) {
        return NextResponse.json(
          { error: "Resulting stock quantity cannot be negative." },
          { status: 400 }
        );
      }

      const movementType: SparePartStockMovement["type"] =
        delta > 0 ? "restock" : "adjustment";
      const movement: SparePartStockMovement = {
        id: `${id}-${Date.now()}`,
        type: movementType,
        quantityDelta: delta,
        previousStock: existing.stockQuantity,
        newStock: nextStock,
        remarks:
          cleanString(body.remarks, 300) ||
          (delta > 0 ? "Stock replenished" : "Manual stock adjustment"),
        actorId: authResult.session.uid,
        actorName: authResult.session.fullName,
        timestamp: nowIso,
      };

      const nextMovements = [
        movement,
        ...(existing.stockMovements || []),
      ].slice(0, 50);

      await ref.set(
        {
          stockQuantity: nextStock,
          stockMovements: nextMovements,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await writeAuditLog({
        actorId: authResult.session.uid,
        actorEmail: authResult.session.email,
        actorRole: authResult.session.role,
        action: "SPARE_PART_STOCK_UPDATED",
        resourceType: "spare_part",
        resourceId: id,
        details: {
          partCode: existing.partCode,
          delta,
          previousStock: existing.stockQuantity,
          newStock: nextStock,
        },
        ipAddress: getClientIp(request),
      });

      return NextResponse.json(
        {
          part: {
            ...existing,
            stockQuantity: nextStock,
            stockMovements: nextMovements,
            updatedAt: nowIso,
          },
        },
        { status: 200 }
      );
    }

    // Metadata update flow
    const partName =
      body.partName !== undefined
        ? cleanString(body.partName, 120)
        : existing.partName;
    const category =
      body.category !== undefined
        ? cleanString(body.category, 80)
        : existing.category;
    const unit =
      body.unit !== undefined ? cleanString(body.unit, 30) : existing.unit;
    const location =
      body.location !== undefined
        ? cleanString(body.location, 100)
        : existing.location;
    const description =
      body.description !== undefined
        ? cleanString(body.description, 400)
        : existing.description;
    const minStockLevel =
      body.minStockLevel !== undefined
        ? Math.max(0, Math.round(Number(body.minStockLevel) || 0))
        : existing.minStockLevel;
    const unitCost =
      body.unitCost !== undefined
        ? Math.max(0, Number(body.unitCost) || 0)
        : existing.unitCost;
    const compatibleMachineTypes =
      body.compatibleMachineTypes !== undefined
        ? cleanStringArray(body.compatibleMachineTypes)
        : existing.compatibleMachineTypes || [];

    if (!partName) {
      return NextResponse.json(
        { error: "Part name is required." },
        { status: 400 }
      );
    }

    const updated: SparePartDocument = {
      ...existing,
      partName,
      category,
      unit,
      location,
      description,
      minStockLevel,
      unitCost,
      compatibleMachineTypes,
      updatedAt: nowIso,
    };

    await ref.set(updated, { merge: true });

    await writeAuditLog({
      actorId: authResult.session.uid,
      actorEmail: authResult.session.email,
      actorRole: authResult.session.role,
      action: "SPARE_PART_UPDATED",
      resourceType: "spare_part",
      resourceId: id,
      details: { partCode: existing.partCode, partName },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ part: updated }, { status: 200 });
  } catch (error) {
    console.error("Failed to update spare part:", error);
    return NextResponse.json(
      { error: "Unable to update spare part." },
      { status: 500 }
    );
  }
}
