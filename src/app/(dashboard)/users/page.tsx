import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  FIRESTORE_COLLECTIONS,
  type ProductionModuleDocument,
  type RoleDocument,
} from "@/types/firestore";
import type { UserProfile } from "@/types/auth";
import { UserManagementClient } from "@/components/users/UserManagementClient";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  await requireServerSession(["super_admin"]);

  let users: UserProfile[] = [];
  let roles: RoleDocument[] = [];
  let modules: ProductionModuleDocument[] = [];

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [usersSnap, rolesSnap, modulesSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.USERS)
        .orderBy("createdAt", "desc")
        .get()
        .catch(() => db.collection(FIRESTORE_COLLECTIONS.USERS).get()),
      db.collection(FIRESTORE_COLLECTIONS.ROLES).get(),
      db.collection(FIRESTORE_COLLECTIONS.MODULES).get(),
    ]);

    users = usersSnap.docs.map((doc) => ({
      ...(doc.data() as UserProfile),
      uid: doc.id,
    }));

    roles = rolesSnap.docs.map((doc) => ({
      ...(doc.data() as RoleDocument),
      id: doc.id as RoleDocument["id"],
    }));

    modules = modulesSnap.docs.map((doc) => ({
      ...(doc.data() as ProductionModuleDocument),
      id: doc.id,
    }));
  }

  return (
    <UserManagementClient
      initialUsers={users}
      initialRoles={roles}
      modules={modules}
    />
  );
}
