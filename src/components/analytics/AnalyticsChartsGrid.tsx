"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FactoryAnalyticsData } from "@/lib/reports/analytics";

interface AnalyticsChartsGridProps {
  analytics: FactoryAnalyticsData;
  emptyNotice: string;
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactElement;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h4 className="mb-3 text-xs font-bold tracking-wide text-slate-600 uppercase dark:text-slate-300">
        {title}
      </h4>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function AnalyticsChartsGrid({
  analytics,
  emptyNotice,
}: AnalyticsChartsGridProps) {
  const hasAnyBreakdowns =
    analytics.dailyTrends.length > 0 ||
    analytics.monthlyTrends.length > 0 ||
    analytics.moduleDowntime.length > 0 ||
    analytics.machineFrequency.length > 0;

  if (!hasAnyBreakdowns) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-950/40">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {emptyNotice}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <ChartCard title="Daily Breakdown Trends">
        <AreaChart data={analytics.dailyTrends}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Area
            type="monotone"
            dataKey="breakdowns"
            name="Reported"
            stroke="#0F294A"
            fill="#0F294A"
            fillOpacity={0.18}
          />
          <Area
            type="monotone"
            dataKey="resolved"
            name="Resolved"
            stroke="#10b981"
            fill="#10b981"
            fillOpacity={0.18}
          />
        </AreaChart>
      </ChartCard>

      <ChartCard title="Monthly Breakdown Trends">
        <BarChart data={analytics.monthlyTrends}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar
            dataKey="breakdowns"
            name="Breakdowns"
            fill="#0F294A"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="resolved"
            name="Resolved"
            fill="#10b981"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartCard>

      <ChartCard title="Module-Wise Downtime (Minutes)">
        <BarChart data={analytics.moduleDowntime}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="moduleName" tick={{ fontSize: 10 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar
            dataKey="totalDowntimeMinutes"
            name="Downtime (min)"
            fill="#ef4444"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartCard>

      <ChartCard title="Machine Breakdown Frequency">
        <BarChart data={analytics.machineFrequency}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="machineNumber" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar
            dataKey="breakdownCount"
            name="Incidents"
            fill="#f59e0b"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartCard>

      <ChartCard title="Mechanic Performance (Completed Repairs)">
        <BarChart data={analytics.mechanicPerformance}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="mechanicName" tick={{ fontSize: 10 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar
            dataKey="completedRepairs"
            name="Completed"
            fill="#10b981"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="assignedJobs"
            name="Assigned"
            fill="#6366f1"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartCard>

      <ChartCard title="Repair Duration Distribution">
        <BarChart data={analytics.repairDurationBuckets}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="range" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar
            dataKey="count"
            name="Repairs"
            fill="#8b5cf6"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartCard>
    </div>
  );
}
