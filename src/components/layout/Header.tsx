"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { collection, query, where } from "firebase/firestore";
import { subscribeSafely } from "@/lib/firebase/realtime";
import { Bell, Loader2, LogOut, Menu, Shield } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import { FIRESTORE_COLLECTIONS } from "@/types/firestore";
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
  const { logout, firebaseUser } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadUnread = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as { unreadCount?: number };
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // Ignore network errors
      }
    };
    void loadUnread();

    if (!firebaseUser) return () => { active = false; };
    const db = getFirebaseClientDb();
    if (!db) return () => { active = false; };

    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.NOTIFICATIONS),
      where("recipientId", "==", session.uid),
      where("isRead", "==", false)
    );
    const unsub = subscribeSafely(
      q,
      (snap) => {
        if (active) setUnreadCount(snap.size);
      },
      { skipInitial: false, delayMs: 120 }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [firebaseUser, session.uid]);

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

        <div className="min-w-0 sm:hidden">
          <p className="truncate text-xs font-bold text-[#0F294A] dark:text-white">
            {dict.brand.systemAbbr}
          </p>
          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
            {session.fullName}
          </p>
        </div>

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

        <Link
          href="/notifications"
          aria-label={dict.nav.notifications}
          title={dict.nav.notifications}
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 hover:text-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>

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
