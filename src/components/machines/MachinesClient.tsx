"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Cog,
  Edit3,
  History,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { MACHINE_STATUS_META } from "@/lib/constants/machines";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type {
  MachineDocument,
  MachineStatus,
  ProductionLineDocument,
  ProductionModuleDocument,
} from "@/types/firestore";

interface MachinesClientProps {
  initialMachines: MachineDocument[];
  modules: ProductionModuleDocument[];
  lines: ProductionLineDocument[];
  machineTypes: string[];
}

interface MachineHistoryResponse {
  breakdowns: Array<{
    id: string;
    referenceNumber: string;
    problemCategory: string;
    problemDescription: string;
    status: string;
    reportedAt: string;
  }>;
  auditEvents: Array<{
    id: string;
    action: string;
    actorEmail: string;
    createdAt: string;
  }>;
}

export function MachinesClient({
  initialMachines,
  modules,
  lines,
  machineTypes,
}: MachinesClientProps) {
  const { dict, t } = useLanguage();
  const { session } = useAuth();
  const isSuperAdmin = session?.role === "super_admin";
  const canUpdateStatus =
    isSuperAdmin || session?.role === "maintenance_manager";

  const [machines, setMachines] = useState<MachineDocument[]>(initialMachines);
  const [searchQuery, setSearchQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  // Register / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachineDocument | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    machineCode: "",
    machineNumber: "",
    machineType: machineTypes[0] || "Single Needle Lockstitch",
    brand: "",
    model: "",
    serialNumber: "",
    moduleId: "",
    lineId: "",
    status: "operational" as MachineStatus,
    installationDate: "",
    description: "",
  });

  // History modal
  const [historyMachine, setHistoryMachine] = useState<MachineDocument | null>(
    null
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<MachineHistoryResponse | null>(
    null
  );
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  const moduleMap = useMemo(() => {
    const map = new Map<string, ProductionModuleDocument>();
    for (const m of modules) map.set(m.id, m);
    return map;
  }, [modules]);

  const lineMap = useMemo(() => {
    const map = new Map<string, ProductionLineDocument>();
    for (const l of lines) map.set(l.id, l);
    return map;
  }, [lines]);

  const linesForSelectedModule = useMemo(
    () => lines.filter((l) => l.moduleId === form.moduleId),
    [lines, form.moduleId]
  );

  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return machines.filter((m) => {
      if (!showArchived && m.isArchived) return false;
      if (moduleFilter !== "all" && m.moduleId !== moduleFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.machineCode.toLowerCase().includes(q) ||
        m.machineNumber.toLowerCase().includes(q) ||
        m.machineType.toLowerCase().includes(q) ||
        m.brand.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q) ||
        m.serialNumber.toLowerCase().includes(q)
      );
    });
  }, [machines, showArchived, moduleFilter, statusFilter, searchQuery]);

  const openCreateModal = () => {
    const defaultModuleId = modules[0]?.id || "";
    const defaultLineId =
      lines.find((l) => l.moduleId === defaultModuleId)?.id || "";
    setEditingMachine(null);
    setForm({
      machineCode: `JKM-${String(machines.length + 1).padStart(4, "0")}`,
      machineNumber: "",
      machineType: machineTypes[0] || "Single Needle Lockstitch",
      brand: "",
      model: "",
      serialNumber: "",
      moduleId: defaultModuleId,
      lineId: defaultLineId,
      status: "operational",
      installationDate: "",
      description: "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (machine: MachineDocument) => {
    setEditingMachine(machine);
    setForm({
      machineCode: machine.machineCode,
      machineNumber: machine.machineNumber,
      machineType: machine.machineType,
      brand: machine.brand || "",
      model: machine.model || "",
      serialNumber: machine.serialNumber || "",
      moduleId: machine.moduleId,
      lineId: machine.lineId,
      status: machine.status,
      installationDate: machine.installationDate || "",
      description: machine.description || "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleModuleChange = (nextModuleId: string) => {
    const firstLine = lines.find((l) => l.moduleId === nextModuleId)?.id || "";
    setForm((prev) => ({
      ...prev,
      moduleId: nextModuleId,
      lineId: firstLine,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (
      !form.machineCode.trim() ||
      !form.machineNumber.trim() ||
      !form.machineType.trim() ||
      !form.moduleId ||
      !form.lineId
    ) {
      setFormError(
        "Machine ID, number, type, production module, and line are required."
      );
      return;
    }

    setSaving(true);
    try {
      const url = editingMachine
        ? `/api/machines/${editingMachine.id}`
        : "/api/machines";
      const method = editingMachine ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          machineCode: form.machineCode.trim(),
          machineNumber: form.machineNumber.trim(),
          brand: form.brand.trim(),
          model: form.model.trim(),
          serialNumber: form.serialNumber.trim(),
          description: form.description.trim(),
        }),
      });
      const data = (await res.json()) as {
        machine?: MachineDocument;
        error?: string;
      };
      if (!res.ok || !data.machine) {
        setFormError(data.error || "Unable to save machine.");
        return;
      }

      if (editingMachine) {
        setMachines((prev) =>
          prev.map((m) => (m.id === data.machine!.id ? data.machine! : m))
        );
        setBanner({
          variant: "success",
          message: `Updated machine ${data.machine.machineNumber} (${data.machine.machineCode}).`,
        });
      } else {
        setMachines((prev) => [data.machine!, ...prev]);
        setBanner({
          variant: "success",
          message: `Registered machine ${data.machine.machineNumber} (${data.machine.machineCode}).`,
        });
      }
      setModalOpen(false);
    } catch {
      setFormError("Network error while saving machine.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (machine: MachineDocument) => {
    setBanner(null);
    setArchivingId(machine.id);
    try {
      const nextArchived = !machine.isArchived;
      const res = await fetch(`/api/machines/${machine.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isArchived: nextArchived,
          status: nextArchived ? "inactive" : "operational",
        }),
      });
      const data = (await res.json()) as {
        machine?: MachineDocument;
        error?: string;
      };
      if (!res.ok || !data.machine) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to update archive status.",
        });
        return;
      }
      setMachines((prev) =>
        prev.map((m) => (m.id === data.machine!.id ? data.machine! : m))
      );
      setBanner({
        variant: "success",
        message: nextArchived
          ? `Archived machine ${data.machine.machineCode}.`
          : `Restored machine ${data.machine.machineCode}.`,
      });
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setArchivingId(null);
    }
  };

  const openHistoryModal = async (machine: MachineDocument) => {
    setHistoryMachine(machine);
    setHistoryData(null);
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/machines/${machine.id}/history`);
      const data = (await res.json()) as MachineHistoryResponse & {
        error?: string;
      };
      if (!res.ok) {
        setHistoryError(data.error || "Unable to load history.");
      } else {
        setHistoryData(data);
      }
    } catch {
      setHistoryError("Network error while loading history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.machines.title}
        subtitle={dict.machines.subtitle}
        actions={
          isSuperAdmin && (
            <button
              type="button"
              disabled={modules.length === 0 || lines.length === 0}
              onClick={openCreateModal}
              title={
                modules.length === 0 || lines.length === 0
                  ? dict.modules.emptyTitle
                  : undefined
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              {dict.machines.addMachine}
            </button>
          )
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {isSuperAdmin && (modules.length === 0 || lines.length === 0) && (
        <AlertBanner
          variant="error"
          message="Create at least one Production Module and Production Line in Production Modules before registering sewing machines."
        />
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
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
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">
            {dict.actions.filterAll} ({dict.machines.module})
          </option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} — {m.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">
            {dict.actions.filterAll} ({dict.machines.status})
          </option>
          {(Object.keys(MACHINE_STATUS_META) as MachineStatus[]).map((st) => (
            <option key={st} value={st}>
              {t(MACHINE_STATUS_META[st].labelKey)}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 select-none dark:text-slate-300">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          {dict.machines.includeArchived}
        </label>
      </div>

      {/* Machines Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {filteredMachines.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Cog className="h-5 w-5" />}
              title={
                machines.length === 0
                  ? dict.machines.emptyTitle
                  : dict.actions.noMatchingRecords
              }
              description={dict.machines.emptyDesc}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{dict.machines.machineCode}</th>
                  <th className="px-4 py-3">{dict.machines.machineNumber}</th>
                  <th className="px-4 py-3">{dict.machines.machineType}</th>
                  <th className="px-4 py-3">
                    {dict.machines.brand} / {dict.machines.model}
                  </th>
                  <th className="px-4 py-3">
                    {dict.machines.module} / {dict.machines.line}
                  </th>
                  <th className="px-4 py-3">{dict.machines.status}</th>
                  <th className="px-4 py-3 text-right">
                    {dict.actions.actionColumn}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMachines.map((machine) => {
                  const statusMeta = MACHINE_STATUS_META[machine.status];
                  const mod = moduleMap.get(machine.moduleId);
                  const line = lineMap.get(machine.lineId);
                  return (
                    <tr
                      key={machine.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F294A] dark:text-blue-400">
                        {machine.machineCode}
                        {machine.isArchived && (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            {dict.actions.archived}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {machine.machineNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
                        {machine.machineType}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        <p className="font-medium">
                          {[machine.brand, machine.model]
                            .filter(Boolean)
                            .join(" ") || "—"}
                        </p>
                        {machine.serialNumber && (
                          <p className="font-mono text-[11px] text-slate-400">
                            S/N: {machine.serialNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {mod ? `${mod.code} — ${mod.name}` : machine.moduleId}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {line ? `${line.code} — ${line.name}` : machine.lineId}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {t(statusMeta.labelKey)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openHistoryModal(machine)}
                            title={dict.actions.viewHistory}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <History className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">
                              {dict.actions.viewHistory}
                            </span>
                          </button>

                          {canUpdateStatus && (
                            <button
                              type="button"
                              onClick={() => openEditModal(machine)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              {dict.actions.edit}
                            </button>
                          )}

                          {isSuperAdmin && (
                            <button
                              type="button"
                              disabled={archivingId === machine.id}
                              onClick={() => handleToggleArchive(machine)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {archivingId === machine.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : machine.isArchived ? (
                                <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Archive className="h-3.5 w-3.5 text-amber-600" />
                              )}
                              {machine.isArchived
                                ? dict.actions.restore
                                : dict.actions.archive}
                            </button>
                          )}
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

      {/* Register / Edit Machine Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingMachine ? dict.machines.editMachine : dict.machines.addMachine
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <AlertBanner variant="error" message={formError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.machineCode} *
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.machineCode}
                onChange={(e) =>
                  setForm((p) => ({ ...p, machineCode: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.machineNumber} *
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                placeholder="SN-101"
                value={form.machineNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, machineNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.machineType} *
              </label>
              <select
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.machineType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, machineType: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {machineTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.status} *
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    status: e.target.value as MachineStatus,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(MACHINE_STATUS_META) as MachineStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {t(MACHINE_STATUS_META[st].labelKey)}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.brand}
              </label>
              <input
                type="text"
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                placeholder="Juki"
                value={form.brand}
                onChange={(e) =>
                  setForm((p) => ({ ...p, brand: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.model}
              </label>
              <input
                type="text"
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                placeholder="DDL-8700"
                value={form.model}
                onChange={(e) =>
                  setForm((p) => ({ ...p, model: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.serialNumber}
              </label>
              <input
                type="text"
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.serialNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, serialNumber: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.installationDate}
              </label>
              <input
                type="date"
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.installationDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, installationDate: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.module} *
              </label>
              <select
                required
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.moduleId}
                onChange={(e) => handleModuleChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.machines.line} *
              </label>
              <select
                required
                disabled={Boolean(editingMachine && !isSuperAdmin)}
                value={form.lineId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, lineId: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {linesForSelectedModule.length === 0 ? (
                  <option value="">{dict.modules.emptyLines}</option>
                ) : (
                  linesForSelectedModule.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.machines.description}
            </label>
            <textarea
              rows={2}
              disabled={Boolean(editingMachine && !isSuperAdmin)}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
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
                : editingMachine
                  ? dict.actions.save
                  : dict.actions.create}
            </button>
          </div>
        </form>
      </Modal>

      {/* Machine History Modal */}
      <Modal
        open={Boolean(historyMachine)}
        onClose={() => setHistoryMachine(null)}
        title={
          historyMachine
            ? `${dict.machines.historyTitle}: ${historyMachine.machineNumber} (${historyMachine.machineCode})`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {historyLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {dict.common.loading}
          </div>
        ) : historyError ? (
          <AlertBanner variant="error" message={historyError} />
        ) : historyData &&
          historyData.breakdowns.length === 0 &&
          historyData.auditEvents.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title={dict.machines.historyEmpty}
            description={dict.machines.emptyDesc}
          />
        ) : (
          <div className="space-y-5">
            {historyData && historyData.breakdowns.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                  {dict.nav.breakdowns}
                </h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {historyData.breakdowns.map((b) => (
                    <li
                      key={b.id}
                      className="flex items-center justify-between px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {b.referenceNumber} &middot; {b.problemCategory}
                        </p>
                        <p className="text-slate-500">{b.problemDescription}</p>
                      </div>
                      <div className="text-right">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                          {b.status}
                        </span>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {new Date(b.reportedAt).toLocaleString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {historyData && historyData.auditEvents.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                  {dict.nav.auditLogs}
                </h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {historyData.auditEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {ev.action}
                        </span>
                        <span className="ml-2 text-slate-500">
                          ({ev.actorEmail})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
