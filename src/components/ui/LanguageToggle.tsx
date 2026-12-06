"use client";

import React from "react";
import { Languages } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, dict } = useLanguage();

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs dark:border-slate-700 dark:bg-slate-800"
      role="group"
      aria-label={dict.common.language}
    >
      {!compact && (
        <span className="hidden items-center px-2 text-slate-400 sm:inline-flex dark:text-slate-500">
          <Languages className="h-3.5 w-3.5" />
        </span>
      )}
      <button
        type="button"
        onClick={() => setLanguage("en")}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
          language === "en"
            ? "bg-[#0F294A] text-white dark:bg-blue-600"
            : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage("si")}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
          language === "si"
            ? "bg-[#0F294A] text-white dark:bg-blue-600"
            : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        }`}
      >
        සිංහල
      </button>
    </div>
  );
}
