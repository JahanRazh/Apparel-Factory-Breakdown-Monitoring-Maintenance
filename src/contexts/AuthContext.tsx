"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from "firebase/auth";
import { useRouter } from "next/navigation";
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import type { AuthenticatedSession } from "@/types/auth";

interface AuthContextValue {
  firebaseUser: User | null;
  session: AuthenticatedSession | null;
  loading: boolean;
  firebaseReady: boolean;
  setSession: (session: AuthenticatedSession | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({
  children,
  initialSession = null,
}: {
  children: React.ReactNode;
  initialSession?: AuthenticatedSession | null;
}) {
  const router = useRouter();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<AuthenticatedSession | null>(
    initialSession
  );
  const [loading, setLoading] = useState<boolean>(!initialSession);
  const firebaseReady = isFirebaseClientConfigured();

  useEffect(() => {
    const auth = getFirebaseClientAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // Proceed with client sign-out even if network fails
    }

    const auth = getFirebaseClientAuth();
    if (auth) {
      try {
        await firebaseSignOut(auth);
      } catch {
        // Ignore client signOut errors
      }
    }

    setSession(null);
    setFirebaseUser(null);
    router.replace("/login");
    router.refresh();
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      session,
      loading,
      firebaseReady,
      setSession,
      logout,
    }),
    [firebaseUser, session, loading, firebaseReady, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
