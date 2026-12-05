"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PortalLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/portal/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed");
      router.push("/portal");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#0a0b0a] text-[#f1f3f1] antialiased">
      {/* ambient emerald wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(60% 100% at 50% 0%, rgba(34,197,94,0.10) 0%, rgba(34,197,94,0) 70%)",
        }}
      />

      {/* side rails */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-full max-w-[1240px] -translate-x-1/2 border-x border-white/[0.07] lg:block"
      />

      {/* top bar */}
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] text-[13px] font-bold tracking-tight text-[#22c55e]">
            9R
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-[#f1f3f1] group-hover:text-white">
            9Router
          </span>
        </Link>
        <Link
          href="/portal/register"
          className="text-[13px] font-medium text-[#acb4ae] transition-colors hover:text-[#f1f3f1]"
        >
          Create account
        </Link>
      </header>

      {/* card */}
      <main className="relative z-10 flex min-h-[calc(100vh-4rem)] items-start justify-center px-5 pb-20 pt-8 sm:items-center sm:pt-0">
        <div className="w-full max-w-[440px]">
          <div className="rounded-2xl border border-white/[0.08] bg-[#101211] p-6 shadow-[0_24px_64px_-32px_rgba(0,0,0,0.9)] sm:p-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#acb4ae] transition-colors hover:text-[#f1f3f1]"
            >
              <span aria-hidden="true">&larr;</span>
              Back to home
            </Link>

            <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-tight text-[#f1f3f1]">
              Sign in to Portal
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#acb4ae]">
              Manage your API keys, usage allowance, and plans.
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-[12px] font-medium text-[#c6cdc8]"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/[0.13] bg-[#0d0f0e] px-3.5 py-2.5 text-[13px] text-[#f1f3f1] placeholder:text-[#6b736d] transition-colors focus:border-[#22c55e] focus:outline-none focus:ring-1 focus:ring-[#22c55e]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-[12px] font-medium text-[#c6cdc8]"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/[0.13] bg-[#0d0f0e] px-3.5 py-2.5 text-[13px] text-[#f1f3f1] placeholder:text-[#6b736d] transition-colors focus:border-[#22c55e] focus:outline-none focus:ring-1 focus:ring-[#22c55e]/40"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/25 bg-red-500/[0.08] px-3 py-2">
                  <p className="text-[12px] leading-relaxed text-red-400">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 w-full rounded-full bg-[#22c55e] py-2.5 text-[13px] font-semibold text-[#04130a] transition-colors hover:bg-[#4ade80] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <p className="text-center text-[12px] text-[#acb4ae]">
                Don&apos;t have an account?{" "}
                <Link
                  href="/portal/register"
                  className="font-semibold text-[#22c55e] transition-colors hover:text-[#4ade80]"
                >
                  Create account
                </Link>
              </p>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-[#6b736d]">
            One API, one plan. Access every model behind a single endpoint.
          </p>
        </div>
      </main>
    </div>
  );
}
