import { NextResponse, type NextRequest } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/firebase/admin";
import {
  SESSION_COOKIE_NAME,
  getServerSession,
  writeAuditLog,
} from "@/lib/firebase/auth-server";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";
import { isValidUserRole } from "@/lib/constants/roles";
import type { AuthenticatedSession, UserProfile } from "@/types/auth";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, session: null },
      { status: 401 }
    );
  }
  return NextResponse.json({ authenticated: true, session }, { status: 200 });
}

export async function POST(request: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      {
        errorCode: "firebase_not_configured",
        error: "Firebase Admin SDK is not configured on the server.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      idToken?: unknown;
      rememberMe?: unknown;
    };

    if (typeof body.idToken !== "string" || body.idToken.trim().length === 0) {
      return NextResponse.json(
        { errorCode: "invalid_request", error: "Missing Firebase ID token." },
        { status: 400 }
      );
    }

    const rememberMe = Boolean(body.rememberMe);
    const defaultDays = Number(process.env.AUTH_SESSION_DAYS_DEFAULT || 1);
    const rememberDays = Number(process.env.AUTH_SESSION_DAYS_REMEMBER || 14);
    const clampedDays = Math.min(
      14,
      Math.max(1, rememberMe ? rememberDays : defaultDays)
    );
    const expiresInMs = clampedDays * 24 * 60 * 60 * 1000;

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(body.idToken, true);

    const adminDb = getAdminDb();
    const userRef = adminDb
      .collection(FIRESTORE_COLLECTIONS.USERS)
      .doc(decoded.uid);
    const userSnap = await userRef.get();

    // Never auto-provision or allow public registration on login
    if (!userSnap.exists) {
      return NextResponse.json(
        {
          errorCode: "account_not_provisioned",
          error:
            "Account has not been provisioned in AF-BMMS. Contact the Super Administrator.",
        },
        { status: 403 }
      );
    }

    const userData = userSnap.data() as Partial<UserProfile>;
    if (!userData.isActive || userData.status !== "active") {
      return NextResponse.json(
        {
          errorCode: "account_disabled",
          error: "This user account is inactive or suspended.",
        },
        { status: 403 }
      );
    }

    const role = isValidUserRole(userData.role)
      ? userData.role
      : isValidUserRole(decoded.role)
        ? decoded.role
        : null;

    if (!role) {
      return NextResponse.json(
        {
          errorCode: "account_not_provisioned",
          error: "No valid RBAC role assigned to this account.",
        },
        { status: 403 }
      );
    }

    // Ensure custom claims match Firestore role so Firestore Security Rules stay in sync
    if (decoded.role !== role) {
      await adminAuth.setCustomUserClaims(decoded.uid, {
        role,
        isActive: true,
      });
    }

    const sessionCookie = await adminAuth.createSessionCookie(body.idToken, {
      expiresIn: expiresInMs,
    });

    const nowIso = new Date().toISOString();
    await userRef.set(
      {
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    const session: AuthenticatedSession = {
      uid: decoded.uid,
      email: userData.email || decoded.email || "",
      role,
      fullName: userData.fullName || decoded.name || "Administrator",
      employeeNumber: userData.employeeNumber || "-",
      isActive: true,
      preferredLanguage: userData.preferredLanguage === "si" ? "si" : "en",
    };

    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

    await writeAuditLog({
      actorId: session.uid,
      actorEmail: session.email,
      actorRole: session.role,
      action: "AUTH_LOGIN",
      resourceType: "session",
      resourceId: session.uid,
      details: { rememberMe, sessionDays: clampedDays },
      ipAddress,
    });

    const response = NextResponse.json(
      { authenticated: true, session },
      { status: 200 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(expiresInMs / 1000),
    });

    return response;
  } catch (error) {
    console.error("Session creation error:", error);
    return NextResponse.json(
      {
        errorCode: "session_failed",
        error: "Unable to verify Firebase token or create session.",
      },
      { status: 401 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const existingSession = await getServerSession();

  if (existingSession && isFirebaseAdminConfigured()) {
    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

    await writeAuditLog({
      actorId: existingSession.uid,
      actorEmail: existingSession.email,
      actorRole: existingSession.role,
      action: "AUTH_LOGOUT",
      resourceType: "session",
      resourceId: existingSession.uid,
      ipAddress,
    });
  }

  const response = NextResponse.json({ authenticated: false }, { status: 200 });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}
