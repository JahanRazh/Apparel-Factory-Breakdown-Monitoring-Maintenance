"use client";

import React, { useState } from "react";
import {
  BarChart3,
  Download,
  Filter,
  Loader2,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { downloadCsv } from "@/lib/reports/csv";
import type { FactoryAnalyticsData } from "@/lib/reports/analytics";
import { AnalyticsChartsGrid } from "@/components/analytics/AnalyticsChartsGrid";
import { PageHeader } from "@/components/ui/PageHeader";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { ProductionModuleDocument } from "@/types/firestore";

interface ReportsClientProps {
  initialAnalytics: FactoryAnalyticsData;
  modules: ProductionModuleDocument[];
}

export function ReportsClient({
  initialAnalytics,
  modules,
}: ReportsClientProps) {
  const { dict } = useLanguage();
  const [analytics, setAnalytics] =
    useState<FactoryAnalyticsData>(initialAnalytics);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [moduleId, setModuleId] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "daily" | "monthly" | "module" | "mechanic" | "spare_parts"
  >("daily");

  const applyFilters = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (moduleId !== "all") params.set("moduleId", moduleId);

      const res = await fetch(`/api/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        analytics?: FactoryAnalyticsData;
        error?: string;
      };
      if (!res.ok || !data.analytics) {
        setError(data.error || "Unable to load filtered report.");
        return;
      }
      setAnalytics(data.analytics);
    } catch {
      setError("Network error loading report.");
    } finally {
      setLoading(false);
    }
  };

  const handleExportCurrentTab = () => {
    const suffix = new Date().toISOString().slice(0, 10);
    if (activeTab === "daily") {
      downloadCsv(
        `af-bmms-daily-weekly-${suffix}.csv`,
        ["Period", "Breakdowns", "Resolved", "Downtime (min)"],
        [
          ...analytics.dailyTrends.map((d) => [
            d.date,
            d.breakdowns,
            d.resolved,
            d.downtimeMinutes,
          ]),
          ...analytics.weeklyTrends.map((w) => [
            w.week,
            w.breakdowns,
            w.resolved,
            w.downtimeMinutes,
          ]),
        ]
      );
    } else if (activeTab === "monthly") {
      downloadCsv(
        `af-bmms-monthly-${suffix}.csv`,
        ["Month", "Breakdowns", "Resolved", "Downtime (min)"],
        analytics.monthlyTrends.map((m) => [
          m.month,
          m.breakdowns,
          m.resolved,
          m.downtimeMinutes,
        ])
      );
    } else if (activeTab === "module") {
      downloadCsv(
        `af-bmms-module-machine-${suffix}.csv`,
        ["Type", "Name", "Incidents", "Total Downtime (min)"],
        [
          ...analytics.moduleDowntime.map((m) => [
            "Module",
            m.moduleName,
            m.breakdownCount,
            m.totalDowntimeMinutes,
          ]),
          ...analytics.machineFrequency.map((mc) => [
            "Machine",
            `${mc.machineNumber} (${mc.machineCode})`,
            mc.breakdownCount,
            mc.totalDowntimeMinutes,
          ]),
        ]
      );
    } else if (activeTab === "mechanic") {
      downloadCsv(
        `af-bmms-mechanic-performance-${suffix}.csv`,
        [
          "Mechanic ID",
          "Name",
          "Assigned Jobs",
          "Completed Repairs",
          "Avg Repair Time (min)",
          "Availability",
        ],
        analytics.mechanicPerformance.map((m) => [
          m.mechanicCode,
          m.mechanicName,
          m.assignedJobs,
          m.completedRepairs,
          m.avgRepairMinutes,
          m.availability,
        ])
      );
    } else {
      downloadCsv(
        `af-bmms-spare-parts-usage-${suffix}.csv`,
        ["Part Code", "Part Name", "Approved Qty", "Requests", "Current Stock"],
        analytics.sparePartsUsage.map((s) => [
          s.partCode,
          s.partName,
          s.approvedQty,
          s.requestCount,
          s.currentStock,
        ])
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.reports.title}
        subtitle={dict.reports.subtitle}
        actions={
          <button
            type="button"
            onClick={handleExportCurrentTab}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#173B69] dark:bg-blue-600"
          >
            <Download className="h-4 w-4" />
            {dict.reports.exportCsv}
          </button>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      {/* Date & Module Filter Form */}
      <form
        onSubmit={applyFilters}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase">
            {dict.reports.fromDate}
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase">
            {dict.reports.toDate}
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase">
            {dict.breakdowns.module}
          </label>
          <select
            value={moduleId}
            onChange={(e) => setModuleId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="all">{dict.actions.filterAll}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Filter className="h-4 w-4" />
            )}
            Apply Filters
          </button>
        </div>
      </form>

      {/* Recharts Visualizations */}
      <AnalyticsChartsGrid
        analytics={analytics}
        emptyNotice={dict.reports.noDataNotice}
      />

      {/* Detailed Report Tables */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {(
            [
              ["daily", dict.reports.dailyTab],
              ["monthly", dict.reports.monthlyTab],
              ["module", dict.reports.moduleTab],
              ["mechanic", dict.reports.mechanicTab],
              ["spare_parts", dict.reports.sparePartsTab],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === tabKey
                  ? "bg-[#0F294A] text-white dark:bg-blue-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === "daily" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                Daily Breakdown Report
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Date</th>
                    <th className="py-2">Breakdowns</th>
                    <th className="py-2">Resolved</th>
                    <th className="py-2">Downtime (min)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.dailyTrends.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2 font-mono">{d.date}</td>
                      <td className="py-2 font-semibold">{d.breakdowns}</td>
                      <td className="py-2">{d.resolved}</td>
                      <td className="py-2">{d.downtimeMinutes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                Weekly Breakdown Report
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Week</th>
                    <th className="py-2">Breakdowns</th>
                    <th className="py-2">Resolved</th>
                    <th className="py-2">Downtime (min)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.weeklyTrends.map((w) => (
                    <tr key={w.week}>
                      <td className="py-2 font-mono">{w.week}</td>
                      <td className="py-2 font-semibold">{w.breakdowns}</td>
                      <td className="py-2">{w.resolved}</td>
                      <td className="py-2">{w.downtimeMinutes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "monthly" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Month</th>
                <th className="py-2">Breakdowns</th>
                <th className="py-2">Resolved</th>
                <th className="py-2">Total Downtime (min)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.monthlyTrends.map((m) => (
                <tr key={m.month}>
                  <td className="py-2 font-mono">{m.month}</td>
                  <td className="py-2 font-semibold">{m.breakdowns}</td>
                  <td className="py-2">{m.resolved}</td>
                  <td className="py-2">{m.downtimeMinutes}</td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}

        {activeTab === "module" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                Module-Wise Breakdown & Downtime
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Module</th>
                    <th className="py-2">Incidents</th>
                    <th className="py-2">Total Downtime</th>
                    <th className="py-2">Avg Downtime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.moduleDowntime.map((m) => (
                    <tr key={m.moduleId}>
                      <td className="py-2 font-semibold">{m.moduleName}</td>
                      <td className="py-2">{m.breakdownCount}</td>
                      <td className="py-2">{m.totalDowntimeMinutes} min</td>
                      <td className="py-2">{m.avgDowntimeMinutes} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
                Machine-Wise Breakdown Report
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Machine</th>
                    <th className="py-2">Type</th>
                    <th className="py-2">Incidents</th>
                    <th className="py-2">Downtime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.machineFrequency.map((mc) => (
                    <tr key={mc.machineId}>
                      <td className="py-2 font-semibold">
                        {mc.machineNumber} ({mc.machineCode})
                      </td>
                      <td className="py-2">{mc.machineType}</td>
                      <td className="py-2">{mc.breakdownCount}</td>
                      <td className="py-2">{mc.totalDowntimeMinutes} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "mechanic" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Mechanic ID</th>
                <th className="py-2">Name</th>
                <th className="py-2">Assigned Jobs</th>
                <th className="py-2">Completed Repairs</th>
                <th className="py-2">Avg Repair Time</th>
                <th className="py-2">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.mechanicPerformance.map((mp) => (
                <tr key={mp.mechanicId}>
                  <td className="py-2 font-mono">{mp.mechanicCode}</td>
                  <td className="py-2 font-semibold">{mp.mechanicName}</td>
                  <td className="py-2">{mp.assignedJobs}</td>
                  <td className="py-2">{mp.completedRepairs}</td>
                  <td className="py-2">{mp.avgRepairMinutes} min</td>
                  <td className="py-2 capitalize">{mp.availability}</td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}

        {activeTab === "spare_parts" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Part Code</th>
                <th className="py-2">Part Name</th>
                <th className="py-2">Approved Issued Qty</th>
                <th className="py-2">Total Requests</th>
                <th className="py-2">Current Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.sparePartsUsage.map((sp) => (
                <tr key={sp.partCode}>
                  <td className="py-2 font-mono">{sp.partCode}</td>
                  <td className="py-2 font-semibold">{sp.partName}</td>
                  <td className="py-2">
                    {sp.approvedQty} {sp.unit}
                  </td>
                  <td className="py-2">{sp.requestCount}</td>
                  <td className="py-2">
                    {sp.currentStock} {sp.unit}
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
