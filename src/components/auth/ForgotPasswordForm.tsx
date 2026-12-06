"use client";

import React, { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Factory,
  Loader2,
  Mail,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { mapFirebaseAuthError } from "@/lib/firebase/errors";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function ForgotPasswordForm() {
  const { dict, t } = useLanguage();
  const { firebaseReady } = useAuth();

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldError(dict.auth.validation.emailRequired);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError(dict.auth.validation.emailInvalid);
      return;
    }

    const auth = getFirebaseClientAuth();
    if (!auth) {
      setErrorMessage(dict.auth.errors.firebaseNotConfigured);
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setSent(true);
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";
      // Prevent user enumeration on user-not-found while mapping real errors
      if (code === "auth/user-not-found") {
        setSent(true);
      } else {
        setErrorMessage(t(mapFirebaseAuthError(error)));
      }
    } finally {
      setSubmitting(false);
    }
  };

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

      <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-10">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] hover:underline dark:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.auth.backToLogin}
          </Link>

          <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
            {dict.auth.forgotTitle}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {dict.auth.forgotSubtitle}
          </p>

          {!firebaseReady && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{dict.auth.errors.firebaseNotConfigured}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {sent ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <p className="text-sm font-semibold">
                  {dict.auth.resetSuccessTitle}
                </p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-emerald-700 dark:text-emerald-200/80">
                {dict.auth.resetSuccessMessage}
              </p>
              <Link
                href="/login"
                className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-[#0F294A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#173B69] dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {dict.auth.backToLogin}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  {dict.auth.emailLabel}
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError) setFieldError(null);
                    }}
                    placeholder={dict.auth.emailPlaceholder}
                    disabled={submitting}
                    className={`w-full rounded-lg border bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 transition outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-800 dark:text-white ${
                      fieldError
                        ? "border-red-400 focus:border-red-500 focus:ring-red-200 dark:border-red-600"
                        : "border-slate-300 focus:border-[#0F294A] focus:ring-[#0F294A]/15 dark:border-slate-700 dark:focus:border-blue-500"
                    }`}
                  />
                </div>
                {fieldError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#173B69] focus:ring-2 focus:ring-[#0F294A]/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting
                  ? dict.auth.sendingResetLink
                  : dict.auth.sendResetLink}
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        &copy; {new Date().getFullYear()} {dict.brand.copyright} &middot;{" "}
        {dict.brand.systemAbbr}
      </footer>
    </div>
  );
}
