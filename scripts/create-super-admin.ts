/**
 * Secure Super Admin Provisioning Script (Firebase Admin SDK)
 *
 * Usage:
 *   1. Configure .env.local with Firebase Admin credentials and SUPER_ADMIN_* values.
 *   2. Run: npm run setup:super-admin
 *
 * This script runs strictly in Node.js outside the browser bundle.
 * Public administrator registration is disabled by design.
 */

import fs from "node:fs";
import path from "node:path";
import { getAdminAuth, getAdminDb } from "../src/lib/firebase/admin";
import { FIRESTORE_COLLECTIONS } from "../src/types/firestore";

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function seedRolesAndSettings(adminUid: string, adminEmail: string) {
  const db = getAdminDb();
  const now = new Date().toISOString();

  const defaultRoles = [
    {
      id: "super_admin",
      name: "Super Admin",
      description: "Complete system, user, configuration, and maintenance control.",
      permissions: ["*"],
    },
    {
      id: "maintenance_manager",
      name: "Maintenance Manager",
      description: "Manage mechanics, skills, breakdowns, assignments, and spare parts approvals.",
      permissions: [
        "mechanics:manage",
        "breakdowns:manage",
        "assignments:manage",
        "spare_parts:approve",
        "reports:view",
      ],
    },
    {
      id: "supervisor",
      name: "Supervisor",
      description: "Report breakdowns, monitor assigned modules, assign/verify repairs.",
      permissions: [
        "breakdowns:create",
        "breakdowns:verify",
        "modules:view",
        "assignments:manage",
        "reports:module",
      ],
    },
    {
      id: "operator",
      name: "Operator",
      description: "Report machine breakdowns and monitor breakdown status.",
      permissions: ["breakdowns:create", "breakdowns:view_own"],
    },
    {
      id: "mechanic",
      name: "Mechanic",
      description: "Accept/reject assignments, log repairs, and request spare parts.",
      permissions: [
        "assignments:respond",
        "repairs:update",
        "spare_parts:request",
      ],
    },
  ];

  for (const role of defaultRoles) {
    const ref = db.collection(FIRESTORE_COLLECTIONS.ROLES).doc(role.id);
    const snap = await ref.get();
    if (!snap.exists) {
      await ref.set({
        ...role,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const settingsRef = db
    .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
    .doc("default");
  const settingsSnap = await settingsRef.get();
  if (!settingsSnap.exists) {
    await settingsRef.set({
      id: "default",
      factoryName: "JK Garment",
      systemAbbreviation: "AF-BMMS",
      defaultLanguage: "en",
      assignmentWeights: {
        skillMatch: 40,
        availability: 25,
        proximity: 20,
        workload: 15,
      },
      assignmentTimeoutMinutes: 10,
      requireSupervisorVerification: true,
      autoAssignmentEnabled: true,
      updatedAt: now,
      updatedBy: adminUid,
    });
  }

  await db.collection(FIRESTORE_COLLECTIONS.AUDIT_LOGS).add({
    actorId: adminUid,
    actorEmail: adminEmail,
    actorRole: "super_admin",
    action: "SUPER_ADMIN_PROVISIONED",
    resourceType: "user",
    resourceId: adminUid,
    details: { source: "cli_setup_script" },
    createdAt: now,
  });
}

async function main() {
  const rootDir = process.cwd();
  loadEnvFile(path.join(rootDir, ".env.local"));
  loadEnvFile(path.join(rootDir, ".env"));

  const email = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || "";
  const fullName =
    (process.env.SUPER_ADMIN_NAME || "System Super Administrator").trim();
  const employeeNumber =
    (process.env.SUPER_ADMIN_EMPLOYEE_ID || "JKG-ADM-001").trim();

  if (!email || !email.includes("@")) {
    throw new Error("Missing or invalid SUPER_ADMIN_EMAIL in .env.local");
  }
  if (password.length < 8) {
    throw new Error(
      "SUPER_ADMIN_PASSWORD must be at least 8 characters long in .env.local"
    );
  }

  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();

  let uid: string;
  try {
    const existing = await adminAuth.getUserByEmail(email);
    uid = existing.uid;
    await adminAuth.updateUser(uid, {
      password,
      displayName: fullName,
      disabled: false,
      emailVerified: true,
    });
    console.log(`Updated existing Firebase Auth user: ${email} (${uid})`);
  } catch (lookupError: unknown) {
    const code =
      lookupError &&
      typeof lookupError === "object" &&
      "code" in lookupError
        ? String((lookupError as { code?: unknown }).code)
        : "";

    if (code === "auth/configuration-not-found") {
      throw new Error(
        "Firebase Authentication is not initialized for this project. Open Firebase Console -> Build -> Authentication -> click 'Get started' and enable 'Email/Password'."
      );
    }

    if (code !== "auth/user-not-found") {
      throw lookupError;
    }

    const created = await adminAuth.createUser({
      email,
      password,
      displayName: fullName,
      emailVerified: true,
      disabled: false,
    });
    uid = created.uid;
    console.log(`Created new Firebase Auth user: ${email} (${uid})`);
  }

  await adminAuth.setCustomUserClaims(uid, {
    role: "super_admin",
    isActive: true,
  });

  const now = new Date().toISOString();
  const userRef = adminDb.collection(FIRESTORE_COLLECTIONS.USERS).doc(uid);
  const existingProfile = await userRef.get();

  await userRef.set(
    {
      uid,
      email,
      fullName,
      employeeNumber,
      role: "super_admin",
      assignedModuleIds: [],
      isActive: true,
      status: "active",
      preferredLanguage: "en",
      createdAt: existingProfile.exists
        ? existingProfile.data()?.createdAt || now
        : now,
      updatedAt: now,
    },
    { merge: true }
  );

  await seedRolesAndSettings(uid, email);

  console.log("Super Admin Firestore profile, RBAC roles, and system_settings initialized.");
  console.log(`Login email: ${email}`);
  console.log("IMPORTANT: Remove SUPER_ADMIN_PASSWORD from .env.local after initial login.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Super Admin setup failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
