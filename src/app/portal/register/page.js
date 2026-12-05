"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const HAIRLINE = "border-white/[0.08]";

export default function PortalRegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/portal/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      router.push("/portal");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0b0a] text-[#f1f3f1] antialiased">
      {/* Sticky navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#0a0b0a]/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#22c55e] text-[13px] font-bold tracking-tight text-[#04130a]">
              9R
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-[#f1f3f1]">9Router</span>
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] text-[#acb4ae] md:flex">
            <Link href="/" className="transition-colors hover:text-[#f1f3f1]">
              Home
            </Link>
            <Link href="/models" className="transition-colors hover:text-[#f1f3f1]">
              Models
            </Link>
            <Link href="/#pricing" className="transition-colors hover:text-[#f1f3f1]">
              Pricing
            </Link>
            <Link href="/#api" className="transition-colors hover:text-[#f1f3f1]">
              API
            </Link>
            <Link href="/#faq" className="transition-colors hover:text-[#f1f3f1]">
              FAQ
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/portal/login"
              className="hidden rounded-full px-3.5 py-1.5 text-[13px] text-[#c6cdc8] transition-colors hover:text-[#f1f3f1] sm:block"
            >
              Sign in
            </Link>
            <Link
              href="/portal/register"
              className="rounded-full bg-[#22c55e] px-4 py-1.5 text-[13px] font-semibold text-[#04130a] transition-colors hover:bg-[#4ade80]"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      {/* Body with vertical rails */}
      <div className="mx-auto max-w-[1240px] border-x border-white/[0.07]">
        <div className="grid min-h-[calc(100vh-64px)] grid-cols-1 lg:grid-cols-[1.05fr_1fr]">
          {/* Left: marketing rail */}
          <div className="hidden flex-col justify-between border-r border-white/[0.07] bg-[#0d0f0e] px-10 py-14 lg:flex">
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs text-[#acb4ae] transition-colors hover:text-[#f1f3f1]"
              >
                <span aria-hidden="true">←</span> Back to home
              </Link>

              <h1 className="mt-10 text-[34px] font-semibold leading-[1.12] tracking-[-0.02em] text-[#f1f3f1]">
                One API.
                <br />
                Every frontier model.
              </h1>
              <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-[#acb4ae]">
                Create an account and get an instant API key with daily free-model tokens. No credit
                card, no cold start.
              </p>

              <ul className="mt-10 space-y-4 text-[13px]">
                {[
                  ["Instant key", "Provisioned the second you sign up."],
                  ["Free daily tokens", "Proprietary free models, refreshed every day."],
                  ["Wallet billing", "Pay only for what you route, per token."],
                  ["OpenAI-compatible", "Drop-in base URL, zero code changes."],
                ].map(([title, body]) => (
                  <li key={title} className="flex gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] text-[10px] font-semibold text-[#22c55e]">
                      ✓
                    </span>
                    <span>
                      <span className="font-medium text-[#f1f3f1]">{title}</span>
                      <span className="block text-[#acb4ae]">{body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101211] p-4">
              <div className="flex items-center gap-2 text-[11px] text-[#acb4ae]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                Gateway status · operational
              </div>
              <pre className="mt-3 overflow-x-auto text-[11.5px] leading-relaxed text-[#8a9299]">
                <code>{`curl https://api.9router.dev/v1/chat/completions \\
  -H "Authorization: Bearer $NINER_KEY" \\
  -d '{"model":"claude-sonnet-4","messages":[...]}'`}</code>
              </pre>
            </div>
          </div>

          {/* Right: form */}
          <div className="flex items-start justify-center px-5 py-12 sm:px-10 lg:items-center">
            <div className="w-full max-w-[420px]">
              <Link
                href="/"
                className="mb-6 inline-flex items-center gap-1.5 text-xs text-[#acb4ae] transition-colors hover:text-[#f1f3f1] lg:hidden"
              >
                <span aria-hidden="true">←</span> Back to home
              </Link>

              <div className="rounded-2xl border border-white/[0.08] bg-[#101211] p-6 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] sm:p-8">
                <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-[#f1f3f1]">
                  Create your account
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#acb4ae]">
                  Start free with an instant API key and daily free-model tokens.
                </p>

                <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="mb-1.5 block text-[12px] font-medium text-[#c6cdc8]"
                    >
                      Display Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-lg border border-white/[0.13] bg-[#0a0b0a] px-3.5 py-2.5 text-[13.5px] text-[#f1f3f1] placeholder:text-[#7b837d] transition-colors focus:border-[rgba(34,197,94,0.55)] focus:outline-none focus:ring-2 focus:ring-[rgba(34,197,94,0.16)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="mb-1.5 block text-[12px] font-medium text-[#c6cdc8]"
                    >
                      Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-white/[0.13] bg-[#0a0b0a] px-3.5 py-2.5 text-[13.5px] text-[#f1f3f1] placeholder:text-[#7b837d] transition-colors focus:border-[rgba(34,197,94,0.55)] focus:outline-none focus:ring-2 focus:ring-[rgba(34,197,94,0.16)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="mb-1.5 block text-[12px] font-medium text-[#c6cdc8]"
                    >
                      Password <span className="text-[#8a9299]">(min 6 chars)</span>
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-white/[0.13] bg-[#0a0b0a] px-3.5 py-2.5 text-[13.5px] text-[#f1f3f1] placeholder:text-[#7b837d] transition-colors focus:border-[rgba(34,197,94,0.55)] focus:outline-none focus:ring-2 focus:ring-[rgba(34,197,94,0.16)]"
                    />
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-500/25 bg-red-500/[0.07] px-3 py-2 text-[12.5px] text-red-300">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full rounded-lg bg-[#22c55e] py-2.5 text-[13.5px] font-semibold text-[#04130a] transition-colors hover:bg-[#4ade80] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? "Creating account..." : "Create free account"}
                  </button>

                  <p className="text-center text-[11.5px] leading-relaxed text-[#8a9299]">
                    By continuing you agree to the acceptable use policy.
                  </p>
                </form>

                <div className="mt-6 border-t border-white/[0.08] pt-5">
                  <p className="text-center text-[12.5px] text-[#acb4ae]">
                    Already have an account?{" "}
                    <Link
                      href="/portal/login"
                      className="font-semibold text-[#22c55e] transition-colors hover:text-[#4ade80]"
                    >
                      Sign in
                    </Link>
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-[#8a9299]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                Free tier · no credit card required
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className={`border-t ${HAIRLINE} bg-[#0a0b0a]`}>
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-3 px-6 py-6 text-[12px] text-[#8a9299] sm:flex-row">
          <span>© {new Date().getFullYear()} 9Router</span>
          <div className="flex items-center gap-5">
            <Link href="/models" className="transition-colors hover:text-[#f1f3f1]">
              Models
            </Link>
            <Link href="/#pricing" className="transition-colors hover:text-[#f1f3f1]">
              Pricing
            </Link>
            <Link href="/portal/login" className="transition-colors hover:text-[#f1f3f1]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
