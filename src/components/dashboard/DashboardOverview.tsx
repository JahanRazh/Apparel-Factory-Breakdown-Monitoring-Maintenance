"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cog,
  Database,
  Factory,
  Gauge,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";
import type { DashboardSummaryResponse, RecentActivityItem } from "@/types/dashboard";
import { StatCard } from "./StatCard";
import { EmptyState } from "./EmptyState";
import { AnalyticsChartsGrid } from "@/components/analytics/AnalyticsChartsGrid";

interface DashboardOverviewProps {
  initialSummary: DashboardSummaryResponse;
}

function formatDuration(minutes: number | null, minUnit: string, hrUnit: string): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} ${minUnit}`;
  const hrs = (minutes / 60).toFixed(1);
  return `${hrs} ${hrUnit}`;
}

export function DashboardOverview({ initialSummary }: DashboardOverviewProps) {
  const { dict } = useLanguage();
  const { firebaseUser, session } = useAuth();
  const [summary, setSummary] = useState<DashboardSummaryResponse>(initialSummary);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const refreshSummary = useCallback(async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch("/api/dashboard/summary", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Unable to refresh dashboard summary.");
      }
      const nextSummary = (await response.json()) as DashboardSummaryResponse;
      setSummary(nextSummary);
    } catch {
      setRefreshError("Unable to sync live metrics right now.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Real-time Firestore listeners (bounded to 1 latest doc per collection + debounced for Spark Plan efficiency)
  useEffect(() => {
    if (!firebaseUser) return;
    const db = getFirebaseClientDb();
    if (!db) return;

    const watchedCollections = [
      FIRESTORE_COLLECTIONS.MACHINES,
      FIRESTORE_COLLECTIONS.BREAKDOWNS,
      FIRESTORE_COLLECTIONS.MECHANICS,
      FIRESTORE_COLLECTIONS.MODULES,
      FIRESTORE_COLLECTIONS.ASSIGNMENTS,
      FIRESTORE_COLLECTIONS.SPARE_PARTS_REQUESTS,
    ];

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void refreshSummary();
      }, 900);
    };

    const unsubscribers = watchedCollections.map((collectionName) => {
      let isInitialSnapshot = true;
      const q = query(
        collection(db, collectionName),
        orderBy("updatedAt", "desc"),
        limit(1)
      );
      return onSnapshot(
        q,
        () => {
          if (isInitialSnapshot) {
            isInitialSnapshot = false;
            return;
          }
          scheduleRefresh();
        },
        () => {
          // Silently rely on manual/server polling if client listener is restricted
        }
      );
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [firebaseUser, refreshSummary]);

  const { stats } = summary;

  const kpiCards = [
    {
      key: "totalMachines",
      title: dict.dashboard.kpis.totalMachines,
      value: stats.totalMachines,
      subtitle: dict.dashboard.kpiDescriptions.totalMachines,
      icon: <Cog className="h-5 w-5" />,
      accentClass:
        "bg-[#0F294A]/10 text-[#0F294A] dark:bg-blue-500/15 dark:text-blue-300",
    },
    {
      key: "workingMachines",
      title: dict.dashboard.kpis.workingMachines,
      value: stats.workingMachines,
      subtitle: dict.dashboard.kpiDescriptions.workingMachines,
      icon: <CheckCircle2 className="h-5 w-5" />,
      accentClass:
        "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      key: "machinesUnderBreakdown",
      title: dict.dashboard.kpis.machinesUnderBreakdown,
      value: stats.machinesUnderBreakdown,
      subtitle: dict.dashboard.kpiDescriptions.machinesUnderBreakdown,
      icon: <AlertTriangle className="h-5 w-5" />,
      accentClass:
        "bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    },
    {
      key: "totalProductionModules",
      title: dict.dashboard.kpis.totalProductionModules,
      value: stats.totalProductionModules,
      subtitle: dict.dashboard.kpiDescriptions.totalProductionModules,
      icon: <Factory className="h-5 w-5" />,
      accentClass:
        "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
    },
    {
      key: "totalMechanics",
      title: dict.dashboard.kpis.totalMechanics,
      value: stats.totalMechanics,
      subtitle: dict.dashboard.kpiDescriptions.totalMechanics,
      icon: <Wrench className="h-5 w-5" />,
      accentClass:
        "bg-slate-500/10 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
    },
    {
      key: "availableMechanics",
      title: dict.dashboard.kpis.availableMechanics,
      value: stats.availableMechanics,
      subtitle: dict.dashboard.kpiDescriptions.availableMechanics,
      icon: <UserCheck className="h-5 w-5" />,
      accentClass:
        "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      key: "busyMechanics",
      title: dict.dashboard.kpis.busyMechanics,
      value: stats.busyMechanics,
      subtitle: dict.dashboard.kpiDescriptions.busyMechanics,
      icon: <Activity className="h-5 w-5" />,
      accentClass:
        "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    },
    {
      key: "pendingBreakdowns",
      title: dict.dashboard.kpis.pendingBreakdowns,
      value: stats.pendingBreakdowns,
      subtitle: dict.dashboard.kpiDescriptions.pendingBreakdowns,
      icon: <AlertTriangle className="h-5 w-5" />,
      accentClass:
        "bg-orange-500/10 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
    },
    {
      key: "activeAssignments",
      title: dict.dashboard.kpis.activeAssignments,
      value: stats.activeAssignments,
      subtitle: dict.dashboard.kpiDescriptions.activeAssignments,
      icon: <Sparkles className="h-5 w-5" />,
      accentClass:
        "bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    },
    {
      key: "completedRepairs",
      title: dict.dashboard.kpis.completedRepairs,
      value: stats.completedRepairs,
      subtitle: dict.dashboard.kpiDescriptions.completedRepairs,
      icon: <ClipboardCheck className="h-5 w-5" />,
      accentClass:
        "bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    },
    {
      key: "totalDowntime",
      title: dict.dashboard.kpis.totalDowntime,
      value: formatDuration(
        stats.totalDowntimeMinutes,
        dict.common.minutes,
        dict.common.hours
      ),
      subtitle:
        stats.totalDowntimeMinutes === null
          ? dict.common.noDataRecorded
          : dict.dashboard.kpiDescriptions.totalDowntime,
      icon: <Clock className="h-5 w-5" />,
      accentClass:
        "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    },
    {
      key: "averageRepairTime",
      title: dict.dashboard.kpis.averageRepairTime,
      value: formatDuration(
        stats.averageRepairTimeMinutes,
        dict.common.minutes,
        dict.common.hours
      ),
      subtitle:
        stats.averageRepairTimeMinutes === null
          ? dict.common.noDataRecorded
          : dict.dashboard.kpiDescriptions.averageRepairTime,
      icon: <Gauge className="h-5 w-5" />,
      accentClass:
        "bg-violet-500/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    },
  ];

  const activityPanels: Array<{
    key: string;
    title: string;
    items: RecentActivityItem[];
    emptyTitle: string;
    emptyDesc: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "breakdowns",
      title: dict.dashboard.recentSections.latestBreakdowns,
      items: summary.recentBreakdowns,
      emptyTitle: dict.dashboard.recentSections.emptyBreakdownsTitle,
      emptyDesc: dict.dashboard.recentSections.emptyBreakdownsDesc,
      icon: <AlertTriangle className="h-5 w-5" />,
    },
    {
      key: "assignments",
      title: dict.dashboard.recentSections.latestAssignments,
      items: summary.recentAssignments,
      emptyTitle: dict.dashboard.recentSections.emptyAssignmentsTitle,
      emptyDesc: dict.dashboard.recentSections.emptyAssignmentsDesc,
      icon: <Sparkles className="h-5 w-5" />,
    },
    {
      key: "repairs",
      title: dict.dashboard.recentSections.repairUpdates,
      items: summary.recentRepairs,
      emptyTitle: dict.dashboard.recentSections.emptyRepairsTitle,
      emptyDesc: dict.dashboard.recentSections.emptyRepairsDesc,
      icon: <ClipboardCheck className="h-5 w-5" />,
    },
    {
      key: "approvals",
      title: dict.dashboard.recentSections.pendingApprovals,
      items: summary.pendingApprovals,
      emptyTitle: dict.dashboard.recentSections.emptyApprovalsTitle,
      emptyDesc: dict.dashboard.recentSections.emptyApprovalsDesc,
      icon: <ShieldCheck className="h-5 w-5" />,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Title & Live Sync Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
              {dict.dashboard.headerTitle}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                summary.firebaseConnected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  summary.firebaseConnected ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {summary.firebaseConnected
                ? dict.common.firebaseLive
                : dict.common.notConfigured}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {dict.dashboard.headerSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <div className="text-right text-xs text-slate-500 dark:text-slate-400">
            <p>{dict.dashboard.lastSynced}</p>
            <p
              suppressHydrationWarning
              className="font-mono font-medium text-slate-700 dark:text-slate-200"
            >
              {new Date(summary.lastSyncedAt).toLocaleTimeString()}
            </p>
          </div>
          <button
            type="button"
            onClick={refreshSummary}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173B69] disabled:cursor-not-allowed disabled:opacity-70 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            {dict.common.refresh}
          </button>
        </div>
      </div>

      {refreshError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {refreshError}
        </div>
      )}

      {session?.role === "mechanic" && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-blue-200 bg-gradient-to-r from-[#0F294A] to-[#173B69] p-5 text-white shadow-sm sm:flex-row sm:items-center dark:border-blue-900">
          <div>
            <p className="text-xs font-semibold tracking-wider text-blue-200 uppercase">
              {dict.roles.mechanic} Workbench
            </p>
            <h2 className="mt-1 text-lg font-bold">
              {dict.repairs.myJobsTitle}
            </h2>
            <p className="mt-0.5 text-xs text-blue-100/90">
              {dict.repairs.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/assignments"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <Sparkles className="h-4 w-4" />
              {dict.nav.assignments}
            </Link>
            <Link
              href="/repairs"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#0F294A] transition hover:bg-blue-50"
            >
              <ClipboardCheck className="h-4 w-4" />
              {dict.nav.repairs}
            </Link>
          </div>
        </div>
      )}

      {/* 12 Live KPI Cards */}
      <section aria-label={dict.dashboard.kpiSectionTitle}>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
          {dict.dashboard.kpiSectionTitle}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {kpiCards.map((card) => (
            <StatCard
              key={card.key}
              title={card.title}
              value={card.value}
              subtitle={card.subtitle}
              icon={card.icon}
              accentClass={card.accentClass}
            />
          ))}
        </div>
      </section>

      {/* Recent Activities (4 panels) */}
      <section aria-label={dict.dashboard.recentSections.title}>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
          {dict.dashboard.recentSections.title}
        </h2>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {activityPanels.map((panel) => (
            <div
              key={panel.key}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {panel.title}
                </h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {panel.items.length}
                </span>
              </div>

              {panel.items.length === 0 ? (
                <EmptyState
                  icon={panel.icon}
                  title={panel.emptyTitle}
                  description={panel.emptyDesc}
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {panel.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {item.status && (
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {item.status}
                          </span>
                        )}
                        <p
                          suppressHydrationWarning
                          className="mt-1 text-[11px] text-slate-400"
                        >
                          {new Date(item.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Analytics Foundation & System Status */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A]/10 text-[#0F294A] dark:bg-blue-500/15 dark:text-blue-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {dict.dashboard.analyticsFoundation.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dict.dashboard.analyticsFoundation.subtitle}
              </p>
            </div>
          </div>

          <div className="mt-4">
            {summary.analytics ? (
              <AnalyticsChartsGrid
                analytics={summary.analytics}
                emptyNotice={dict.dashboard.analyticsFoundation.emptyChartNotice}
              />
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {dict.dashboard.analyticsFoundation.emptyChartNotice}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {dict.dashboard.systemStatus.title}
            </h3>
          </div>

          <dl className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <dt className="font-medium text-slate-600 dark:text-slate-300">
                {dict.dashboard.systemStatus.authStatus}
              </dt>
              <dd className="font-semibold text-emerald-700 dark:text-emerald-300">
                {dict.common.active}
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <dt className="font-medium text-slate-600 dark:text-slate-300">
                {dict.dashboard.systemStatus.firestoreStatus}
              </dt>
              <dd
                className={`font-semibold ${
                  summary.firebaseConnected
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {summary.firebaseConnected
                  ? dict.common.connected
                  : dict.common.notConfigured}
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <dt className="font-medium text-slate-600 dark:text-slate-300">
                {dict.dashboard.systemStatus.rbacStatus}
              </dt>
              <dd className="font-semibold text-emerald-700 dark:text-emerald-300">
                {dict.common.active}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {dict.dashboard.systemStatus.setupGuideDesc}
          </p>
        </div>
      </div>
    </div>
  );
}
