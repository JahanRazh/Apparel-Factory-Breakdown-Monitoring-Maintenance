import { NextResponse } from "next/server";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { getAuditLogs } from "@/lib/repositories/operations-repository";

export const runtime = "nodejs";

export async function GET() {
  const authResult = await verifyRequestSession(["super_admin"]);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    const logs = await getAuditLogs(200);
    return NextResponse.json({ logs }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch audit logs:", error);
    return NextResponse.json(
      { error: "Unable to load audit logs." },
      { status: 500 }
    );
  }
}
