"use client";

import React from "react";
import { Factory } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { PoweredByBadge } from "@/components/ui/PoweredByBadge";

interface AuthShellProps {
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function AuthShell({
  maxWidthClass = "max-w-5xl",
  children,
}: AuthShellProps) {
  const { dict } = useLanguage();

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F4F6F9] dark:bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-sm sm:px-8 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A] text-white shadow-xs dark:bg-blue-600">
            <Factory className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-[#0F294A] dark:text-white">
              {dict.brand.company}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {dict.brand.systemAbbr}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>

      <main
        className={`mx-auto flex w-full flex-1 items-center justify-center px-4 py-8 sm:px-6 ${maxWidthClass}`}
      >
        {children}
      </main>

      <footer className="flex flex-col items-center gap-2 px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <p>
          &copy; {new Date().getFullYear()} {dict.brand.copyright} &middot;{" "}
          {dict.brand.systemAbbr}
        </p>
        <PoweredByBadge />
      </footer>
    </div>
  );
}
