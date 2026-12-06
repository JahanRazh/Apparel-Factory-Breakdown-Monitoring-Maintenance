"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  Clock,
  History,
  Loader2,
  RefreshCw,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import {
  ASSIGNMENT_STATUS_META,
  BREAKDOWN_PRIORITY_META,
} from "@/lib/constants/breakdowns";
import type { MechanicRecommendation } from "@/lib/assignments/scoring";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { AssignmentDocument, BreakdownDocument } from "@/types/firestore";

interface AssignmentsClientProps {
  initialAssignments: AssignmentDocument[];
  openBreakdowns: BreakdownDocument[];
  initialSelectedBreakdownId?: string;
}

export function AssignmentsClient({
  initialAssignments,
  openBreakdowns,
  initialSelectedBreakdownId,
}: AssignmentsClientProps) {
  const { dict, t } = useLanguage();
  const { session } = useAuth();
  const isManager =
    session?.role === "super_admin" ||
    session?.role === "maintenance_manager" ||
    session?.role === "supervisor";

  const [activeTab, setActiveTab] = useState<
    "active" | "recommend" | "history"
  >(initialSelectedBreakdownId && isManager ? "recommend" : "active");

  const [assignments, setAssignments] =
    useState<AssignmentDocument[]>(initialAssignments);
  const [selectedBreakdownId, setSelectedBreakdownId] = useState<string>(
    initialSelectedBreakdownId || openBreakdowns[0]?.id || ""
  );
  const [recommendations, setRecommendations] = useState<
    MechanicRecommendation[]
  >([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkingTimeouts, setCheckingTimeouts] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AssignmentDocument | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const fetchRecommendations = useCallback(
    async (breakdownId: string) => {
      if (!breakdownId || !isManager) {
        setRecommendations([]);
        return;
      }
      setLoadingRecs(true);
      try {
        const res = await fetch(
          `/api/assignments?breakdownId=${encodeURIComponent(breakdownId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            assignments?: AssignmentDocument[];
            recommendations?: MechanicRecommendation[] | null;
          };
          if (data.assignments) setAssignments(data.assignments);
          setRecommendations(data.recommendations || []);
        }
      } finally {
        setLoadingRecs(false);
      }
    },
    [isManager]
  );

  useEffect(() => {
    if (activeTab === "recommend" && selectedBreakdownId) {
      void fetchRecommendations(selectedBreakdownId);
    }
  }, [activeTab, selectedBreakdownId, fetchRecommendations]);

  const activeAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const isLive =
        a.status === "pending_approval" ||
        a.status === "assigned" ||
        a.status === "accepted";
      if (!isLive) return false;
      if (session?.role === "mechanic") {
        return a.mechanicUserId === session.uid;
      }
      return true;
    });
  }, [assignments, session]);

  const historyAssignments = useMemo(() => {
    if (session?.role === "mechanic") {
      return assignments.filter((a) => a.mechanicUserId === session.uid);
    }
    return assignments;
  }, [assignments, session]);

  const selectedBreakdown = useMemo(
    () => openBreakdowns.find((b) => b.id === selectedBreakdownId) || null,
    [openBreakdowns, selectedBreakdownId]
  );

  const handleAssignMechanic = async (mechanicId: string) => {
    if (!selectedBreakdownId) return;
    setBanner(null);
    setBusyId(mechanicId);
    try {
      const isReassign = Boolean(selectedBreakdown?.activeAssignmentId);
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          breakdownId: selectedBreakdownId,
          mechanicId,
          isReassign,
        }),
      });
      const data = (await res.json()) as {
        assignment?: AssignmentDocument;
        error?: string;
      };
      if (!res.ok || !data.assignment) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to assign mechanic.",
        });
        return;
      }
      setBanner({
        variant: "success",
        message: `Assigned ${data.assignment.mechanicName} to ${data.assignment.breakdownRef} (${data.assignment.suitabilityScore}% match).`,
      });
      await fetchRecommendations(selectedBreakdownId);
      setActiveTab("active");
    } catch {
      setBanner({
        variant: "error",
        message: "Network error while assigning mechanic.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (
    assignment: AssignmentDocument,
    action: "accept" | "approve"
  ) => {
    setBanner(null);
    setBusyId(assignment.id);
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        assignment?: AssignmentDocument;
        error?: string;
      };
      if (!res.ok || !data.assignment) {
        setBanner({
          variant: "error",
          message: data.error || "Failed to update assignment.",
        });
        return;
      }
      setAssignments((prev) =>
        prev.map((a) => (a.id === data.assignment!.id ? data.assignment! : a))
      );
      setBanner({
        variant: "success",
        message:
          action === "approve"
            ? `Approved and dispatched ${assignment.mechanicName} for ${assignment.breakdownRef}.`
            : `Accepted assignment for ${assignment.breakdownRef}.`,
      });
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    setRejectSubmitting(true);
    try {
      const res = await fetch(`/api/assignments/${rejectTarget.id}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", reason: rejectReason.trim() }),
      });
      const data = (await res.json()) as {
        assignment?: AssignmentDocument;
        error?: string;
      };
      if (!res.ok || !data.assignment) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to reject assignment.",
        });
        return;
      }
      const listRes = await fetch("/api/assignments", { cache: "no-store" });
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          assignments?: AssignmentDocument[];
        };
        if (listData.assignments) setAssignments(listData.assignments);
      }
      setBanner({
        variant: "success",
        message: `Rejected assignment ${rejectTarget.breakdownRef}. Escalated / evaluated next mechanic.`,
      });
      setRejectTarget(null);
      setRejectReason("");
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleCheckTimeouts = async () => {
    setBanner(null);
    setCheckingTimeouts(true);
    try {
      const res = await fetch("/api/assignments/escalate", { method: "POST" });
      const data = (await res.json()) as {
        escalatedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to check timeouts.",
        });
        return;
      }
      const listRes = await fetch("/api/assignments", { cache: "no-store" });
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          assignments?: AssignmentDocument[];
        };
        if (listData.assignments) setAssignments(listData.assignments);
      }
      setBanner({
        variant: "success",
        message:
          data.escalatedCount && data.escalatedCount > 0
            ? `Escalated ${data.escalatedCount} timed-out assignment(s).`
            : "No timed-out assignments found.",
      });
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setCheckingTimeouts(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.assignments.title}
        subtitle={dict.assignments.subtitle}
        actions={
          isManager && (
            <button
              type="button"
              disabled={checkingTimeouts}
              onClick={handleCheckTimeouts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {checkingTimeouts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Clock className="h-4 w-4 text-orange-500" />
              )}
              {dict.assignments.checkTimeouts}
            </button>
          )
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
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
          <UserCheck className="h-4 w-4" />
          {dict.assignments.activeTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {activeAssignments.length}
          </span>
        </button>

        {isManager && (
          <button
            type="button"
            onClick={() => setActiveTab("recommend")}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "recommend"
                ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            {dict.assignments.recommendationsTab}
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "history"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <History className="h-4 w-4" />
          {dict.assignments.historyTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {historyAssignments.length}
          </span>
        </button>
      </div>

      {/* Active Assignments Tab */}
      {activeTab === "active" && (
        <div className="space-y-4">
          {activeAssignments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title={dict.assignments.emptyTitle}
                description={dict.assignments.emptyDesc}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {activeAssignments.map((a) => {
                const statusMeta = ASSIGNMENT_STATUS_META[a.status];
                const canMechanicRespond =
                  a.status === "assigned" &&
                  (session?.role !== "mechanic" ||
                    a.mechanicUserId === session.uid);

                return (
                  <div
                    key={a.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#0F294A] dark:text-blue-400">
                          {a.breakdownRef}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {t(statusMeta.labelKey)}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-slate-400">
                            {dict.breakdowns.machine}
                          </p>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {a.machineNumber} ({a.machineType})
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">
                            {dict.breakdowns.module}
                          </p>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {a.moduleName}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">
                            {dict.breakdowns.assignedMechanic}
                          </p>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {a.mechanicName} ({a.mechanicCode})
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">
                            {dict.assignments.suitabilityScore}
                          </p>
                          <p className="font-bold text-emerald-700 dark:text-emerald-300">
                            {a.suitabilityScore}%
                          </p>
                        </div>
                      </div>

                      {a.status === "assigned" && (
                        <p
                          suppressHydrationWarning
                          className="mt-3 text-[11px] text-amber-700 dark:text-amber-300"
                        >
                          {dict.assignments.expiresAt}:{" "}
                          {new Date(a.expiresAt).toLocaleString()}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {a.status === "pending_approval" && isManager && (
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => handleRespond(a, "approve")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-50 dark:bg-blue-600"
                        >
                          {busyId === a.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          {dict.assignments.approveAndDispatch}
                        </button>
                      )}

                      {canMechanicRespond && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => handleRespond(a, "accept")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            {busyId === a.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {dict.assignments.acceptJob}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => {
                              setRejectTarget(a);
                              setRejectReason("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-300"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {dict.assignments.rejectJob}
                          </button>
                        </>
                      )}

                      {isManager && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreakdownId(a.breakdownId);
                            setActiveTab("recommend");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          {dict.assignments.reassign}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Recommendation Engine Tab */}
      {activeTab === "recommend" && isManager && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.assignments.selectBreakdown}
            </label>
            {openBreakdowns.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No open breakdowns awaiting assignment.
              </p>
            ) : (
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                <select
                  value={selectedBreakdownId}
                  onChange={(e) => setSelectedBreakdownId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {openBreakdowns.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.referenceNumber} — {b.machineNumber} ({b.machineType}) ·{" "}
                      {b.moduleName} [{b.priority.toUpperCase()}]
                    </option>
                  ))}
                </select>
                {selectedBreakdown && (
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${BREAKDOWN_PRIORITY_META[selectedBreakdown.priority].badgeClass}`}
                  >
                    {t(
                      BREAKDOWN_PRIORITY_META[selectedBreakdown.priority]
                        .labelKey
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          {selectedBreakdown && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              {loadingRecs ? (
                <div className="flex items-center justify-center py-8 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {dict.common.loading}
                </div>
              ) : recommendations.length === 0 ? (
                <EmptyState
                  icon={<AlertTriangle className="h-5 w-5" />}
                  title={dict.mechanics.emptyTitle}
                  description={dict.mechanics.emptyDesc}
                />
              ) : (
                <div className="space-y-3">
                  {recommendations.map((rec, index) => {
                    const isTop = index === 0 && rec.eligible;
                    return (
                      <div
                        key={rec.mechanic.id}
                        className={`rounded-xl border p-4 transition ${
                          isTop
                            ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20"
                            : rec.eligible
                              ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                              : "border-slate-200 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-950/40"
                        }`}
                      >
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {rec.mechanic.fullName} (
                                {rec.mechanic.mechanicCode})
                              </span>
                              {isTop && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                  <Award className="h-3 w-3" />
                                  {dict.assignments.recommendedBadge}
                                </span>
                              )}
                              {!rec.eligible ? (
                                <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                                  {rec.ineligibleReason ||
                                    dict.assignments.ineligibleBadge}
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  {dict.assignments.eligibleBadge}
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {rec.scoreBreakdown.proximityReason} &middot;{" "}
                              {rec.mechanic.currentWorkload}{" "}
                              {dict.mechanics.activeJobs}
                              {rec.scoreBreakdown.matchedSkills.length > 0 &&
                                ` · Matched: ${rec.scoreBreakdown.matchedSkills.join(", ")}`}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            <div className="grid grid-cols-4 gap-3 text-center text-[11px]">
                              <div>
                                <p className="text-slate-400">
                                  {dict.assignments.skillMatch}
                                </p>
                                <p className="font-bold text-slate-700 dark:text-slate-200">
                                  {rec.scoreBreakdown.skillScore}%
                                </p>
                              </div>
                              <div>
                                <p className="text-slate-400">
                                  {dict.assignments.availabilityScore}
                                </p>
                                <p className="font-bold text-slate-700 dark:text-slate-200">
                                  {rec.scoreBreakdown.availabilityScore}%
                                </p>
                              </div>
                              <div>
                                <p className="text-slate-400">
                                  {dict.assignments.proximityScore}
                                </p>
                                <p className="font-bold text-slate-700 dark:text-slate-200">
                                  {rec.scoreBreakdown.proximityScore}%
                                </p>
                              </div>
                              <div>
                                <p className="text-slate-400">
                                  {dict.assignments.workloadScore}
                                </p>
                                <p className="font-bold text-slate-700 dark:text-slate-200">
                                  {rec.scoreBreakdown.workloadScore}%
                                </p>
                              </div>
                            </div>

                            <div className="text-right">
                              <p className="text-[11px] text-slate-400">
                                {dict.assignments.suitabilityScore}
                              </p>
                              <p className="text-xl font-extrabold text-[#0F294A] dark:text-blue-400">
                                {rec.suitabilityScore}%
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={
                                !rec.eligible || busyId === rec.mechanic.id
                              }
                              onClick={() =>
                                handleAssignMechanic(rec.mechanic.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-600"
                            >
                              {busyId === rec.mechanic.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              {selectedBreakdown.activeAssignmentId
                                ? dict.assignments.reassign
                                : dict.assignments.assignSelected}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Assignment History Tab */}
      {activeTab === "history" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {historyAssignments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title={dict.assignments.emptyTitle}
                description={dict.assignments.emptyDesc}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">
                      {dict.breakdowns.referenceNumber}
                    </th>
                    <th className="px-4 py-3">{dict.breakdowns.machine}</th>
                    <th className="px-4 py-3">
                      {dict.breakdowns.assignedMechanic}
                    </th>
                    <th className="px-4 py-3">
                      {dict.assignments.suitabilityScore}
                    </th>
                    <th className="px-4 py-3">{dict.common.status}</th>
                    <th className="px-4 py-3">{dict.breakdowns.reportedAt}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historyAssignments.map((a) => {
                    const statusMeta = ASSIGNMENT_STATUS_META[a.status];
                    return (
                      <tr key={a.id}>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F294A] dark:text-blue-400">
                          {a.breakdownRef}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {a.machineNumber}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {a.moduleName}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                          <p>
                            {a.mechanicName} ({a.mechanicCode})
                          </p>
                          {a.rejectionReason && (
                            <p className="text-[11px] text-red-600 dark:text-red-400">
                              Reason: {a.rejectionReason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-800 dark:text-slate-100">
                          {a.suitabilityScore}%
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            {t(statusMeta.labelKey)}
                          </span>
                        </td>
                        <td
                          suppressHydrationWarning
                          className="px-4 py-3 text-xs text-slate-500"
                        >
                          {new Date(a.assignedAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Reject Assignment Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={
          rejectTarget
            ? `${dict.assignments.rejectJob}: ${rejectTarget.breakdownRef}`
            : ""
        }
      >
        <form onSubmit={handleSubmitReject} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder={dict.assignments.rejectionReasonPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={rejectSubmitting || !rejectReason.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
            >
              {rejectSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {dict.assignments.rejectJob}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
