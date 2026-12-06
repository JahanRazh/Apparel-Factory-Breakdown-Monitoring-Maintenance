"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cog,
  Edit3,
  Factory,
  GitBranch,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Users,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { MACHINE_STATUS_META } from "@/lib/constants/machines";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { UserProfile } from "@/types/auth";
import type {
  MachineDocument,
  ProductionLineDocument,
  ProductionModuleDocument,
} from "@/types/firestore";

interface ModulesClientProps {
  initialModules: ProductionModuleDocument[];
  initialLines: ProductionLineDocument[];
  machines: MachineDocument[];
  supervisors: UserProfile[];
  openBreakdownsByModule: Record<string, number>;
}

export function ModulesClient({
  initialModules,
  initialLines,
  machines,
  supervisors,
  openBreakdownsByModule,
}: ModulesClientProps) {
  const { dict, t } = useLanguage();
  const { session } = useAuth();
  const canEdit = session?.role === "super_admin";

  const [modules, setModules] = useState<ProductionModuleDocument[]>(initialModules);
  const [lines, setLines] = useState<ProductionLineDocument[]>(initialLines);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  // Module modal state
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] =
    useState<ProductionModuleDocument | null>(null);
  const [moduleForm, setModuleForm] = useState({
    code: "",
    name: "",
    location: "",
    description: "",
    supervisorIds: [] as string[],
    isActive: true,
  });
  const [savingModule, setSavingModule] = useState(false);
  const [moduleError, setModuleError] = useState<string | null>(null);

  // Line modal state
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [editingLine, setEditingLine] =
    useState<ProductionLineDocument | null>(null);
  const [lineForm, setLineForm] = useState({
    moduleId: "",
    code: "",
    name: "",
    description: "",
    targetCapacity: 20,
    isActive: true,
  });
  const [savingLine, setSavingLine] = useState(false);
  const [lineError, setLineError] = useState<string | null>(null);

  const supervisorMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const sup of supervisors) {
      map.set(sup.uid, sup);
    }
    return map;
  }, [supervisors]);

  const linesByModule = useMemo(() => {
    const map = new Map<string, ProductionLineDocument[]>();
    for (const line of lines) {
      const list = map.get(line.moduleId) || [];
      list.push(line);
      map.set(line.moduleId, list);
    }
    return map;
  }, [lines]);

  const machinesByModule = useMemo(() => {
    const map = new Map<string, MachineDocument[]>();
    for (const m of machines) {
      if (m.isArchived) continue;
      const list = map.get(m.moduleId) || [];
      list.push(m);
      map.set(m.moduleId, list);
    }
    return map;
  }, [machines]);

  const machinesByLine = useMemo(() => {
    const map = new Map<string, MachineDocument[]>();
    for (const m of machines) {
      if (m.isArchived) continue;
      const list = map.get(m.lineId) || [];
      list.push(m);
      map.set(m.lineId, list);
    }
    return map;
  }, [machines]);

  const toggleModuleExpand = (id: string) => {
    setExpandedModules((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleLineExpand = (id: string) => {
    setExpandedLines((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreateModule = () => {
    setEditingModule(null);
    setModuleForm({
      code: "",
      name: "",
      location: "",
      description: "",
      supervisorIds: [],
      isActive: true,
    });
    setModuleError(null);
    setModuleModalOpen(true);
  };

  const openEditModule = (mod: ProductionModuleDocument) => {
    setEditingModule(mod);
    setModuleForm({
      code: mod.code,
      name: mod.name,
      location: mod.location || "",
      description: mod.description || "",
      supervisorIds: mod.supervisorIds || [],
      isActive: mod.isActive,
    });
    setModuleError(null);
    setModuleModalOpen(true);
  };

  const toggleSupervisor = (uid: string) => {
    setModuleForm((prev) => {
      const exists = prev.supervisorIds.includes(uid);
      return {
        ...prev,
        supervisorIds: exists
          ? prev.supervisorIds.filter((id) => id !== uid)
          : [...prev.supervisorIds, uid],
      };
    });
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setModuleError(null);
    if (!moduleForm.code.trim() || !moduleForm.name.trim()) {
      setModuleError("Module code and module name are required.");
      return;
    }

    setSavingModule(true);
    try {
      const url = editingModule
        ? `/api/modules/${editingModule.id}`
        : "/api/modules";
      const method = editingModule ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: moduleForm.code.trim(),
          name: moduleForm.name.trim(),
          location: moduleForm.location.trim(),
          description: moduleForm.description.trim(),
          supervisorIds: moduleForm.supervisorIds,
          isActive: moduleForm.isActive,
        }),
      });
      const data = (await res.json()) as {
        module?: ProductionModuleDocument;
        error?: string;
      };
      if (!res.ok || !data.module) {
        setModuleError(data.error || "Unable to save production module.");
        return;
      }

      if (editingModule) {
        setModules((prev) =>
          prev.map((m) => (m.id === data.module!.id ? data.module! : m))
        );
        setBanner({
          variant: "success",
          message: `Updated module ${data.module.code} — ${data.module.name}.`,
        });
      } else {
        setModules((prev) => [...prev, data.module!]);
        setExpandedModules((prev) => ({ ...prev, [data.module!.id]: true }));
        setBanner({
          variant: "success",
          message: `Created module ${data.module.code} — ${data.module.name}.`,
        });
      }
      setModuleModalOpen(false);
    } catch {
      setModuleError("Network error while saving production module.");
    } finally {
      setSavingModule(false);
    }
  };

  const openCreateLine = (defaultModuleId?: string) => {
    setEditingLine(null);
    setLineForm({
      moduleId: defaultModuleId || modules[0]?.id || "",
      code: "",
      name: "",
      description: "",
      targetCapacity: 20,
      isActive: true,
    });
    setLineError(null);
    setLineModalOpen(true);
  };

  const openEditLine = (line: ProductionLineDocument) => {
    setEditingLine(line);
    setLineForm({
      moduleId: line.moduleId,
      code: line.code,
      name: line.name,
      description: line.description || "",
      targetCapacity: line.targetCapacity || 0,
      isActive: line.isActive,
    });
    setLineError(null);
    setLineModalOpen(true);
  };

  const handleSaveLine = async (e: React.FormEvent) => {
    e.preventDefault();
    setLineError(null);
    if (!lineForm.moduleId || !lineForm.code.trim() || !lineForm.name.trim()) {
      setLineError("Module, line code, and line name are required.");
      return;
    }

    setSavingLine(true);
    try {
      const url = editingLine ? `/api/lines/${editingLine.id}` : "/api/lines";
      const method = editingLine ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleId: lineForm.moduleId,
          code: lineForm.code.trim(),
          name: lineForm.name.trim(),
          description: lineForm.description.trim(),
          targetCapacity: Number(lineForm.targetCapacity) || 0,
          isActive: lineForm.isActive,
        }),
      });
      const data = (await res.json()) as {
        line?: ProductionLineDocument;
        error?: string;
      };
      if (!res.ok || !data.line) {
        setLineError(data.error || "Unable to save production line.");
        return;
      }

      if (editingLine) {
        setLines((prev) =>
          prev.map((l) => (l.id === data.line!.id ? data.line! : l))
        );
        setBanner({
          variant: "success",
          message: `Updated line ${data.line.code} — ${data.line.name}.`,
        });
      } else {
        setLines((prev) => [...prev, data.line!]);
        setExpandedModules((prev) => ({
          ...prev,
          [data.line!.moduleId]: true,
        }));
        setBanner({
          variant: "success",
          message: `Created line ${data.line.code} — ${data.line.name}.`,
        });
      }
      setLineModalOpen(false);
    } catch {
      setLineError("Network error while saving production line.");
    } finally {
      setSavingLine(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.modules.title}
        subtitle={dict.modules.subtitle}
        actions={
          canEdit && (
            <>
              <button
                type="button"
                disabled={modules.length === 0}
                onClick={() => openCreateLine()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <GitBranch className="h-4 w-4" />
                {dict.modules.addLine}
              </button>
              <button
                type="button"
                onClick={openCreateModule}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                {dict.modules.addModule}
              </button>
            </>
          )
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {/* Factory Hierarchy Container */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Factory className="h-5 w-5 text-[#0F294A] dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {dict.brand.company} — {dict.modules.hierarchyView}
            </h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {modules.length} {dict.nav.modules} &middot; {lines.length}{" "}
            {dict.modules.linesCount}
          </span>
        </div>

        {modules.length === 0 ? (
          <EmptyState
            icon={<Factory className="h-5 w-5" />}
            title={dict.modules.emptyTitle}
            description={dict.modules.emptyDesc}
          />
        ) : (
          <div className="space-y-4">
            {modules.map((mod) => {
              const modLines = linesByModule.get(mod.id) || [];
              const modMachines = machinesByModule.get(mod.id) || [];
              const openBreakdowns = openBreakdownsByModule[mod.id] || 0;
              const isExpanded = Boolean(expandedModules[mod.id]);

              return (
                <div
                  key={mod.id}
                  className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  {/* Module Row Header */}
                  <div className="flex flex-col justify-between gap-4 bg-slate-50/80 p-4 sm:flex-row sm:items-center dark:bg-slate-950/50">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleModuleExpand(mod.id)}
                        aria-label="Toggle module lines"
                        className="mt-0.5 rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#0F294A] px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-blue-600">
                            {mod.code}
                          </span>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            {mod.name}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              mod.isActive
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {mod.isActive
                              ? dict.common.active
                              : dict.actions.inactive}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {mod.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {mod.location}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {mod.supervisorIds && mod.supervisorIds.length > 0
                              ? mod.supervisorIds
                                  .map(
                                    (uid) =>
                                      supervisorMap.get(uid)?.fullName || uid
                                  )
                                  .join(", ")
                              : dict.modules.noSupervisors}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <Layers className="h-3.5 w-3.5 text-indigo-500" />
                        {modLines.length} {dict.modules.linesCount}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <Cog className="h-3.5 w-3.5 text-[#0F294A] dark:text-blue-400" />
                        {modMachines.length} {dict.modules.machinesCount}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          openBreakdowns > 0
                            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                            : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {openBreakdowns} {dict.modules.activeBreakdowns}
                      </span>

                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCreateLine(mod.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {dict.modules.addLine}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModule(mod)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            {dict.actions.edit}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Expanded Production Lines */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                      {modLines.length === 0 ? (
                        <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                          {dict.modules.emptyLines}
                        </p>
                      ) : (
                        <div className="space-y-3 pl-3 sm:pl-6">
                          {modLines.map((line) => {
                            const lineMachines =
                              machinesByLine.get(line.id) || [];
                            const isLineExpanded = Boolean(
                              expandedLines[line.id]
                            );

                            return (
                              <div
                                key={line.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800"
                              >
                                <div className="flex flex-col justify-between gap-3 bg-slate-50/50 p-3 sm:flex-row sm:items-center dark:bg-slate-950/30">
                                  <div className="flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => toggleLineExpand(line.id)}
                                      aria-label="Toggle line machines"
                                      className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                                    >
                                      {isLineExpanded ? (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronRight className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="rounded bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                                          {line.code}
                                        </span>
                                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                          {line.name}
                                        </span>
                                      </div>
                                      {line.description && (
                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                          {line.description}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 text-xs">
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {lineMachines.length} /{" "}
                                      {line.targetCapacity}{" "}
                                      {dict.modules.machinesCount}
                                    </span>
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() => openEditLine(line)}
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                        {dict.actions.edit}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isLineExpanded && (
                                  <div className="border-t border-slate-200 p-3 dark:border-slate-800">
                                    {lineMachines.length === 0 ? (
                                      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                                        {dict.modules.emptyLineMachines}
                                      </p>
                                    ) : (
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                        {lineMachines.map((machine) => {
                                          const statusMeta =
                                            MACHINE_STATUS_META[machine.status];
                                          return (
                                            <div
                                              key={machine.id}
                                              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                                            >
                                              <div className="min-w-0">
                                                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                                  {machine.machineNumber} (
                                                  {machine.machineCode})
                                                </p>
                                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                                  {machine.machineType} &middot;{" "}
                                                  {machine.brand} {machine.model}
                                                </p>
                                              </div>
                                              <span
                                                className={`ml-2 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                                              >
                                                {t(statusMeta.labelKey)}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Production Module Modal */}
      <Modal
        open={moduleModalOpen}
        onClose={() => setModuleModalOpen(false)}
        title={
          editingModule ? dict.modules.editModule : dict.modules.addModule
        }
      >
        <form onSubmit={handleSaveModule} className="space-y-4">
          {moduleError && <AlertBanner variant="error" message={moduleError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.moduleCode} *
              </label>
              <input
                type="text"
                required
                placeholder="MOD-A"
                value={moduleForm.code}
                onChange={(e) =>
                  setModuleForm((p) => ({ ...p, code: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.moduleName} *
              </label>
              <input
                type="text"
                required
                placeholder="Sewing Section A"
                value={moduleForm.name}
                onChange={(e) =>
                  setModuleForm((p) => ({ ...p, name: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.modules.location}
            </label>
            <input
              type="text"
              placeholder="Ground Floor - East Wing"
              value={moduleForm.location}
              onChange={(e) =>
                setModuleForm((p) => ({ ...p, location: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.modules.description}
            </label>
            <textarea
              rows={2}
              value={moduleForm.description}
              onChange={(e) =>
                setModuleForm((p) => ({ ...p, description: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.modules.supervisors}
            </label>
            {supervisors.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                No active Supervisor accounts created yet (create them in User Management).
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {supervisors.map((sup) => {
                  const checked = moduleForm.supervisorIds.includes(sup.uid);
                  return (
                    <label
                      key={sup.uid}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        checked
                          ? "border-[#0F294A] bg-[#0F294A]/5 text-[#0F294A] dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSupervisor(sup.uid)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      <span className="truncate font-medium">
                        {sup.fullName} ({sup.employeeNumber})
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={moduleForm.isActive}
              onChange={(e) =>
                setModuleForm((p) => ({ ...p, isActive: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            {dict.common.active}
          </label>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModuleModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={savingModule}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {savingModule && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {savingModule
                ? dict.actions.saving
                : editingModule
                  ? dict.actions.save
                  : dict.actions.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Production Line Modal */}
      <Modal
        open={lineModalOpen}
        onClose={() => setLineModalOpen(false)}
        title={editingLine ? dict.modules.editLine : dict.modules.addLine}
      >
        <form onSubmit={handleSaveLine} className="space-y-4">
          {lineError && <AlertBanner variant="error" message={lineError} />}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.machines.module} *
            </label>
            <select
              required
              value={lineForm.moduleId}
              onChange={(e) =>
                setLineForm((p) => ({ ...p, moduleId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {modules.map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.code} — {mod.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.lineCode} *
              </label>
              <input
                type="text"
                required
                placeholder="LINE-01"
                value={lineForm.code}
                onChange={(e) =>
                  setLineForm((p) => ({ ...p, code: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.lineName} *
              </label>
              <input
                type="text"
                required
                placeholder="Denim Assembly Line 1"
                value={lineForm.name}
                onChange={(e) =>
                  setLineForm((p) => ({ ...p, name: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.modules.targetCapacity}
              </label>
              <input
                type="number"
                min={0}
                value={lineForm.targetCapacity}
                onChange={(e) =>
                  setLineForm((p) => ({
                    ...p,
                    targetCapacity: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={lineForm.isActive}
                  onChange={(e) =>
                    setLineForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                {dict.common.active}
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.modules.description}
            </label>
            <textarea
              rows={2}
              value={lineForm.description}
              onChange={(e) =>
                setLineForm((p) => ({ ...p, description: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLineModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={savingLine}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {savingLine && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {savingLine
                ? dict.actions.saving
                : editingLine
                  ? dict.actions.save
                  : dict.actions.create}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
