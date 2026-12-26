"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Route error boundary caught:", error);
  }, [error]);

  const isBackendUnavailable = error.message.includes("503");

  return (
    <section className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>

      <h1 className="mt-4 text-2xl font-bold text-slate-950">
        {isBackendUnavailable
          ? "Store service is temporarily unreachable"
          : "Something went wrong"}
      </h1>

      <p className="mt-2 text-sm text-slate-600">
        {isBackendUnavailable
          ? "We couldn't reach the store service to verify your session. Please try again in a moment."
          : "We hit an unexpected issue while loading this page. Please try again shortly."}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
        >
          Go to Home
        </Link>
      </div>
    </section>
  );
}
