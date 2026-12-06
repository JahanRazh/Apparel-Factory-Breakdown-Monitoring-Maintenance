"use client";

import React, { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useAuth } from "@/contexts/AuthContext";
import type { AuthenticatedSession } from "@/types/auth";

interface AppShellProps {
  session: AuthenticatedSession;
  children: React.ReactNode;
}

export function AppShell({ session, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { setSession } = useAuth();

  useEffect(() => {
    setSession(session);
  }, [session, setSession]);

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] dark:bg-slate-950">
      <Sidebar
        role={session.role}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          session={session}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
