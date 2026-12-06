import { NextResponse } from "next/server";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { getDashboardSummary } from "@/lib/firebase/dashboard-server";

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
    const summary = await getDashboardSummary();
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("Dashboard summary fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch live dashboard metrics from Firestore." },
      { status: 500 }
    );
  }
}
