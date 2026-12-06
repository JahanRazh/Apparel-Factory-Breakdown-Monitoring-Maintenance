"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Check,
  Loader2,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import { PageHeader } from "@/components/ui/PageHeader";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import {
  FIRESTORE_COLLECTIONS,
  type NotificationDocument,
} from "@/types/firestore";

interface NotificationsClientProps {
  initialNotifications: NotificationDocument[];
}

export function NotificationsClient({
  initialNotifications,
}: NotificationsClientProps) {
  const { dict } = useLanguage();
  const { session, firebaseUser } = useAuth();
  const canCheckOverdue =
    session?.role === "super_admin" ||
    session?.role === "maintenance_manager" ||
    session?.role === "supervisor";

  const [notifications, setNotifications] =
    useState<NotificationDocument[]>(initialNotifications);
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState(false);
  const [checkingOverdue, setCheckingOverdue] = useState(false);
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!firebaseUser || !session) return;
    const db = getFirebaseClientDb();
    if (!db) return;

    let initial = true;
    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.NOTIFICATIONS),
      where("recipientId", "==", session.uid)
    );

    const unsub = onSnapshot(
      q,
      async () => {
        if (initial) {
          initial = false;
          return;
        }
        try {
          const res = await fetch("/api/notifications", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as {
              notifications?: NotificationDocument[];
            };
            if (data.notifications) setNotifications(data.notifications);
          }
        } catch {
          // Ignore silent refresh errors
        }
      },
      () => {
        // Ignore listener error
      }
    );

    return () => unsub();
  }, [firebaseUser, session]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filterMode === "unread") {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filterMode]);

  const handleMarkRead = async (id: string) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === id
              ? { ...n, isRead: true, readAt: new Date().toISOString() }
              : n
          )
        );
      }
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (res.ok) {
        const now = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, isRead: true, readAt: now }))
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOverdue = async () => {
    setBanner(null);
    setCheckingOverdue(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thresholdMinutes: 60 }),
      });
      const data = (await res.json()) as {
        overdueCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setBanner({
          variant: "error",
          message: data.error || "Failed to scan overdue breakdowns.",
        });
        return;
      }
      setBanner({
        variant: "success",
        message: `Scanned open breakdowns: ${data.overdueCount || 0} overdue alert(s) dispatched.`,
      });
      const listRes = await fetch("/api/notifications", { cache: "no-store" });
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          notifications?: NotificationDocument[];
        };
        if (listData.notifications) setNotifications(listData.notifications);
      }
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setCheckingOverdue(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={dict.notifications.title}
        subtitle={dict.notifications.subtitle}
        actions={
          <>
            {canCheckOverdue && (
              <button
                type="button"
                disabled={checkingOverdue}
                onClick={handleCheckOverdue}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {checkingOverdue ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                )}
                {dict.notifications.checkOverdue}
              </button>
            )}

            <button
              type="button"
              disabled={busy || unreadCount === 0}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-50 dark:bg-blue-600"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCheck className="h-4 w-4" />
              )}
              {dict.notifications.markAllRead} ({unreadCount})
            </button>
          </>
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {/* Filter pills */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            filterMode === "all"
              ? "bg-[#0F294A] text-white dark:bg-blue-600"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          {dict.notifications.allNotifications} ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("unread")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            filterMode === "unread"
              ? "bg-[#0F294A] text-white dark:bg-blue-600"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          {dict.notifications.unreadOnly} ({unreadCount})
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {visibleNotifications.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Bell className="h-5 w-5" />}
              title={dict.notifications.emptyTitle}
              description={dict.notifications.emptyDesc}
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleNotifications.map((n) => (
              <li
                key={n.id}
                className={`flex flex-col justify-between gap-3 p-4 transition sm:flex-row sm:items-center ${
                  !n.isRead ? "bg-blue-50/50 dark:bg-blue-950/20" : ""
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-blue-600" />
                    )}
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {n.title}
                    </p>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {n.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                  <p
                    suppressHydrationWarning
                    className="text-[11px] text-slate-400"
                  >
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>

                {!n.isRead && n.id && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id!)}
                    className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-center dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {dict.notifications.markRead}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
