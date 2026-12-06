"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Factory,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { mapFirebaseAuthError } from "@/lib/firebase/errors";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { AuthenticatedSession } from "@/types/auth";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dict, t } = useLanguage();
  const { firebaseReady, setSession } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  const validate = (): boolean => {
    const errors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = dict.auth.validation.emailRequired;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = dict.auth.validation.emailInvalid;
    }

    if (!password) {
      errors.password = dict.auth.validation.passwordRequired;
    } else if (password.length < 6) {
      errors.password = dict.auth.validation.passwordMinLength;
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!validate()) return;

    const auth = getFirebaseClientAuth();
    if (!auth) {
      setErrorMessage(dict.auth.errors.firebaseNotConfigured);
      return;
    }

    setSubmitting(true);
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const idToken = await credential.user.getIdToken(true);

      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, rememberMe }),
      });

      const data = (await response.json()) as {
        authenticated?: boolean;
        session?: AuthenticatedSession;
        errorCode?: string;
        error?: string;
      };

      if (!response.ok || !data.authenticated || !data.session) {
        await signOut(auth).catch(() => undefined);
        if (data.errorCode === "account_not_provisioned") {
          setErrorMessage(dict.auth.errors.accountNotProvisioned);
        } else if (data.errorCode === "account_disabled") {
          setErrorMessage(dict.auth.errors.userDisabled);
        } else if (data.errorCode === "firebase_not_configured") {
          setErrorMessage(dict.auth.errors.firebaseNotConfigured);
        } else {
          setErrorMessage(dict.auth.errors.sessionFailed);
        }
        return;
      }

      setSession(data.session);
      const redirectTo = searchParams.get("redirect");
      const safeRedirect =
        redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/dashboard";

      router.replace(safeRedirect);
      router.refresh();
    } catch (error) {
      const errorKey = mapFirebaseAuthError(error);
      setErrorMessage(t(errorKey));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F4F6F9] dark:bg-slate-950">
      {/* Top utility bar */}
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

      {/* Main split container */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          {/* Brand Panel */}
          <div className="relative flex flex-col justify-between bg-gradient-to-br from-[#0F294A] via-[#13345E] to-[#0A1D36] p-8 text-white lg:col-span-5 lg:p-10">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wider uppercase">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                {dict.brand.systemAbbr}
              </span>
              <h1 className="mt-6 text-2xl font-bold tracking-tight sm:text-3xl">
                {dict.brand.company}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-blue-100/90">
                {dict.brand.systemName}
              </p>
            </div>

            <div className="mt-10 space-y-4 border-t border-white/15 pt-6">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold tracking-wide text-blue-200 uppercase">
                  {dict.auth.sessionBanner.title}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-blue-100/80">
                  {dict.auth.sessionBanner.description}
                </p>
              </div>
              <p className="text-[11px] text-blue-200/70">
                {dict.auth.securityNotice}
              </p>
            </div>
          </div>

          {/* Login Form Panel */}
          <div className="p-8 sm:p-10 lg:col-span-7">
            <div className="mx-auto max-w-md">
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
                {dict.auth.loginTitle}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {dict.auth.loginSubtitle}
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

              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
                {/* Email */}
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {dict.auth.emailLabel}
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) {
                          setFieldErrors((prev) => ({ ...prev, email: undefined }));
                        }
                      }}
                      placeholder={dict.auth.emailPlaceholder}
                      disabled={submitting}
                      className={`w-full rounded-lg border bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-800 dark:text-white ${
                        fieldErrors.email
                          ? "border-red-400 focus:border-red-500 focus:ring-red-200 dark:border-red-600"
                          : "border-slate-300 focus:border-[#0F294A] focus:ring-[#0F294A]/15 dark:border-slate-700 dark:focus:border-blue-500"
                      }`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      {dict.auth.passwordLabel}
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#0F294A] hover:underline dark:text-blue-400"
                    >
                      {dict.auth.forgotPassword}
                    </Link>
                  </div>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            password: undefined,
                          }));
                        }
                      }}
                      placeholder={dict.auth.passwordPlaceholder}
                      disabled={submitting}
                      className={`w-full rounded-lg border bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-800 dark:text-white ${
                        fieldErrors.password
                          ? "border-red-400 focus:border-red-500 focus:ring-red-200 dark:border-red-600"
                          : "border-slate-300 focus:border-[#0F294A] focus:ring-[#0F294A]/15 dark:border-slate-700 dark:focus:border-blue-500"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? dict.auth.hidePassword
                          : dict.auth.showPassword
                      }
                      title={
                        showPassword
                          ? dict.auth.hidePassword
                          : dict.auth.showPassword
                      }
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {/* Remember me */}
                <div className="flex items-center">
                  <input
                    id="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    disabled={submitting}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A] dark:border-slate-600 dark:bg-slate-800"
                  />
                  <label
                    htmlFor="remember-me"
                    className="ml-2.5 text-sm text-slate-600 select-none dark:text-slate-300"
                  >
                    {dict.auth.rememberMe}
                  </label>
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#173B69] focus:ring-2 focus:ring-[#0F294A]/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting
                    ? dict.auth.signingInButton
                    : dict.auth.signInButton}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        &copy; {new Date().getFullYear()} {dict.brand.copyright} &middot;{" "}
        {dict.brand.systemAbbr}
      </footer>
    </div>
  );
}
