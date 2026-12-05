"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Models", href: "/models" },
  { label: "Pricing", href: "/#pricing" },
  { label: "API", href: "/#api" },
  { label: "FAQ", href: "/#faq" },
];

const FILTERS = [
  { key: "all", label: "All" },
  { key: "free", label: "Free" },
  { key: "vision", label: "Vision" },
  { key: "reasoning", label: "Reasoning" },
];

function capabilitiesOf(m) {
  return [m.vision && "Vision", m.tools && "Tools", m.reasoning && "Reasoning"].filter(Boolean);
}

export default function PublicModelsPage() {
  const [data, setData] = useState({ models: [], stats: { totalModels: 0, freeModels: 0, totalProviders: 0 } });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    fetch("/api/portal/catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => { if (res) setData(res); })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.models || []).filter((m) => {
      if (filter === "free" && !m.isFree) return false;
      if (filter === "vision" && !m.vision) return false;
      if (filter === "reasoning" && !m.reasoning) return false;
      if (q && !m.id.toLowerCase().includes(q) && !(m.name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.models, filter, search]);

  const stats = data.stats || { totalModels: 0, freeModels: 0, totalProviders: 0 };

  return (
    <div className="min-h-screen bg-[#0a0b0a] text-[#f1f3f1] antialiased selection:bg-[#22c55e]/25 selection:text-white">
      {/* sticky navbar */}
      <header className="sticky top-0 z-50 h-16 border-b border-white/[0.08] bg-[#0a0b0a]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between px-5 md:px-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#22c55e] font-mono text-[13px] font-bold tracking-tighter text-[#04130a] transition-colors group-hover:bg-[#4ade80]">
              9R
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-[#f1f3f1]">9Router</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.label}
                href={l.href}
                className={`rounded-lg px-3 py-1.5 text-[13.5px] transition-colors ${
                  l.href === "/models"
                    ? "text-[#f1f3f1]"
                    : "text-[#acb4ae] hover:bg-white/[0.04] hover:text-[#f1f3f1]"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/portal/login"
              className="rounded-full px-3.5 py-1.5 text-[13.5px] text-[#c6cdc8] transition-colors hover:text-[#f1f3f1]"
            >
              Sign in
            </Link>
            <Link
              href="/portal/register"
              className="rounded-full bg-[#22c55e] px-4 py-1.5 text-[13.5px] font-semibold text-[#04130a] transition-colors hover:bg-[#4ade80]"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      {/* rails container */}
      <div className="mx-auto max-w-[1240px] border-x border-white/[0.07]">
        <main className="px-5 pb-24 pt-14 md:px-10">
          {/* hero */}
          <section className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] px-3 py-1 text-[11.5px] font-medium tracking-wide text-[#22c55e]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
              Public model catalog
            </div>
            <h1 className="mt-5 text-[34px] font-semibold leading-[1.12] tracking-[-0.02em] text-[#f1f3f1] md:text-[44px]">
              Every model, one endpoint.
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#acb4ae]">
              {stats.totalModels} models across {stats.totalProviders} providers · {stats.freeModels} free models.
              Same API key, same request shape, same billing.
            </p>
          </section>

          {/* controls */}
          <section className="mt-10 flex flex-col gap-4 border-y border-white/[0.08] py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                    filter === t.key
                      ? "border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] text-[#22c55e]"
                      : "border-white/[0.08] bg-[#0d0f0e] text-[#acb4ae] hover:border-white/[0.13] hover:text-[#f1f3f1]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <span className="ml-1 hidden text-[12.5px] text-[#acb4ae] sm:inline">
                {filtered.length} shown
              </span>
            </div>

            <div className="relative w-full lg:w-[320px]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#acb4ae]"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.2-3.2" strokeLinecap="round" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by name or provider..."
                className="w-full rounded-lg border border-white/[0.08] bg-[#0d0f0e] py-2 pl-9 pr-3 text-[13.5px] text-[#f1f3f1] placeholder:text-[#acb4ae]/70 transition-colors focus:border-[rgba(34,197,94,0.35)] focus:bg-[#101211] focus:outline-none focus:ring-2 focus:ring-[rgba(34,197,94,0.09)]"
              />
            </div>
          </section>

          {/* model grid */}
          {filtered.length === 0 ? (
            <div className="mt-12 rounded-xl border border-dashed border-white/[0.13] bg-[#0d0f0e] px-6 py-16 text-center">
              <p className="text-[14px] font-medium text-[#f1f3f1]">No models match that filter.</p>
              <p className="mt-1 text-[13px] text-[#acb4ae]">Clear the search or switch back to All.</p>
              <button
                type="button"
                onClick={() => { setSearch(""); setFilter("all"); }}
                className="mt-5 rounded-full border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] px-4 py-1.5 text-[13px] font-medium text-[#22c55e] transition-colors hover:bg-[rgba(34,197,94,0.16)]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((m) => {
                const caps = capabilitiesOf(m);
                return (
                  <div
                    key={m.id}
                    className="group flex flex-col rounded-xl border border-white/[0.08] bg-[#101211] p-4 transition-colors hover:border-white/[0.13] hover:bg-[#151816]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold tracking-tight text-[#f1f3f1]">
                          {m.name || m.id}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11.5px] text-[#acb4ae]">{m.id}</p>
                      </div>
                      {m.isFree ? (
                        <span className="shrink-0 rounded-full border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.09)] px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-[#22c55e]">
                          FREE
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5 font-mono text-[10.5px] text-[#c6cdc8]">
                          ${m.inputUsdPer1M} / ${m.outputUsdPer1M}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-center gap-2 text-[11.5px] text-[#acb4ae]">
                      <span className="rounded-md border border-white/[0.08] bg-[#0d0f0e] px-1.5 py-0.5 text-[#c6cdc8]">
                        {m.provider}
                      </span>
                      <span className="font-mono">{Math.round((m.contextLength || 128000) / 1000)}K ctx</span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] pt-3">
                      {caps.length > 0 ? (
                        caps.map((c) => (
                          <span
                            key={c}
                            className="rounded-md border border-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-[#c6cdc8]"
                          >
                            {c}
                          </span>
                        ))
                      ) : (
                        <span className="rounded-md border border-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-[#acb4ae]">
                          Chat
                        </span>
                      )}
                      <span className="ml-auto font-mono text-[10.5px] text-[#acb4ae]/80">
                        {m.isFree ? "$0" : `$${m.inputUsdPer1M}/1M in`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* cta strip */}
          <section className="mt-16 flex flex-col items-start justify-between gap-5 rounded-2xl border border-white/[0.08] bg-[#0d0f0e] p-6 sm:flex-row sm:items-center md:p-8">
            <div>
              <h2 className="text-[19px] font-semibold tracking-tight text-[#f1f3f1]">
                One key for all {stats.totalModels} models.
              </h2>
              <p className="mt-1 text-[13.5px] text-[#acb4ae]">
                Swap the model string, keep the integration. No per-provider accounts.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              <Link
                href="/#api"
                className="rounded-full border border-white/[0.13] px-4 py-2 text-[13.5px] font-medium text-[#c6cdc8] transition-colors hover:border-white/[0.2] hover:text-[#f1f3f1]"
              >
                Read the API
              </Link>
              <Link
                href="/portal/register"
                className="rounded-full bg-[#22c55e] px-4 py-2 text-[13.5px] font-semibold text-[#04130a] transition-colors hover:bg-[#4ade80]"
              >
                Start free
              </Link>
            </div>
          </section>
        </main>
      </div>

      {/* footer */}
      <footer className="border-t border-white/[0.08]">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-3 px-5 py-7 text-[12.5px] text-[#acb4ae] sm:flex-row md:px-10">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-[#22c55e] font-mono text-[10px] font-bold text-[#04130a]">
              9R
            </span>
            <span>9Router · AI gateway</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/" className="transition-colors hover:text-[#f1f3f1]">Home</Link>
            <Link href="/models" className="transition-colors hover:text-[#f1f3f1]">Models</Link>
            <Link href="/#pricing" className="transition-colors hover:text-[#f1f3f1]">Pricing</Link>
            <Link href="/portal/login" className="transition-colors hover:text-[#f1f3f1]">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
