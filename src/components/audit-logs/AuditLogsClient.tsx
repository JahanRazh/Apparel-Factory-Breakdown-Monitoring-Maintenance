"use client";

import React, { useMemo, useState } from "react";
import { Download, Search, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { downloadCsv } from "@/lib/reports/csv";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { AuditLogDocument } from "@/types/firestore";

interface AuditLogsClientProps {
  initialLogs: AuditLogDocument[];
}

export function AuditLogsClient({ initialLogs }: AuditLogsClientProps) {
  const { dict } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");
  const [resourceFilter, setResourceFilter] = useState("all");

  const resourceTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of initialLogs) {
      if (l.resourceType) set.add(l.resourceType);
    }
    return Array.from(set).sort();
  }, [initialLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialLogs.filter((l) => {
      if (resourceFilter !== "all" && l.resourceType !== resourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.resourceType.toLowerCase().includes(q) ||
        l.resourceId.toLowerCase().includes(q)
      );
    });
  }, [initialLogs, searchQuery, resourceFilter]);

  const handleExport = () => {
    downloadCsv(
      `af-bmms-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Timestamp", "Actor Email", "Role", "Action", "Resource Type", "Resource ID", "IP", "Details"],
      filteredLogs.map((l) => [
        l.createdAt,
        l.actorEmail,
        l.actorRole,
        l.action,
        l.resourceType,
        l.resourceId,
        l.ipAddress || "",
        l.details ? JSON.stringify(l.details) : "",
      ])
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.auditLogs.title}
        subtitle={dict.auditLogs.subtitle}
        actions={
          <button
            type="button"
            disabled={filteredLogs.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#173B69] disabled:opacity-50 dark:bg-blue-600"
          >
            <Download className="h-4 w-4" />
            {dict.auditLogs.exportCsv}
          </button>
        }
      />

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
          value={resourceFilter}
          onChange={(e) => setResourceFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">
            {dict.actions.filterAll} ({dict.auditLogs.resource})
          </option>
          {resourceTypes.map((rt) => (
            <option key={rt} value={rt}>
              {rt}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {filteredLogs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ShieldCheck className="h-5 w-5" />}
              title={dict.auditLogs.emptyTitle}
              description={dict.auditLogs.emptyDesc}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{dict.auditLogs.timestamp}</th>
                  <th className="px-4 py-3">{dict.auditLogs.actor}</th>
                  <th className="px-4 py-3">{dict.auditLogs.action}</th>
                  <th className="px-4 py-3">{dict.auditLogs.resource}</th>
                  <th className="px-4 py-3">{dict.auditLogs.details}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td suppressHydrationWarning className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {log.actorEmail}
                      </p>
                      <p className="text-[11px] text-slate-400">{log.actorRole}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F294A] dark:bg-slate-800 dark:text-blue-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <p className="font-medium">{log.resourceType}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {log.resourceId}
                      </p>
                    </td>
                    <td className="max-w-sm px-4 py-3 font-mono text-[11px] text-slate-500">
                      {log.details ? JSON.stringify(log.details) : "—"}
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
