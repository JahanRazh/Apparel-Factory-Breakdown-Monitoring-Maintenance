"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Loader2,
  Navigation,
  Package,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import {
  BREAKDOWN_PRIORITY_META,
  BREAKDOWN_STATUS_META,
} from "@/lib/constants/breakdowns";
import {
  calculateBreakdownDowntime,
  formatMinutesLabel,
} from "@/lib/repairs/downtime";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import {
  FIRESTORE_COLLECTIONS,
  type BreakdownDocument,
  type BreakdownStatus,
  type RepairLogDocument,
} from "@/types/firestore";

interface RepairsClientProps {
  initialBreakdowns: BreakdownDocument[];
  requireSupervisorVerification: boolean;
}

const REPAIR_PIPELINE_STAGES: BreakdownStatus[] = [
  "assigned",
  "accepted",
  "on_the_way",
  "arrived",
  "repairing",
  "waiting_for_spare_parts",
  "repair_completed",
  "supervisor_verification",
  "machine_operational",
];

export function RepairsClient({
  initialBreakdowns,
  requireSupervisorVerification,
}: RepairsClientProps) {
  const { dict, t } = useLanguage();
  const { session, firebaseUser } = useAuth();

  const canVerify =
    session?.role === "super_admin" ||
    session?.role === "maintenance_manager" ||
    session?.role === "supervisor";

  const [activeTab, setActiveTab] = useState<
    "active" | "verification" | "completed"
  >("active");
  const [breakdowns, setBreakdowns] =
    useState<BreakdownDocument[]>(initialBreakdowns);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Repair detail / status update modal
  const [editTarget, setEditTarget] = useState<BreakdownDocument | null>(null);
  const [repairForm, setRepairForm] = useState({
    newStatus: "repairing" as BreakdownStatus,
    problemDiagnosis: "",
    repairActions: "",
    partsUsed: "",
    repairRemarks: "",
    completionNotes: "",
    remarks: "",
  });
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Timeline modal
  const [timelineTarget, setTimelineTarget] =
    useState<BreakdownDocument | null>(null);
  const [timelineLogs, setTimelineLogs] = useState<RepairLogDocument[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  // Refresh ongoing duration display every 30s
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Real-time Firestore listener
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
          const res = await fetch("/api/repairs", { cache: "no-store" });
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
        // Ignore client listener restriction
      }
    );

    return () => unsub();
  }, [firebaseUser]);

  const activeJobs = useMemo(
    () =>
      breakdowns.filter(
        (b) =>
          b.status !== "machine_operational" &&
          b.status !== "supervisor_verification" &&
          b.status !== "repair_completed" &&
          b.status !== "reported"
      ),
    [breakdowns]
  );

  const verificationJobs = useMemo(
    () =>
      breakdowns.filter(
        (b) =>
          b.status === "supervisor_verification" ||
          b.status === "repair_completed"
      ),
    [breakdowns]
  );

  const completedJobs = useMemo(
    () => breakdowns.filter((b) => b.status === "machine_operational"),
    [breakdowns]
  );

  const displayedList =
    activeTab === "active"
      ? activeJobs
      : activeTab === "verification"
        ? verificationJobs
        : completedJobs;

  const openUpdateModal = (
    b: BreakdownDocument,
    suggestedStatus?: BreakdownStatus
  ) => {
    setEditTarget(b);
    setFormError(null);
    setRepairForm({
      newStatus:
        suggestedStatus ||
        (b.status === "accepted" || b.status === "on_the_way" || b.status === "arrived"
          ? "repairing"
          : b.status === "waiting_for_spare_parts"
            ? "repairing"
            : "repair_completed"),
      problemDiagnosis: b.problemDiagnosis || "",
      repairActions: b.repairActions || "",
      partsUsed: b.partsUsed || "",
      repairRemarks: b.repairRemarks || "",
      completionNotes: b.completionNotes || "",
      remarks: "",
    });
  };

  const submitQuickTransition = async (
    b: BreakdownDocument,
    nextStatus: BreakdownStatus,
    remarksText?: string
  ) => {
    setBanner(null);
    setBusyId(b.id);
    try {
      const res = await fetch(`/api/repairs/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStatus: nextStatus,
          remarks: remarksText,
        }),
      });
      const data = (await res.json()) as {
        breakdown?: BreakdownDocument;
        error?: string;
      };
      if (!res.ok || !data.breakdown) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to update repair status.",
        });
        return;
      }
      setBreakdowns((prev) =>
        prev.map((item) =>
          item.id === data.breakdown!.id ? data.breakdown! : item
        )
      );
      setBanner({
        variant: "success",
        message: `${data.breakdown.referenceNumber} updated to ${t(BREAKDOWN_STATUS_META[data.breakdown.status].labelKey)}.`,
      });
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRepairForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setFormError(null);
    setSavingForm(true);
    try {
      const res = await fetch(`/api/repairs/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStatus: repairForm.newStatus,
          problemDiagnosis: repairForm.problemDiagnosis,
          repairActions: repairForm.repairActions,
          partsUsed: repairForm.partsUsed,
          repairRemarks: repairForm.repairRemarks,
          completionNotes: repairForm.completionNotes,
          remarks: repairForm.remarks,
        }),
      });
      const data = (await res.json()) as {
        breakdown?: BreakdownDocument;
        error?: string;
      };
      if (!res.ok || !data.breakdown) {
        setFormError(data.error || "Unable to save repair progress.");
        return;
      }
      setBreakdowns((prev) =>
        prev.map((item) =>
          item.id === data.breakdown!.id ? data.breakdown! : item
        )
      );
      setBanner({
        variant: "success",
        message: `Updated ${data.breakdown.referenceNumber} (${t(BREAKDOWN_STATUS_META[data.breakdown.status].labelKey)}).`,
      });
      setEditTarget(null);
    } catch {
      setFormError("Network error while saving repair progress.");
    } finally {
      setSavingForm(false);
    }
  };

  const openTimeline = async (b: BreakdownDocument) => {
    setTimelineTarget(b);
    setTimelineLogs([]);
    setLoadingTimeline(true);
    try {
      const res = await fetch(
        `/api/repairs?breakdownId=${encodeURIComponent(b.id)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { logs?: RepairLogDocument[] };
        setTimelineLogs(data.logs || []);
      }
    } finally {
      setLoadingTimeline(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title={dict.repairs.title} subtitle={dict.repairs.subtitle} />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {requireSupervisorVerification && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs font-medium text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{dict.repairs.verificationRequiredNotice}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("active")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "active"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <Wrench className="h-4 w-4" />
          {dict.repairs.workbenchTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {activeJobs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("verification")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "verification"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          {dict.repairs.verificationTab}
          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs text-purple-700 dark:bg-purple-950/50 dark:text-purple-300">
            {verificationJobs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("completed")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "completed"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {dict.repairs.completedTab}
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            {completedJobs.length}
          </span>
        </button>
      </div>

      {/* Job Cards List */}
      {displayedList.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" />}
            title={
              activeTab === "active"
                ? dict.repairs.emptyActiveTitle
                : activeTab === "verification"
                  ? dict.repairs.emptyVerificationTitle
                  : dict.repairs.emptyCompletedTitle
            }
            description={
              activeTab === "active"
                ? dict.repairs.emptyActiveDesc
                : activeTab === "verification"
                  ? dict.repairs.emptyVerificationDesc
                  : dict.repairs.emptyCompletedDesc
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {displayedList.map((b) => {
            const statusMeta = BREAKDOWN_STATUS_META[b.status];
            const priorityMeta = BREAKDOWN_PRIORITY_META[b.priority];
            const downtime = calculateBreakdownDowntime(b, nowTick);
            const currentStageIndex = REPAIR_PIPELINE_STAGES.indexOf(b.status);

            return (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Header */}
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0F294A] dark:text-blue-400">
                        {b.referenceNumber}
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${priorityMeta.badgeClass}`}
                      >
                        {t(priorityMeta.labelKey)}
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                      >
                        {t(statusMeta.labelKey)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {b.machineNumber} ({b.machineCode}) &middot;{" "}
                      {b.machineType}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {b.moduleName} &middot; {b.lineName} &middot;{" "}
                      {dict.breakdowns.assignedMechanic}:{" "}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {b.assignedMechanicName || "—"}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openTimeline(b)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <History className="h-3.5 w-3.5" />
                      {dict.repairs.viewTimeline}
                    </button>

                    {b.status !== "machine_operational" &&
                      b.status !== "supervisor_verification" && (
                        <button
                          type="button"
                          onClick={() => openUpdateModal(b)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173B69] dark:bg-blue-600"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          {dict.repairs.updateProgress}
                        </button>
                      )}
                  </div>
                </div>

                {/* Problem & Diagnosis details */}
                <div className="mt-3 rounded-lg bg-slate-50/80 p-3 text-xs dark:bg-slate-950/40">
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">
                      {dict.breakdowns.problemDescription}:
                    </span>{" "}
                    {b.problemDescription}
                  </p>
                  {(b.problemDiagnosis || b.repairActions || b.partsUsed) && (
                    <div className="mt-2 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-2 sm:grid-cols-3 dark:border-slate-800">
                      {b.problemDiagnosis && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">
                            {dict.repairs.problemDiagnosis}:
                          </span>{" "}
                          {b.problemDiagnosis}
                        </p>
                      )}
                      {b.repairActions && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">
                            {dict.repairs.repairActions}:
                          </span>{" "}
                          {b.repairActions}
                        </p>
                      )}
                      {b.partsUsed && (
                        <p className="text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">
                            {dict.repairs.partsUsed}:
                          </span>{" "}
                          {b.partsUsed}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* 9-Stage Progress Stepper */}
                <div className="mt-4 overflow-x-auto pb-1">
                  <div className="flex min-w-[700px] items-center gap-1">
                    {REPAIR_PIPELINE_STAGES.map((stage, idx) => {
                      const reached =
                        currentStageIndex >= idx && currentStageIndex !== -1;
                      const isCurrent = b.status === stage;
                      return (
                        <div key={stage} className="flex flex-1 flex-col items-center">
                          <div
                            className={`h-1.5 w-full rounded-full ${
                              isCurrent
                                ? "bg-blue-600 dark:bg-blue-400"
                                : reached
                                  ? "bg-emerald-500"
                                  : "bg-slate-200 dark:bg-slate-800"
                            }`}
                          />
                          <span
                            className={`mt-1 text-center text-[10px] leading-tight ${
                              isCurrent
                                ? "font-bold text-[#0F294A] dark:text-blue-300"
                                : reached
                                  ? "font-medium text-emerald-700 dark:text-emerald-400"
                                  : "text-slate-400"
                            }`}
                          >
                            {t(BREAKDOWN_STATUS_META[stage].labelKey)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Downtime & Milestone Timings */}
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-6 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {dict.repairs.assignmentResponseTime}
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatMinutesLabel(downtime.assignmentResponseMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {dict.repairs.acceptanceTime}
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatMinutesLabel(downtime.mechanicAcceptanceMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {dict.repairs.arrivalTime}
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatMinutesLabel(downtime.mechanicArrivalMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {dict.repairs.repairDuration}
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatMinutesLabel(downtime.repairDurationMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {dict.repairs.waitingPartsDuration}
                    </p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatMinutesLabel(downtime.waitingForPartsMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">
                      {b.status === "machine_operational"
                        ? dict.repairs.totalDowntime
                        : dict.repairs.ongoingDuration}
                    </p>
                    <p
                      className={`inline-flex items-center gap-1 font-bold ${
                        b.status === "machine_operational"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {formatMinutesLabel(
                        b.status === "machine_operational"
                          ? downtime.totalDowntimeMinutes
                          : downtime.ongoingDurationMinutes
                      )}
                    </p>
                  </div>
                </div>

                {/* Quick Transition & Supervisor Verification Buttons */}
                {b.status !== "machine_operational" && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {b.status === "accepted" && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => submitQuickTransition(b, "on_the_way")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        {dict.breakdowns.statuses.on_the_way}
                      </button>
                    )}

                    {(b.status === "accepted" || b.status === "on_the_way") && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => submitQuickTransition(b, "arrived")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
                      >
                        {dict.breakdowns.statuses.arrived}
                      </button>
                    )}

                    {(b.status === "arrived" ||
                      b.status === "accepted" ||
                      b.status === "waiting_for_spare_parts") && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => submitQuickTransition(b, "repairing")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        {dict.breakdowns.statuses.repairing}
                      </button>
                    )}

                    {b.status === "repairing" && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() =>
                            submitQuickTransition(b, "waiting_for_spare_parts")
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50 dark:border-orange-800 dark:bg-orange-950/30 dark:text-orange-200"
                        >
                          <Package className="h-3.5 w-3.5" />
                          {dict.breakdowns.statuses.waiting_for_spare_parts}
                        </button>
                        <button
                          type="button"
                          onClick={() => openUpdateModal(b, "repair_completed")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {dict.breakdowns.statuses.repair_completed}
                        </button>
                      </>
                    )}

                    {(b.status === "supervisor_verification" ||
                      b.status === "repair_completed") &&
                      canVerify && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() =>
                              submitQuickTransition(
                                b,
                                "repairing",
                                "Returned by supervisor for further repair."
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:text-amber-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {dict.repairs.returnForRework}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() =>
                              submitQuickTransition(
                                b,
                                "machine_operational",
                                "Verified operational by supervisor."
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            {busyId === b.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            )}
                            {dict.repairs.verifyCompletion}
                          </button>
                        </>
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Update Repair Progress & Details Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={
          editTarget
            ? `${dict.repairs.updateProgress}: ${editTarget.referenceNumber}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {editTarget && (
          <form onSubmit={handleSaveRepairForm} className="space-y-4">
            {formError && <AlertBanner variant="error" message={formError} />}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.common.status}
              </label>
              <select
                value={repairForm.newStatus}
                onChange={(e) =>
                  setRepairForm((p) => ({
                    ...p,
                    newStatus: e.target.value as BreakdownStatus,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="on_the_way">
                  {dict.breakdowns.statuses.on_the_way}
                </option>
                <option value="arrived">
                  {dict.breakdowns.statuses.arrived}
                </option>
                <option value="repairing">
                  {dict.breakdowns.statuses.repairing}
                </option>
                <option value="waiting_for_spare_parts">
                  {dict.breakdowns.statuses.waiting_for_spare_parts}
                </option>
                <option value="repair_completed">
                  {dict.breakdowns.statuses.repair_completed}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.repairs.problemDiagnosis}
              </label>
              <textarea
                rows={2}
                value={repairForm.problemDiagnosis}
                onChange={(e) =>
                  setRepairForm((p) => ({
                    ...p,
                    problemDiagnosis: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.repairs.repairActions}
              </label>
              <textarea
                rows={2}
                value={repairForm.repairActions}
                onChange={(e) =>
                  setRepairForm((p) => ({
                    ...p,
                    repairActions: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.repairs.partsUsed}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Looper #LP-22 (1 pc)"
                  value={repairForm.partsUsed}
                  onChange={(e) =>
                    setRepairForm((p) => ({ ...p, partsUsed: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.repairs.repairRemarks}
                </label>
                <input
                  type="text"
                  value={repairForm.repairRemarks}
                  onChange={(e) =>
                    setRepairForm((p) => ({
                      ...p,
                      repairRemarks: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.repairs.completionNotes}
              </label>
              <textarea
                rows={2}
                value={repairForm.completionNotes}
                onChange={(e) =>
                  setRepairForm((p) => ({
                    ...p,
                    completionNotes: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.repairs.statusRemarks}
              </label>
              <input
                type="text"
                value={repairForm.remarks}
                onChange={(e) =>
                  setRepairForm((p) => ({ ...p, remarks: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
              >
                {savingForm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {savingForm ? dict.actions.saving : dict.actions.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Repair Timeline Modal */}
      <Modal
        open={Boolean(timelineTarget)}
        onClose={() => setTimelineTarget(null)}
        title={
          timelineTarget
            ? `${dict.repairs.timelineTitle}: ${timelineTarget.referenceNumber}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {loadingTimeline ? (
          <div className="flex items-center justify-center py-8 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {dict.common.loading}
          </div>
        ) : timelineLogs.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title={dict.repairs.timelineEmpty}
            description=""
          />
        ) : (
          <ol className="space-y-3">
            {timelineLogs.map((log) => (
              <li
                key={log.id}
                className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {log.previousStatus} &rarr; {log.newStatus}
                  </span>
                  <span suppressHydrationWarning className="text-[11px] text-slate-400">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {log.remarks}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Updated by: {log.updatedByName} ({log.updatedBy})
                </p>
              </li>
            ))}
          </ol>
        )}
      </Modal>
    </div>
  );
}
