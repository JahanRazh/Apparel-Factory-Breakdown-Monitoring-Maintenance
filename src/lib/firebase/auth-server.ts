import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "./admin";
import { FIRESTORE_COLLECTIONS, type AuditLogDocument } from "@/types/firestore";
import type { AuthenticatedSession, UserProfile, UserRole } from "@/types/auth";
import { isValidUserRole } from "@/lib/constants/roles";

export const SESSION_COOKIE_NAME =
  process.env.AUTH_SESSION_COOKIE_NAME || "af_bmms_session";

export async function getServerSession(): Promise<AuthenticatedSession | null> {
  if (!isFirebaseAdminConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return null;
  }

  try {
    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);

    const adminDb = getAdminDb();
    const userDoc = await adminDb
      .collection(FIRESTORE_COLLECTIONS.USERS)
      .doc(decoded.uid)
      .get();

    if (!userDoc.exists) {
      return null;
    }

    const data = userDoc.data() as Partial<UserProfile>;
    if (!data.isActive || data.status !== "active") {
      return null;
    }

    const role = isValidUserRole(data.role)
      ? data.role
      : isValidUserRole(decoded.role)
        ? decoded.role
        : null;

    if (!role) {
      return null;
    }

    return {
      uid: decoded.uid,
      email: data.email || decoded.email || "",
      role,
      fullName: data.fullName || decoded.name || "User",
      employeeNumber: data.employeeNumber || "-",
      isActive: Boolean(data.isActive),
      preferredLanguage: data.preferredLanguage === "si" ? "si" : "en",
    };
  } catch {
    return null;
  }
}

export async function requireServerSession(
  allowedRoles?: UserRole[]
): Promise<AuthenticatedSession> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    redirect("/dashboard?error=unauthorized");
  }

  return session;
}

export async function verifyRequestSession(
  allowedRoles?: UserRole[]
): Promise<
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; status: 401 | 403 | 503; error: string }
> {
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Firebase Admin SDK is not configured on the server.",
    };
  }

  const session = await getServerSession();
  if (!session) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Please sign in again.",
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      ok: false,
      status: 403,
      error: "Insufficient permissions for this operation.",
    };
  }

  return { ok: true, session };
}

export async function writeAuditLog(
  entry: Omit<AuditLogDocument, "createdAt" | "id">
): Promise<void> {
  try {
    const adminDb = getAdminDb();
    await adminDb.collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS).add({
      ...entry,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
