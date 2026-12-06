import { NextResponse, type NextRequest } from "next/server";
import { verifyRequestSession } from "@/lib/firebase/auth-server";
import { getFactoryReportsData } from "@/lib/repositories/operations-repository";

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
    const fromDate = request.nextUrl.searchParams.get("from") || undefined;
    const toDate = request.nextUrl.searchParams.get("to") || undefined;
    const moduleId = request.nextUrl.searchParams.get("moduleId") || undefined;

    const { analytics } = await getFactoryReportsData({
      fromDate,
      toDate,
      moduleId,
    });

    return NextResponse.json({ analytics }, { status: 200 });
  } catch (error) {
    console.error("Failed to generate analytics report:", error);
    return NextResponse.json(
      { error: "Unable to build analytics reports." },
      { status: 500 }
    );
  }
}
