"use client";

import React, { useState } from "react";
import { Loader2, LogOut, Menu, Shield } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { USER_ROLES } from "@/lib/constants/roles";
import type { AuthenticatedSession } from "@/types/auth";

interface HeaderProps {
  session: AuthenticatedSession;
  onOpenMobileMenu: () => void;
}

export function Header({ session, onOpenMobileMenu }: HeaderProps) {
  const { dict, t } = useLanguage();
  const { logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const roleMeta = USER_ROLES[session.role];

  const handleLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-2xs sm:px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden sm:block">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {dict.dashboard.welcomePrefix}{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {session.fullName}
            </span>
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            {session.email} &middot; ID: {session.employeeNumber}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <span
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold md:inline-flex ${roleMeta.badgeClass}`}
        >
          <Shield className="h-3.5 w-3.5" />
          {t(roleMeta.labelKey)}
        </span>

        <LanguageToggle compact />
        <ThemeToggle />

        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-300"
        >
          {signingOut ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LogOut className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {signingOut ? dict.common.signingOut : dict.common.signOut}
          </span>
        </button>
      </div>
    </header>
  );
}
