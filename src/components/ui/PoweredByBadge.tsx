"use client";

import React from "react";
import Image from "next/image";
import { useLanguage } from "@/contexts/LanguageContext";

interface PoweredByBadgeProps {
  variant?: "light" | "sidebar";
}

export function PoweredByBadge({ variant = "light" }: PoweredByBadgeProps) {
  const { dict } = useLanguage();

  if (variant === "sidebar") {
    return (
      <div className="mt-2.5 border-t border-white/10 pt-2.5">
        <p className="text-[10px] font-semibold tracking-wide text-blue-200/80 uppercase">
          {dict.brand.poweredBy}
        </p>
        <div className="mt-1.5 flex items-center">
          <Image
            src="/images/cordexgen-logo.png"
            alt={dict.brand.developerCompany}
            width={150}
            height={52}
            className="h-8 w-auto object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.55)]"
          />
        </div>
        <p className="mt-1 truncate text-[10px] font-semibold text-blue-100">
          {dict.brand.developerCompany}
        </p>
      </div>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
      <span>{dict.brand.poweredBy}</span>
      <span className="inline-flex items-center gap-2">
        <Image
          src="/images/cordexgen-logo.png"
          alt={dict.brand.developerCompany}
          width={120}
          height={42}
          className="h-7 w-auto object-contain dark:drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]"
        />
        <span className="font-semibold text-[#0F294A] dark:text-slate-100">
          {dict.brand.developerCompany}
        </span>
      </span>
    </div>
  );
}
