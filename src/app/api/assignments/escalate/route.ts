import { NextResponse } from "next/server";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { checkAndEscalateTimeouts } from "@/lib/assignments/assignment-service";

export const runtime = "nodejs";

export async function POST() {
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
    const escalated = await checkAndEscalateTimeouts(authResult.session);
    return NextResponse.json(
      { escalatedCount: escalated.length, escalated },
      { status: 200 }
    );
  } catch (error) {
    console.error("Timeout escalation check failed:", error);
    return NextResponse.json(
      { error: "Unable to check assignment timeouts." },
      { status: 500 }
    );
  }
}
