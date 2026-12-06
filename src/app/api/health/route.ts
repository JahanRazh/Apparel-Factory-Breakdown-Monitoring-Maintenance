import { NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export const runtime = "nodejs";

export async function GET() {
  const clientConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  );

  const adminConfigured = isFirebaseAdminConfigured();

  return NextResponse.json({
    status: "ok",
    system: "JK Garment AF-BMMS",
    phase: 1,
    firebase: {
      clientConfigured,
      adminConfigured,
    },
    timestamp: new Date().toISOString(),
  });
}
