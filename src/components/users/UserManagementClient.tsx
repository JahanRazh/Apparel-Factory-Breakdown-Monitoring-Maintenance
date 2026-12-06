"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { USER_ROLES } from "@/lib/constants/roles";
import { SYSTEM_PERMISSIONS } from "@/lib/constants/permissions";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { SupportedLanguage, UserProfile, UserRole } from "@/types/auth";
import type { ProductionModuleDocument, RoleDocument } from "@/types/firestore";

interface UserManagementClientProps {
  initialUsers: UserProfile[];
  initialRoles: RoleDocument[];
  modules: ProductionModuleDocument[];
}

interface UserFormState {
  email: string;
  password: string;
  fullName: string;
  employeeNumber: string;
  role: UserRole;
  assignedModuleIds: string[];
  phoneNumber: string;
  preferredLanguage: SupportedLanguage;
  isActive: boolean;
}

const DEFAULT_USER_FORM: UserFormState = {
  email: "",
  password: "",
  fullName: "",
  employeeNumber: "",
  role: "operator",
  assignedModuleIds: [],
  phoneNumber: "",
  preferredLanguage: "en",
  isActive: true,
};

export function UserManagementClient({
  initialUsers,
  initialRoles,
  modules,
}: UserManagementClientProps) {
  const { dict, t } = useLanguage();
  const { session } = useAuth();

  const [activeTab, setActiveTab] = useState<"users" | "roles">("users");
  const [users, setUsers] = useState<UserProfile[]>(initialUsers);
  const [roles, setRoles] = useState<RoleDocument[]>(initialRoles);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Modals & Alerts
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [userForm, setUserForm] = useState<UserFormState>(DEFAULT_USER_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingUid, setTogglingUid] = useState<string | null>(null);

  // Role permission editing
  const [editingRole, setEditingRole] = useState<RoleDocument | null>(null);
  const [roleDescription, setRoleDescription] = useState("");
  const [rolePermissions, setRolePermissions] = useState<string[]>([]);
  const [savingRole, setSavingRole] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);

  const moduleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const mod of modules) {
      map.set(mod.id, `${mod.code} - ${mod.name}`);
    }
    return map;
  }, [modules]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter === "active" && !u.isActive) return false;
      if (statusFilter === "inactive" && u.isActive) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeNumber.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setUserForm(DEFAULT_USER_FORM);
    setShowPassword(false);
    setFormError(null);
    setUserModalOpen(true);
  };

  const openEditModal = (user: UserProfile) => {
    setEditingUser(user);
    setUserForm({
      email: user.email,
      password: "",
      fullName: user.fullName,
      employeeNumber: user.employeeNumber,
      role: user.role,
      assignedModuleIds: user.assignedModuleIds || [],
      phoneNumber: user.phoneNumber || "",
      preferredLanguage: user.preferredLanguage === "si" ? "si" : "en",
      isActive: user.isActive,
    });
    setFormError(null);
    setUserModalOpen(true);
  };

  const toggleModuleSelection = (moduleId: string) => {
    setUserForm((prev) => {
      const exists = prev.assignedModuleIds.includes(moduleId);
      return {
        ...prev,
        assignedModuleIds: exists
          ? prev.assignedModuleIds.filter((id) => id !== moduleId)
          : [...prev.assignedModuleIds, moduleId],
      };
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!userForm.fullName.trim() || !userForm.employeeNumber.trim()) {
      setFormError("Full name and employee number are required.");
      return;
    }

    if (!editingUser) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userForm.email.trim())) {
        setFormError(dict.auth.validation.emailInvalid);
        return;
      }
      if (userForm.password.length < 8) {
        setFormError(dict.users.passwordHint);
        return;
      }
    }

    setSavingUser(true);
    try {
      if (editingUser) {
        const res = await fetch(`/api/users/${editingUser.uid}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: userForm.fullName.trim(),
            employeeNumber: userForm.employeeNumber.trim(),
            role: userForm.role,
            assignedModuleIds: userForm.assignedModuleIds,
            phoneNumber: userForm.phoneNumber.trim(),
            preferredLanguage: userForm.preferredLanguage,
            isActive: userForm.isActive,
          }),
        });
        const data = (await res.json()) as { user?: UserProfile; error?: string };
        if (!res.ok || !data.user) {
          setFormError(data.error || "Failed to update user.");
          return;
        }
        setUsers((prev) =>
          prev.map((u) => (u.uid === data.user!.uid ? data.user! : u))
        );
        setBanner({
          variant: "success",
          message: `Updated account for ${data.user.fullName}.`,
        });
      } else {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: userForm.email.trim(),
            password: userForm.password,
            fullName: userForm.fullName.trim(),
            employeeNumber: userForm.employeeNumber.trim(),
            role: userForm.role,
            assignedModuleIds: userForm.assignedModuleIds,
            phoneNumber: userForm.phoneNumber.trim(),
            preferredLanguage: userForm.preferredLanguage,
            isActive: userForm.isActive,
          }),
        });
        const data = (await res.json()) as { user?: UserProfile; error?: string };
        if (!res.ok || !data.user) {
          setFormError(data.error || "Failed to create user.");
          return;
        }
        setUsers((prev) => [data.user!, ...prev]);
        setBanner({
          variant: "success",
          message: `Created account for ${data.user.fullName} (${data.user.email}).`,
        });
      }
      setUserModalOpen(false);
    } catch {
      setFormError("Network error while saving user account.");
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleActive = async (user: UserProfile) => {
    setBanner(null);
    setTogglingUid(user.uid);
    try {
      const res = await fetch(`/api/users/${user.uid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to update account status.",
        });
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.uid === data.user!.uid ? data.user! : u))
      );
      setBanner({
        variant: "success",
        message: `${data.user.fullName} is now ${data.user.isActive ? "active" : "inactive"}.`,
      });
    } catch {
      setBanner({ variant: "error", message: "Network error updating status." });
    } finally {
      setTogglingUid(null);
    }
  };

  const openRoleModal = (role: RoleDocument) => {
    setEditingRole(role);
    setRoleDescription(role.description);
    setRolePermissions(role.permissions || []);
    setRoleFormError(null);
  };

  const togglePermissionKey = (key: string) => {
    setRolePermissions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole) return;
    setRoleFormError(null);
    setSavingRole(true);
    try {
      const res = await fetch("/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingRole.id,
          description: roleDescription.trim(),
          permissions: rolePermissions,
        }),
      });
      const data = (await res.json()) as { role?: RoleDocument; error?: string };
      if (!res.ok || !data.role) {
        setRoleFormError(data.error || "Failed to update role.");
        return;
      }
      setRoles((prev) =>
        prev.map((r) => (r.id === data.role!.id ? data.role! : r))
      );
      setBanner({
        variant: "success",
        message: `Updated permissions for ${t(USER_ROLES[data.role.id].labelKey)}.`,
      });
      setEditingRole(null);
    } catch {
      setRoleFormError("Network error while saving role permissions.");
    } finally {
      setSavingRole(false);
    }
  };

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, typeof SYSTEM_PERMISSIONS>();
    for (const perm of SYSTEM_PERMISSIONS) {
      const existing = groups.get(perm.group) || [];
      existing.push(perm);
      groups.set(perm.group, existing);
    }
    return Array.from(groups.entries());
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.users.title}
        subtitle={dict.users.subtitle}
        actions={
          activeTab === "users" && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <UserPlus className="h-4 w-4" />
              {dict.users.addUser}
            </button>
          )
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "users"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Users className="h-4 w-4" />
          {dict.users.usersTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {users.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("roles")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "roles"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Shield className="h-4 w-4" />
          {dict.users.rolesTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {roles.length}
          </span>
        </button>
      </div>

      {activeTab === "users" ? (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={dict.actions.searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label={dict.users.role}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">{dict.actions.filterAll} ({dict.users.role})</option>
              {(Object.keys(USER_ROLES) as UserRole[]).map((roleKey) => (
                <option key={roleKey} value={roleKey}>
                  {t(USER_ROLES[roleKey].labelKey)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "active" | "inactive")
              }
              aria-label={dict.users.status}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">{dict.actions.filterAll} ({dict.users.status})</option>
              <option value="active">{dict.common.active}</option>
              <option value="inactive">{dict.actions.inactive}</option>
            </select>
          </div>

          {/* Users Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            {filteredUsers.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title={
                    users.length === 0
                      ? dict.users.emptyTitle
                      : dict.actions.noMatchingRecords
                  }
                  description={dict.users.emptyDesc}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{dict.users.fullName}</th>
                      <th className="px-4 py-3">{dict.users.employeeNumber}</th>
                      <th className="px-4 py-3">{dict.users.role}</th>
                      <th className="px-4 py-3">{dict.users.assignedModules}</th>
                      <th className="px-4 py-3">{dict.users.status}</th>
                      <th className="px-4 py-3 text-right">
                        {dict.actions.actionColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((user) => {
                      const roleMeta = USER_ROLES[user.role];
                      const isSelf = session?.uid === user.uid;
                      return (
                        <tr
                          key={user.uid}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {user.fullName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {user.email}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                            {user.employeeNumber}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}
                            >
                              {t(roleMeta.labelKey)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {user.assignedModuleIds &&
                            user.assignedModuleIds.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {user.assignedModuleIds.map((modId) => (
                                  <span
                                    key={modId}
                                    className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium dark:bg-slate-800"
                                  >
                                    {moduleNameMap.get(modId) || modId}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                user.isActive
                                  ? "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                  : "bg-slate-500/10 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  user.isActive
                                    ? "bg-emerald-500"
                                    : "bg-slate-400"
                                }`}
                              />
                              {user.isActive
                                ? dict.common.active
                                : dict.actions.inactive}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                {dict.actions.edit}
                              </button>

                              <button
                                type="button"
                                disabled={isSelf || togglingUid === user.uid}
                                onClick={() => handleToggleActive(user)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                  user.isActive
                                    ? "border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                                    : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                }`}
                              >
                                {togglingUid === user.uid ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : user.isActive ? (
                                  <UserX className="h-3.5 w-3.5" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" />
                                )}
                                {user.isActive
                                  ? dict.actions.deactivate
                                  : dict.actions.activate}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Roles & Permissions Tab */
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {dict.users.rolesTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {dict.users.rolesSubtitle}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {roles.map((role) => {
                const roleMeta = USER_ROLES[role.id];
                const hasWildcard = role.permissions?.includes("*");
                return (
                  <div
                    key={role.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}
                        >
                          {t(roleMeta.labelKey)}
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {hasWildcard
                            ? dict.users.wildcardAccess
                            : `${role.permissions?.length || 0} ${dict.users.permissionsCount}`}
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {role.description}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(role.permissions || []).map((perm) => (
                          <span
                            key={perm}
                            className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openRoleModal(role)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {dict.users.editPermissions}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? dict.users.editUser : dict.users.addUser}
        subtitle={editingUser ? editingUser.email : undefined}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {formError && <AlertBanner variant="error" message={formError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.users.fullName} *
              </label>
              <input
                type="text"
                required
                value={userForm.fullName}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, fullName: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.users.employeeNumber} *
              </label>
              <input
                type="text"
                required
                placeholder="JKG-EMP-010"
                value={userForm.employeeNumber}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, employeeNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {!editingUser && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {dict.users.email} *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="user@jkgarment.lk"
                    value={userForm.email}
                    onChange={(e) =>
                      setUserForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {dict.users.password} *
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={userForm.password}
                      onChange={(e) =>
                        setUserForm((p) => ({ ...p, password: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {dict.users.passwordHint}
                  </p>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.users.role} *
              </label>
              <select
                value={userForm.role}
                onChange={(e) =>
                  setUserForm((p) => ({
                    ...p,
                    role: e.target.value as UserRole,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(USER_ROLES) as UserRole[]).map((roleKey) => (
                  <option key={roleKey} value={roleKey}>
                    {t(USER_ROLES[roleKey].labelKey)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.users.phoneNumber}
              </label>
              <input
                type="text"
                placeholder="+94 77 000 0000"
                value={userForm.phoneNumber}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, phoneNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.users.preferredLanguage}
              </label>
              <select
                value={userForm.preferredLanguage}
                onChange={(e) =>
                  setUserForm((p) => ({
                    ...p,
                    preferredLanguage: e.target.value as SupportedLanguage,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="en">{dict.common.english}</option>
                <option value="si">{dict.common.sinhala}</option>
              </select>
            </div>

            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={userForm.isActive}
                  onChange={(e) =>
                    setUserForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#0F294A]"
                />
                {dict.common.active}
              </label>
            </div>
          </div>

          {/* Assigned Modules */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.users.assignedModules}
            </label>
            {modules.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                {dict.modules.emptyTitle}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {modules.map((mod) => {
                  const checked = userForm.assignedModuleIds.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                        checked
                          ? "border-[#0F294A] bg-[#0F294A]/5 text-[#0F294A] dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300"
                          : "border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleModuleSelection(mod.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      <span className="truncate font-medium">
                        {mod.code} — {mod.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {savingUser ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {savingUser
                ? editingUser
                  ? dict.actions.saving
                  : dict.actions.creating
                : editingUser
                  ? dict.actions.save
                  : dict.actions.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Role Permissions Modal */}
      <Modal
        open={Boolean(editingRole)}
        onClose={() => setEditingRole(null)}
        title={
          editingRole
            ? `${dict.users.editPermissions}: ${t(USER_ROLES[editingRole.id].labelKey)}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {editingRole && (
          <form onSubmit={handleSaveRole} className="space-y-4">
            {roleFormError && (
              <AlertBanner variant="error" message={roleFormError} />
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.description}
              </label>
              <textarea
                rows={2}
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="space-y-3">
              {permissionGroups.map(([groupName, groupPerms]) => (
                <div
                  key={groupName}
                  className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                >
                  <p className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                    {groupName}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {groupPerms.map((perm) => {
                      const checked = rolePermissions.includes(perm.key);
                      const lockedWildcard =
                        editingRole.id === "super_admin" && perm.key === "*";
                      return (
                        <label
                          key={perm.key}
                          className="flex cursor-pointer items-start gap-2 rounded-md p-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={lockedWildcard}
                            onChange={() => togglePermissionKey(perm.key)}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300"
                          />
                          <div>
                            <p className="font-medium text-slate-800 dark:text-slate-100">
                              {perm.label}
                            </p>
                            <p className="font-mono text-[10px] text-slate-400">
                              {perm.key}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={savingRole}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {savingRole ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {savingRole ? dict.actions.saving : dict.actions.save}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
