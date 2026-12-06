import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { DEFAULT_TECHNICAL_SKILLS } from "@/lib/constants/mechanics";
import { getSystemSettings } from "@/lib/repositories/settings-repository";
import {
  FIRESTORE_COLLECTIONS,
  type MechanicDocument,
  type ProductionModuleDocument,
} from "@/types/firestore";
import type { UserProfile } from "@/types/auth";
import { MechanicsClient } from "@/components/mechanics/MechanicsClient";

export const dynamic = "force-dynamic";

export default async function MechanicsPage() {
  await requireServerSession(["super_admin", "maintenance_manager"]);

  let mechanics: MechanicDocument[] = [];
  let modules: ProductionModuleDocument[] = [];
  let mechanicUsers: UserProfile[] = [];
  const settings = await getSystemSettings();

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [mechanicsSnap, modulesSnap, usersSnap] = await Promise.all([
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
  }

  return (
    <MechanicsClient
      initialMechanics={mechanics}
      modules={modules}
      mechanicUsers={mechanicUsers}
      initialSkillCatalog={
        settings.technicalSkills || DEFAULT_TECHNICAL_SKILLS
      }
    />
  );
}
