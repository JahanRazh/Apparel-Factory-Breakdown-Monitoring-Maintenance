import React from "react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ReactNode;
  accentClass?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accentClass = "bg-[#0F294A]/10 text-[#0F294A] dark:bg-blue-500/15 dark:text-blue-300",
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${accentClass}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
