"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, onSnapshot } from "firebase/firestore";
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import {
  BREAKDOWN_PRIORITY_META,
  BREAKDOWN_STATUS_META,
  PROBLEM_CATEGORY_META,
} from "@/lib/constants/breakdowns";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type BreakdownPriority,
  type BreakdownStatus,
  type MachineDocument,
  type ProblemCategory,
  type ProductionLineDocument,
  type ProductionModuleDocument,
} from "@/types/firestore";

interface BreakdownsClientProps {
  initialBreakdowns: BreakdownDocument[];
  modules: ProductionModuleDocument[];
  lines: ProductionLineDocument[];
  machines: MachineDocument[];
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.72);
        resolve(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function BreakdownsClient({
  initialBreakdowns,
  modules,
  lines,
  machines,
}: BreakdownsClientProps) {
  const { dict, t } = useLanguage();
  const { session, firebaseUser } = useAuth();

  const canReport =
    session?.role === "super_admin" ||
    session?.role === "maintenance_manager" ||
    session?.role === "supervisor" ||
    session?.role === "operator";
  const canAssign =
    session?.role === "super_admin" ||
    session?.role === "maintenance_manager" ||
    session?.role === "supervisor";
  const canOverrideDuplicate = canAssign;

  const [breakdowns, setBreakdowns] =
    useState<BreakdownDocument[]>(initialBreakdowns);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");

  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [allowDuplicateOption, setAllowDuplicateOption] = useState(false);
  const [duplicateOverrideChecked, setDuplicateOverrideChecked] =
    useState(false);

  const [form, setForm] = useState({
    moduleId: "",
    lineId: "",
    machineId: "",
    problemCategory: "mechanical" as ProblemCategory,
    priority: "medium" as BreakdownPriority,
    problemDescription: "",
    photoDataUrl: "" as string,
  });

  // Photo preview modal
  const [previewPhoto, setPreviewPhoto] = useState<{
    ref: string;
    url: string;
  } | null>(null);

  // Real-time Firestore listener for live breakdown table updates
  useEffect(() => {
    if (!firebaseUser) return;
    const db = getFirebaseClientDb();
    if (!db) return;

    let initial = true;
    const unsub = onSnapshot(
      collection(db, FIRESTORE_COLLECTIONS.BREAKDOWNS),
      async () => {
        if (initial) {
          initial = false;
          return;
        }
        try {
          const res = await fetch("/api/breakdowns", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as {
              breakdowns?: BreakdownDocument[];
            };
            if (data.breakdowns) setBreakdowns(data.breakdowns);
          }
        } catch {
          // Ignore silent refresh error
        }
      },
      () => {
        // Silently ignore client listener restrictions
      }
    );

    return () => unsub();
  }, [firebaseUser]);

  const activeMachines = useMemo(
    () => machines.filter((m) => !m.isArchived && m.status !== "inactive"),
    [machines]
  );

  const linesForModule = useMemo(
    () => lines.filter((l) => l.moduleId === form.moduleId),
    [lines, form.moduleId]
  );

  const machinesForLine = useMemo(
    () => activeMachines.filter((m) => m.lineId === form.lineId),
    [activeMachines, form.lineId]
  );

  const selectedMachine = useMemo(
    () => activeMachines.find((m) => m.id === form.machineId) || null,
    [activeMachines, form.machineId]
  );

  const counts = useMemo(() => {
    let open = 0;
    let criticalHigh = 0;
    let escalated = 0;
    for (const b of breakdowns) {
      if (b.status !== "machine_operational") {
        open += 1;
        if (b.priority === "critical" || b.priority === "high") {
          criticalHigh += 1;
        }
      }
      if (b.isEscalated && b.status !== "machine_operational") {
        escalated += 1;
      }
    }
    return { total: breakdowns.length, open, criticalHigh, escalated };
  }, [breakdowns]);

  const filteredBreakdowns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return breakdowns.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (priorityFilter !== "all" && b.priority !== priorityFilter) return false;
      if (moduleFilter !== "all" && b.moduleId !== moduleFilter) return false;
      if (!q) return true;
      return (
        b.referenceNumber.toLowerCase().includes(q) ||
        b.machineNumber.toLowerCase().includes(q) ||
        b.machineCode.toLowerCase().includes(q) ||
        b.problemDescription.toLowerCase().includes(q) ||
        (b.assignedMechanicName || "").toLowerCase().includes(q)
      );
    });
  }, [breakdowns, statusFilter, priorityFilter, moduleFilter, searchQuery]);

  const openReportModal = () => {
    const defaultModuleId = modules[0]?.id || "";
    const defaultLineId =
      lines.find((l) => l.moduleId === defaultModuleId)?.id || "";
    const defaultMachineId =
      activeMachines.find((m) => m.lineId === defaultLineId)?.id || "";

    setForm({
      moduleId: defaultModuleId,
      lineId: defaultLineId,
      machineId: defaultMachineId,
      problemCategory: "mechanical",
      priority: "medium",
      problemDescription: "",
      photoDataUrl: "",
    });
    setFormError(null);
    setAllowDuplicateOption(false);
    setDuplicateOverrideChecked(false);
    setReportOpen(true);
  };

  const handleModuleChange = (moduleId: string) => {
    const nextLineId = lines.find((l) => l.moduleId === moduleId)?.id || "";
    const nextMachineId =
      activeMachines.find((m) => m.lineId === nextLineId)?.id || "";
    setForm((p) => ({
      ...p,
      moduleId,
      lineId: nextLineId,
      machineId: nextMachineId,
    }));
    setAllowDuplicateOption(false);
    setDuplicateOverrideChecked(false);
  };

  const handleLineChange = (lineId: string) => {
    const nextMachineId =
      activeMachines.find((m) => m.lineId === lineId)?.id || "";
    setForm((p) => ({
      ...p,
      lineId,
      machineId: nextMachineId,
    }));
    setAllowDuplicateOption(false);
    setDuplicateOverrideChecked(false);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setForm((p) => ({ ...p, photoDataUrl: "" }));
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      if (compressed.length > 450_000) {
        setFormError("Selected image is too large even after compression.");
        return;
      }
      setFormError(null);
      setForm((p) => ({ ...p, photoDataUrl: compressed }));
    } catch {
      setFormError("Could not process selected photograph.");
    }
  };

  const handleSubmitBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.machineId || !form.problemDescription.trim()) {
      setFormError("Machine selection and problem description are required.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/breakdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          machineId: form.machineId,
          problemCategory: form.problemCategory,
          priority: form.priority,
          problemDescription: form.problemDescription.trim(),
          photoDataUrl: form.photoDataUrl || undefined,
          allowDuplicateOverride: duplicateOverrideChecked,
        }),
      });

      const data = (await res.json()) as {
        breakdown?: BreakdownDocument;
        assignment?: { mechanicName: string; suitabilityScore: number } | null;
        escalated?: boolean;
        canOverride?: boolean;
        error?: string;
      };

      if (!res.ok || !data.breakdown) {
        if (res.status === 409 && data.canOverride && canOverrideDuplicate) {
          setAllowDuplicateOption(true);
        }
        setFormError(data.error || "Unable to submit breakdown report.");
        return;
      }

      setBreakdowns((prev) => [data.breakdown!, ...prev]);
      let msg = `Reported breakdown ${data.breakdown.referenceNumber} for ${data.breakdown.machineNumber}.`;
      if (data.assignment) {
        msg += ` Smart Assignment: ${data.assignment.mechanicName} (${data.assignment.suitabilityScore}% match).`;
      } else if (data.escalated) {
        msg += " Escalated: no eligible available mechanic found.";
      }
      setBanner({ variant: "success", message: msg });
      setReportOpen(false);
    } catch {
      setFormError("Network error while submitting breakdown report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.breakdowns.title}
        subtitle={dict.breakdowns.subtitle}
        actions={
          canReport && (
            <button
              type="button"
              disabled={activeMachines.length === 0}
              onClick={openReportModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              {dict.breakdowns.reportBreakdown}
            </button>
          )
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {activeMachines.length === 0 && (
        <AlertBanner
          variant="error"
          message="Register at least one active sewing machine in Machine Management before reporting breakdowns."
        />
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">
            Total Incidents
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold text-amber-700 uppercase dark:text-amber-300">
            {dict.dashboard.kpis.pendingBreakdowns}
          </p>
          <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-200">
            {counts.open}
          </p>
        </div>
        <div className="rounded-xl border border-red-200/80 bg-red-50/50 px-4 py-3 dark:border-red-900/50 dark:bg-red-950/20">
          <p className="text-[11px] font-semibold text-red-700 uppercase dark:text-red-300">
            {dict.breakdowns.priorities.high} /{" "}
            {dict.breakdowns.priorities.critical}
          </p>
          <p className="mt-1 text-xl font-bold text-red-800 dark:text-red-200">
            {counts.criticalHigh}
          </p>
        </div>
        <div className="rounded-xl border border-orange-200/80 bg-orange-50/50 px-4 py-3 dark:border-orange-900/50 dark:bg-orange-950/20">
          <p className="text-[11px] font-semibold text-orange-700 uppercase dark:text-orange-300">
            {dict.breakdowns.escalatedBadge}
          </p>
          <p className="mt-1 text-xl font-bold text-orange-800 dark:text-orange-200">
            {counts.escalated}
          </p>
        </div>
      </div>

      {/* Filters */}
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
            {dict.actions.filterAll} ({dict.breakdowns.module})
          </option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} — {m.name}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">
            {dict.actions.filterAll} ({dict.breakdowns.priority})
          </option>
          {(Object.keys(BREAKDOWN_PRIORITY_META) as BreakdownPriority[]).map(
            (pr) => (
              <option key={pr} value={pr}>
                {t(BREAKDOWN_PRIORITY_META[pr].labelKey)}
              </option>
            )
          )}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">
            {dict.actions.filterAll} ({dict.common.status})
          </option>
          {(Object.keys(BREAKDOWN_STATUS_META) as BreakdownStatus[]).map(
            (st) => (
              <option key={st} value={st}>
                {t(BREAKDOWN_STATUS_META[st].labelKey)}
              </option>
            )
          )}
        </select>
      </div>

      {/* Breakdowns Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {filteredBreakdowns.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<AlertTriangle className="h-5 w-5" />}
              title={
                breakdowns.length === 0
                  ? dict.breakdowns.emptyTitle
                  : dict.actions.noMatchingRecords
              }
              description={dict.breakdowns.emptyDesc}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{dict.breakdowns.referenceNumber}</th>
                  <th className="px-4 py-3">{dict.breakdowns.machine}</th>
                  <th className="px-4 py-3">
                    {dict.breakdowns.problemCategory}
                  </th>
                  <th className="px-4 py-3">{dict.breakdowns.priority}</th>
                  <th className="px-4 py-3">{dict.common.status}</th>
                  <th className="px-4 py-3">
                    {dict.breakdowns.assignedMechanic}
                  </th>
                  <th className="px-4 py-3">{dict.breakdowns.reportedAt}</th>
                  {canAssign && (
                    <th className="px-4 py-3 text-right">
                      {dict.actions.actionColumn}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBreakdowns.map((b) => {
                  const priorityMeta = BREAKDOWN_PRIORITY_META[b.priority];
                  const statusMeta = BREAKDOWN_STATUS_META[b.status];
                  return (
                    <tr
                      key={b.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#0F294A] dark:text-blue-400">
                            {b.referenceNumber}
                          </span>
                          {b.photoDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  ref: b.referenceNumber,
                                  url: b.photoDataUrl!,
                                })
                              }
                              title="View attached photo"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {b.isEscalated && b.status !== "machine_operational" && (
                          <span className="mt-1 inline-block rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                            {dict.breakdowns.escalatedBadge}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {b.machineNumber} ({b.machineCode})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {b.machineType}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {b.moduleName} &middot; {b.lineName}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {t(PROBLEM_CATEGORY_META[b.problemCategory].labelKey)}
                        </p>
                        <p className="line-clamp-2 text-slate-500 dark:text-slate-400">
                          {b.problemDescription}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${priorityMeta.badgeClass}`}
                        >
                          {t(priorityMeta.labelKey)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {t(statusMeta.labelKey)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                        {b.assignedMechanicName || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        <p>{b.reportedByName}</p>
                        <p suppressHydrationWarning className="text-[11px]">
                          {new Date(b.reportedAt).toLocaleString()}
                        </p>
                      </td>
                      {canAssign && (
                        <td className="px-4 py-3 text-right">
                          {b.status !== "machine_operational" && (
                            <Link
                              href={`/assignments?breakdownId=${b.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0F294A]/10 px-2.5 py-1.5 text-xs font-semibold text-[#0F294A] transition hover:bg-[#0F294A] hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {dict.breakdowns.assignMechanicAction}
                            </Link>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Report Breakdown Modal */}
      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={dict.breakdowns.reportBreakdown}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmitBreakdown} className="space-y-4">
          {formError && <AlertBanner variant="error" message={formError} />}

          {allowDuplicateOption && canOverrideDuplicate && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
              <input
                type="checkbox"
                checked={duplicateOverrideChecked}
                onChange={(e) => setDuplicateOverrideChecked(e.target.checked)}
                className="h-4 w-4 rounded border-amber-400"
              />
              {dict.breakdowns.duplicateOverride}
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.breakdowns.module} *
              </label>
              <select
                required
                value={form.moduleId}
                onChange={(e) => handleModuleChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
                {dict.breakdowns.line} *
              </label>
              <select
                required
                value={form.lineId}
                onChange={(e) => handleLineChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {linesForModule.length === 0 ? (
                  <option value="">{dict.modules.emptyLines}</option>
                ) : (
                  linesForModule.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.breakdowns.machine} *
              </label>
              <select
                required
                value={form.machineId}
                onChange={(e) => {
                  setForm((p) => ({ ...p, machineId: e.target.value }));
                  setAllowDuplicateOption(false);
                  setDuplicateOverrideChecked(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {machinesForLine.length === 0 ? (
                  <option value="">{dict.modules.emptyLineMachines}</option>
                ) : (
                  machinesForLine.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.machineNumber} ({m.machineCode})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.breakdowns.machineType}
              </label>
              <input
                type="text"
                readOnly
                value={selectedMachine?.machineType || "—"}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.breakdowns.problemCategory} *
              </label>
              <select
                value={form.problemCategory}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    problemCategory: e.target.value as ProblemCategory,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(PROBLEM_CATEGORY_META) as ProblemCategory[]).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {t(PROBLEM_CATEGORY_META[cat].labelKey)}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.breakdowns.priority} *
              </label>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    priority: e.target.value as BreakdownPriority,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(BREAKDOWN_PRIORITY_META) as BreakdownPriority[]).map(
                  (pr) => (
                    <option key={pr} value={pr}>
                      {t(BREAKDOWN_PRIORITY_META[pr].labelKey)}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.breakdowns.problemDescription} *
            </label>
            <textarea
              required
              rows={3}
              value={form.problemDescription}
              onChange={(e) =>
                setForm((p) => ({ ...p, problemDescription: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.breakdowns.photoAttachment}
            </label>
            <div className="mt-1 flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Camera className="h-4 w-4" />
                <span>Select Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">
                {dict.breakdowns.photoHint}
              </span>
            </div>
            {form.photoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.photoDataUrl}
                alt="Breakdown attachment preview"
                className="mt-2 h-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
              />
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || !form.machineId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {dict.breakdowns.reportBreakdown}
            </button>
          </div>
        </form>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal
        open={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        title={previewPhoto ? `${previewPhoto.ref}` : ""}
      >
        {previewPhoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewPhoto.url}
            alt={previewPhoto.ref}
            className="max-h-[70vh] w-full rounded-lg object-contain"
          />
        )}
      </Modal>
    </div>
  );
}
