import Link from "next/link";
import { Factory } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F9] px-4 text-center dark:bg-slate-950">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F294A] text-white shadow-sm dark:bg-blue-600">
        <Factory className="h-6 w-6" />
      </div>
      <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
        404 — Page Not Found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
        The requested AF-BMMS route does not exist or is not yet enabled in the
        current phase.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex items-center rounded-lg bg-[#0F294A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#173B69] dark:bg-blue-600 dark:hover:bg-blue-500"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
