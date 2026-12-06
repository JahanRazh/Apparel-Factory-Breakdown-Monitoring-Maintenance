import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_TECHNICAL_SKILLS } from "@/lib/constants/mechanics";
import {
  FIRESTORE_COLLECTIONS,
  type MechanicDocument,
  type ProductionModuleDocument,
  type SystemSettingsDocument,
} from "@/types/firestore";
import type { UserProfile } from "@/types/auth";
import { MechanicsClient } from "@/components/mechanics/MechanicsClient";

export const dynamic = "force-dynamic";

export default async function MechanicsPage() {
  await requireServerSession(["super_admin", "maintenance_manager"]);

  let mechanics: MechanicDocument[] = [];
  let modules: ProductionModuleDocument[] = [];
  let mechanicUsers: UserProfile[] = [];
  let skillCatalog = DEFAULT_TECHNICAL_SKILLS;

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [mechanicsSnap, modulesSnap, usersSnap, settingsSnap] =
      await Promise.all([
        db
          .collection(FIRESTORE_COLLECTIONS.MECHANICS)
          .orderBy("createdAt", "desc")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.MECHANICS).get()),
        db
          .collection(FIRESTORE_COLLECTIONS.MODULES)
          .orderBy("code", "asc")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.MODULES).get()),
        db
          .collection(FIRESTORE_COLLECTIONS.USERS)
          .where("role", "==", "mechanic")
          .get()
          .catch(() => db.collection(FIRESTORE_COLLECTIONS.USERS).get()),
        db
          .collection(FIRESTORE_COLLECTIONS.SYSTEM_SETTINGS)
          .doc("default")
          .get(),
      ]);

    mechanics = mechanicsSnap.docs.map((doc) => ({
      ...(doc.data() as MechanicDocument),
      id: doc.id,
    }));

    modules = modulesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    }));

    mechanicUsers = usersSnap.docs
      .map((doc) => ({ ...(doc.data() as UserProfile), uid: doc.id }))
      .filter((u) => u.role === "mechanic" && u.isActive);

    const settingsData = settingsSnap.data() as
      | Partial<SystemSettingsDocument>
      | undefined;
    if (
      Array.isArray(settingsData?.technicalSkills) &&
      settingsData.technicalSkills.length > 0
    ) {
      skillCatalog = settingsData.technicalSkills;
    } else if (
      Array.isArray(settingsData?.machineTypes) &&
      settingsData.machineTypes.length > 0
    ) {
      skillCatalog = Array.from(
        new Set([...settingsData.machineTypes, ...DEFAULT_TECHNICAL_SKILLS])
      );
    }
  }

  return (
    <MechanicsClient
      initialMechanics={mechanics}
      modules={modules}
      mechanicUsers={mechanicUsers}
      initialSkillCatalog={skillCatalog}
    />
  );
}
