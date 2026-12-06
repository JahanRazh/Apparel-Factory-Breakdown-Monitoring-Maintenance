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
  Sliders,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import {
  EMPLOYMENT_STATUS_META,
  MECHANIC_AVAILABILITY_META,
  SKILL_PROFICIENCY_META,
} from "@/lib/constants/mechanics";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { UserProfile } from "@/types/auth";
import type {
  EmploymentStatus,
  MechanicAvailability,
  MechanicDocument,
  MechanicSkill,
  ProductionModuleDocument,
  SkillProficiency,
} from "@/types/firestore";

interface MechanicsClientProps {
  initialMechanics: MechanicDocument[];
  modules: ProductionModuleDocument[];
  mechanicUsers: UserProfile[];
  initialSkillCatalog: string[];
}

interface MechanicFormState {
  mechanicCode: string;
  fullName: string;
  employeeNumber: string;
  email: string;
  contactNumber: string;
  userId: string;
  createLoginAccount: boolean;
  initialPassword: string;
  assignedModuleIds: string[];
  skills: MechanicSkill[];
  availability: MechanicAvailability;
  employmentStatus: EmploymentStatus;
}

export function MechanicsClient({
  initialMechanics,
  modules,
  mechanicUsers,
  initialSkillCatalog,
}: MechanicsClientProps) {
  const { dict, t } = useLanguage();
  const { session } = useAuth();
  const isSuperAdmin = session?.role === "super_admin";

  const [activeTab, setActiveTab] = useState<"directory" | "skills">(
    "directory"
  );
  const [mechanics, setMechanics] =
    useState<MechanicDocument[]>(initialMechanics);
  const [skillCatalog, setSkillCatalog] =
    useState<string[]>(initialSkillCatalog);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");

  // Alerts & Loading
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);
  const [updatingAvailabilityId, setUpdatingAvailabilityId] = useState<
    string | null
  >(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMechanic, setEditingMechanic] =
    useState<MechanicDocument | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState<MechanicFormState>({
    mechanicCode: "",
    fullName: "",
    employeeNumber: "",
    email: "",
    contactNumber: "",
    userId: "",
    createLoginAccount: false,
    initialPassword: "",
    assignedModuleIds: [],
    skills: [],
    availability: "available",
    employmentStatus: "active",
  });

  // Skills Catalog editing
  const [newSkillName, setNewSkillName] = useState("");
  const [savingCatalog, setSavingCatalog] = useState(false);

  const moduleMap = useMemo(() => {
    const map = new Map<string, ProductionModuleDocument>();
    for (const mod of modules) map.set(mod.id, mod);
    return map;
  }, [modules]);

  const counts = useMemo(() => {
    let available = 0;
    let busy = 0;
    let away = 0;
    let inactive = 0;
    for (const m of mechanics) {
      if (m.availability === "available") available += 1;
      else if (m.availability === "busy") busy += 1;
      else if (m.availability === "on_break" || m.availability === "off_duty")
        away += 1;
      else inactive += 1;
    }
    return {
      total: mechanics.length,
      available,
      busy,
      away,
      inactive,
    };
  }, [mechanics]);

  const filteredMechanics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mechanics.filter((m) => {
      if (
        availabilityFilter !== "all" &&
        m.availability !== availabilityFilter
      ) {
        return false;
      }
      if (
        moduleFilter !== "all" &&
        !(m.assignedModuleIds || []).includes(moduleFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.mechanicCode.toLowerCase().includes(q) ||
        m.employeeNumber.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.skills || []).some((s) => s.skill.toLowerCase().includes(q))
      );
    });
  }, [mechanics, searchQuery, availabilityFilter, moduleFilter]);

  const openCreateModal = () => {
    setEditingMechanic(null);
    setShowPassword(false);
    setFormError(null);
    setForm({
      mechanicCode: `MECH-${String(mechanics.length + 1).padStart(3, "0")}`,
      fullName: "",
      employeeNumber: "",
      email: "",
      contactNumber: "",
      userId: "",
      createLoginAccount: false,
      initialPassword: "",
      assignedModuleIds: [],
      skills: [],
      availability: "available",
      employmentStatus: "active",
    });
    setModalOpen(true);
  };

  const openEditModal = (mech: MechanicDocument) => {
    setEditingMechanic(mech);
    setShowPassword(false);
    setFormError(null);
    setForm({
      mechanicCode: mech.mechanicCode,
      fullName: mech.fullName,
      employeeNumber: mech.employeeNumber,
      email: mech.email || "",
      contactNumber: mech.contactNumber || "",
      userId: mech.userId || "",
      createLoginAccount: false,
      initialPassword: "",
      assignedModuleIds: mech.assignedModuleIds || [],
      skills: mech.skills || [],
      availability: mech.availability,
      employmentStatus: mech.employmentStatus,
    });
    setModalOpen(true);
  };

  const handleLinkedUserSelect = (uid: string) => {
    const selected = mechanicUsers.find((u) => u.uid === uid);
    if (!selected) {
      setForm((p) => ({ ...p, userId: "" }));
      return;
    }
    setForm((p) => ({
      ...p,
      userId: uid,
      createLoginAccount: false,
      fullName: p.fullName || selected.fullName,
      employeeNumber: p.employeeNumber || selected.employeeNumber,
      email: p.email || selected.email,
      contactNumber: p.contactNumber || selected.phoneNumber || "",
      assignedModuleIds:
        p.assignedModuleIds.length > 0
          ? p.assignedModuleIds
          : selected.assignedModuleIds || [],
    }));
  };

  const toggleModuleSelection = (moduleId: string) => {
    setForm((prev) => {
      const exists = prev.assignedModuleIds.includes(moduleId);
      return {
        ...prev,
        assignedModuleIds: exists
          ? prev.assignedModuleIds.filter((id) => id !== moduleId)
          : [...prev.assignedModuleIds, moduleId],
      };
    });
  };

  const toggleSkill = (skillName: string) => {
    setForm((prev) => {
      const exists = prev.skills.some((s) => s.skill === skillName);
      if (exists) {
        return {
          ...prev,
          skills: prev.skills.filter((s) => s.skill !== skillName),
        };
      }
      return {
        ...prev,
        skills: [
          ...prev.skills,
          { skill: skillName, proficiency: "intermediate" },
        ],
      };
    });
  };

  const setSkillProficiency = (
    skillName: string,
    proficiency: SkillProficiency
  ) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.skill === skillName ? { ...s, proficiency } : s
      ),
    }));
  };

  const handleSaveMechanic = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (
      !form.mechanicCode.trim() ||
      !form.fullName.trim() ||
      !form.employeeNumber.trim()
    ) {
      setFormError(
        "Mechanic ID, full name, and employee number are required."
      );
      return;
    }

    if (form.createLoginAccount && !editingMechanic) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        setFormError(dict.auth.validation.emailInvalid);
        return;
      }
      if (form.initialPassword.length < 8) {
        setFormError(dict.users.passwordHint);
        return;
      }
    }

    setSaving(true);
    try {
      const url = editingMechanic
        ? `/api/mechanics/${editingMechanic.id}`
        : "/api/mechanics";
      const method = editingMechanic ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mechanicCode: form.mechanicCode.trim(),
          fullName: form.fullName.trim(),
          employeeNumber: form.employeeNumber.trim(),
          email: form.email.trim(),
          contactNumber: form.contactNumber.trim(),
          userId: form.userId || null,
          createLoginAccount: !editingMechanic && form.createLoginAccount,
          initialPassword: form.initialPassword,
          assignedModuleIds: form.assignedModuleIds,
          skills: form.skills,
          availability: form.availability,
          employmentStatus: form.employmentStatus,
        }),
      });

      const data = (await res.json()) as {
        mechanic?: MechanicDocument;
        error?: string;
      };
      if (!res.ok || !data.mechanic) {
        setFormError(data.error || "Unable to save mechanic.");
        return;
      }

      if (editingMechanic) {
        setMechanics((prev) =>
          prev.map((m) => (m.id === data.mechanic!.id ? data.mechanic! : m))
        );
        setBanner({
          variant: "success",
          message: `Updated mechanic ${data.mechanic.fullName} (${data.mechanic.mechanicCode}).`,
        });
      } else {
        setMechanics((prev) => [data.mechanic!, ...prev]);
        setBanner({
          variant: "success",
          message: `Registered mechanic ${data.mechanic.fullName} (${data.mechanic.mechanicCode}).`,
        });
      }
      setModalOpen(false);
    } catch {
      setFormError("Network error while saving mechanic.");
    } finally {
      setSaving(false);
    }
  };

  const handleAvailabilityChange = async (
    mech: MechanicDocument,
    nextAvailability: MechanicAvailability
  ) => {
    setBanner(null);
    setUpdatingAvailabilityId(mech.id);
    try {
      const res = await fetch(`/api/mechanics/${mech.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: nextAvailability }),
      });
      const data = (await res.json()) as {
        mechanic?: MechanicDocument;
        error?: string;
      };
      if (!res.ok || !data.mechanic) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to update availability.",
        });
        return;
      }
      setMechanics((prev) =>
        prev.map((m) => (m.id === data.mechanic!.id ? data.mechanic! : m))
      );
    } catch {
      setBanner({
        variant: "error",
        message: "Network error updating availability.",
      });
    } finally {
      setUpdatingAvailabilityId(null);
    }
  };

  const handleAddSkillToCatalog = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    if (skillCatalog.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSkillName("");
      return;
    }
    setSkillCatalog((prev) => [...prev, trimmed]);
    setNewSkillName("");
  };

  const handleRemoveSkillFromCatalog = (skill: string) => {
    if (skillCatalog.length <= 1) return;
    setSkillCatalog((prev) => prev.filter((item) => item !== skill));
  };

  const handleSaveSkillCatalog = async () => {
    setBanner(null);
    setSavingCatalog(true);
    try {
      const res = await fetch("/api/mechanics/skills", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ technicalSkills: skillCatalog }),
      });
      const data = (await res.json()) as {
        technicalSkills?: string[];
        error?: string;
      };
      if (!res.ok || !data.technicalSkills) {
        setBanner({
          variant: "error",
          message: data.error || "Failed to save skills catalog.",
        });
        return;
      }
      setSkillCatalog(data.technicalSkills);
      setBanner({
        variant: "success",
        message: dict.mechanics.skillsCatalogSaved,
      });
    } catch {
      setBanner({
        variant: "error",
        message: "Network error while saving skills catalog.",
      });
    } finally {
      setSavingCatalog(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.mechanics.title}
        subtitle={dict.mechanics.subtitle}
        actions={
          activeTab === "directory" && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              {dict.mechanics.addMechanic}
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
          onClick={() => setActiveTab("directory")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "directory"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <Wrench className="h-4 w-4" />
          {dict.mechanics.directoryTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {mechanics.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("skills")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "skills"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <Sliders className="h-4 w-4" />
          {dict.mechanics.skillsTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {skillCatalog.length}
          </span>
        </button>
      </div>

      {activeTab === "directory" ? (
        <div className="space-y-4">
          {/* Live Availability Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                {dict.dashboard.kpis.totalMechanics}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {counts.total}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p className="text-[11px] font-semibold text-emerald-700 uppercase dark:text-emerald-300">
                {dict.mechanics.availabilityStatuses.available}
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-800 dark:text-emerald-200">
                {counts.available}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="text-[11px] font-semibold text-amber-700 uppercase dark:text-amber-300">
                {dict.mechanics.availabilityStatuses.busy}
              </p>
              <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-200">
                {counts.busy}
              </p>
            </div>
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 dark:border-blue-900/50 dark:bg-blue-950/20">
              <p className="text-[11px] font-semibold text-blue-700 uppercase dark:text-blue-300">
                {dict.mechanics.availabilityStatuses.on_break} /{" "}
                {dict.mechanics.availabilityStatuses.off_duty}
              </p>
              <p className="mt-1 text-xl font-bold text-blue-800 dark:text-blue-200">
                {counts.away}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:col-span-1 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                {dict.mechanics.availabilityStatuses.inactive}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-700 dark:text-slate-300">
                {counts.inactive}
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={dict.actions.searchPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">
                {dict.actions.filterAll} ({dict.mechanics.availability})
              </option>
              {(
                Object.keys(MECHANIC_AVAILABILITY_META) as MechanicAvailability[]
              ).map((av) => (
                <option key={av} value={av}>
                  {t(MECHANIC_AVAILABILITY_META[av].labelKey)}
                </option>
              ))}
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">
                {dict.actions.filterAll} ({dict.mechanics.assignedModules})
              </option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>

          {/* Mechanics Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            {filteredMechanics.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Wrench className="h-5 w-5" />}
                  title={
                    mechanics.length === 0
                      ? dict.mechanics.emptyTitle
                      : dict.actions.noMatchingRecords
                  }
                  description={dict.mechanics.emptyDesc}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{dict.mechanics.mechanicCode}</th>
                      <th className="px-4 py-3">{dict.mechanics.fullName}</th>
                      <th className="px-4 py-3">
                        {dict.mechanics.technicalSkills}
                      </th>
                      <th className="px-4 py-3">
                        {dict.mechanics.assignedModules}
                      </th>
                      <th className="px-4 py-3">
                        {dict.mechanics.availability}
                      </th>
                      <th className="px-4 py-3">
                        {dict.mechanics.currentWorkload}
                      </th>
                      <th className="px-4 py-3 text-right">
                        {dict.actions.actionColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredMechanics.map((mech) => {
                      const availMeta =
                        MECHANIC_AVAILABILITY_META[mech.availability];
                      const profMeta =
                        SKILL_PROFICIENCY_META[mech.skillProficiency];
                      return (
                        <tr
                          key={mech.id}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F294A] dark:text-blue-400">
                            <p>{mech.mechanicCode}</p>
                            <p className="text-[11px] font-normal text-slate-400">
                              {mech.employeeNumber}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {mech.fullName}
                              </p>
                              {mech.userId && (
                                <span
                                  title={dict.mechanics.linkedUser}
                                  className="text-emerald-600 dark:text-emerald-400"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {[mech.email, mech.contactNumber]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {mech.skills && mech.skills.length > 0 ? (
                              <div className="flex max-w-xs flex-wrap gap-1">
                                {mech.skills.map((item) => {
                                  const pMeta =
                                    SKILL_PROFICIENCY_META[item.proficiency];
                                  return (
                                    <span
                                      key={item.skill}
                                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium ${pMeta.badgeClass}`}
                                    >
                                      {item.skill}
                                      <span className="opacity-70">
                                        ({t(pMeta.labelKey)})
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {dict.mechanics.noSkillsAssigned}
                              </span>
                            )}
                            <p className="mt-1 text-[10px] text-slate-400">
                              {dict.mechanics.overallProficiency}:{" "}
                              {t(profMeta.labelKey)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {mech.assignedModuleIds &&
                            mech.assignedModuleIds.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {mech.assignedModuleIds.map((modId) => {
                                  const mod = moduleMap.get(modId);
                                  return (
                                    <span
                                      key={modId}
                                      className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    >
                                      {mod ? `${mod.code} - ${mod.name}` : modId}
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <select
                                value={mech.availability}
                                disabled={
                                  updatingAvailabilityId === mech.id ||
                                  mech.employmentStatus === "inactive"
                                }
                                onChange={(e) =>
                                  handleAvailabilityChange(
                                    mech,
                                    e.target.value as MechanicAvailability
                                  )
                                }
                                aria-label={dict.mechanics.availability}
                                className={`rounded-full border px-2.5 py-1 text-xs font-semibold outline-none disabled:cursor-not-allowed disabled:opacity-60 ${availMeta.badgeClass}`}
                              >
                                {(
                                  Object.keys(
                                    MECHANIC_AVAILABILITY_META
                                  ) as MechanicAvailability[]
                                ).map((av) => (
                                  <option
                                    key={av}
                                    value={av}
                                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
                                  >
                                    {t(MECHANIC_AVAILABILITY_META[av].labelKey)}
                                  </option>
                                ))}
                              </select>
                              {updatingAvailabilityId === mech.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                              )}
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {t(
                                EMPLOYMENT_STATUS_META[mech.employmentStatus]
                                  .labelKey
                              )}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {mech.currentWorkload} {dict.mechanics.activeJobs}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openEditModal(mech)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              {dict.actions.edit}
                            </button>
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
        /* Technical Skills Catalog Tab */
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {dict.mechanics.skillsCatalogTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {dict.mechanics.skillsCatalogHint}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {skillCatalog.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {skill}
                {skillCatalog.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSkillFromCatalog(skill)}
                    aria-label={`Remove ${skill}`}
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-600 dark:hover:bg-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSkillToCatalog();
                }
              }}
              placeholder={dict.mechanics.addSkillPlaceholder}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddSkillToCatalog}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Plus className="h-4 w-4" />
              {dict.mechanics.addSkillButton}
            </button>
            <button
              type="button"
              disabled={savingCatalog}
              onClick={handleSaveSkillCatalog}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {savingCatalog ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {dict.mechanics.saveSkillsCatalog}
            </button>
          </div>
        </div>
      )}

      {/* Register / Edit Mechanic Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingMechanic
            ? dict.mechanics.editMechanic
            : dict.mechanics.addMechanic
        }
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSaveMechanic} className="space-y-5">
          {formError && <AlertBanner variant="error" message={formError} />}

          {/* Optional Link to existing Mechanic User */}
          {mechanicUsers.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.linkedUser}
              </label>
              <select
                value={form.userId}
                onChange={(e) => handleLinkedUserSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">{dict.mechanics.noLinkedUser}</option>
                {mechanicUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.employeeNumber} — {u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.mechanicCode} *
              </label>
              <input
                type="text"
                required
                value={form.mechanicCode}
                onChange={(e) =>
                  setForm((p) => ({ ...p, mechanicCode: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.employeeNumber} *
              </label>
              <input
                type="text"
                required
                placeholder="JKG-MEC-001"
                value={form.employeeNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, employeeNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.fullName} *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, fullName: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.contactNumber}
              </label>
              <input
                type="text"
                placeholder="+94 77 000 0000"
                value={form.contactNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.mechanics.email}
              </label>
              <input
                type="email"
                placeholder="mechanic@jkgarment.lk"
                value={form.email}
                onChange={(e) =>
                  setForm((p) => ({ ...p, email: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.mechanics.availability}
                </label>
                <select
                  value={form.availability}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      availability: e.target.value as MechanicAvailability,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {(
                    Object.keys(
                      MECHANIC_AVAILABILITY_META
                    ) as MechanicAvailability[]
                  ).map((av) => (
                    <option key={av} value={av}>
                      {t(MECHANIC_AVAILABILITY_META[av].labelKey)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.mechanics.employmentStatus}
                </label>
                <select
                  value={form.employmentStatus}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      employmentStatus: e.target.value as EmploymentStatus,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {(
                    Object.keys(EMPLOYMENT_STATUS_META) as EmploymentStatus[]
                  ).map((es) => (
                    <option key={es} value={es}>
                      {t(EMPLOYMENT_STATUS_META[es].labelKey)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Super Admin option to create portal login right away */}
          {!editingMechanic && isSuperAdmin && !form.userId && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.createLoginAccount}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      createLoginAccount: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                {dict.mechanics.createLoginOption}
              </label>

              {form.createLoginAccount && (
                <div className="mt-3 max-w-sm">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {dict.mechanics.initialPassword} *
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={form.initialPassword}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          initialPassword: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400"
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
              )}
            </div>
          )}

          {/* Assigned Modules */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.mechanics.assignedModules}
            </label>
            {modules.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                {dict.modules.emptyTitle}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {modules.map((mod) => {
                  const checked = form.assignedModuleIds.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        checked
                          ? "border-[#0F294A] bg-[#0F294A]/5 text-[#0F294A] dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300"
                          : "border-slate-200 dark:border-slate-700"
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

          {/* Technical Skills & Per-Skill Proficiency Configurator */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.mechanics.technicalSkills}
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {skillCatalog.map((skillName) => {
                const selected = form.skills.find((s) => s.skill === skillName);
                return (
                  <div
                    key={skillName}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      selected
                        ? "border-[#0F294A] bg-[#0F294A]/5 dark:border-blue-500 dark:bg-blue-500/10"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(selected)}
                        onChange={() => toggleSkill(skillName)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {skillName}
                      </span>
                    </label>

                    {selected && (
                      <select
                        value={selected.proficiency}
                        onChange={(e) =>
                          setSkillProficiency(
                            skillName,
                            e.target.value as SkillProficiency
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {(
                          Object.keys(
                            SKILL_PROFICIENCY_META
                          ) as SkillProficiency[]
                        ).map((prof) => (
                          <option key={prof} value={prof}>
                            {t(SKILL_PROFICIENCY_META[prof].labelKey)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving
                ? dict.actions.saving
                : editingMechanic
                  ? dict.actions.save
                  : dict.actions.create}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
