"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";

export function LoginFormClient({
  nextPath,
  onLogin,
}: {
  nextPath: string;
  onLogin: (
    prevState: { error?: string } | null,
    formData: FormData
  ) => Promise<{ error?: string }>;
}) {
  const [state, formAction, pending] = useActionState(onLogin, null);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      <div>
        <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Email Address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="owner@bodytone.co.za"
          className="mt-2 w-full rounded-2xl border border-[#27272a] bg-[#09090b] px-4 py-3.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#ef4444] focus:outline-none focus:ring-2 focus:ring-red-500/20"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••••••"
          className="mt-2 w-full rounded-2xl border border-[#27272a] bg-[#09090b] px-4 py-3.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#ef4444] focus:outline-none focus:ring-2 focus:ring-red-500/20"
        />
      </div>

      {state?.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-3 text-sm font-medium text-red-300"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-brand-gradient flex w-full items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-white disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]"
      >
        <Lock className="h-4 w-4" />
        <span>{pending ? "Signing in..." : "Sign in"}</span>
      </button>
    </form>
  );
}
