"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  ClipboardCheck,
  Cog,
  Factory,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { SIDEBAR_NAV_ITEMS, type NavItemConfig } from "@/lib/constants/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserRole } from "@/types/auth";

const ICON_MAP: Record<
  NavItemConfig["iconName"],
  React.ComponentType<{ className?: string }>
> = {
  LayoutDashboard,
  AlertTriangle,
  Cog,
  Factory,
  Wrench,
  Sparkles,
  ClipboardCheck,
  Package,
  Bell,
  BarChart3,
  Users,
  Settings,
  ShieldCheck,
};

interface SidebarProps {
  role: UserRole;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ role, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { dict, t } = useLanguage();

  const visibleItems = SIDEBAR_NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(role)
  );

  const navContent = (
    <div className="flex h-full flex-col bg-[#0F294A] text-slate-100">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/dashboard"
          onClick={onCloseMobile}
          className="flex items-center gap-3"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20">
            <Factory className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-wider text-white">
              {dict.brand.company}
            </p>
            <p className="text-[11px] font-medium text-blue-200">
              {dict.brand.systemAbbr}
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-blue-200 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation list */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleItems.map((item) => {
          const Icon = ICON_MAP[item.iconName];
          const isImplemented = item.phase === 1;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          if (isImplemented) {
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onCloseMobile}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white text-[#0F294A] shadow-xs"
                    : "text-blue-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isActive
                      ? "bg-[#0F294A]/10 text-[#0F294A]"
                      : "bg-emerald-400/20 text-emerald-200"
                  }`}
                >
                  {dict.common.active}
                </span>
              </Link>
            );
          }

          return (
            <div
              key={item.id}
              aria-disabled="true"
              title={`${t(item.labelKey)} — ${dict.common.phaseLabel} ${item.phase}`}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-blue-200/60 select-none"
            >
              <span className="flex items-center gap-3 truncate">
                <Icon className="h-4 w-4 shrink-0 opacity-70" />
                <span className="truncate">{t(item.labelKey)}</span>
              </span>
              <span className="shrink-0 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-blue-200/80">
                P{item.phase}
              </span>
            </div>
          );
        })}
      </nav>

      {/* Footer metadata */}
      <div className="shrink-0 border-t border-white/10 px-4 py-3 text-[11px] text-blue-200/75">
        <p className="font-semibold text-blue-100">{dict.common.serverVerified}</p>
        <p className="mt-0.5 truncate">{dict.brand.shortTagline}</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-68 shrink-0 border-r border-slate-200 lg:block dark:border-slate-800">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
