"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

const BILLING_PERIODS = [
  { id: "month", label: "Monthly", discount: 1 },
  { id: "quarter", label: "Quarterly (-10%)", discount: 0.9 },
  { id: "year", label: "Yearly (-20%)", discount: 0.8 },
];

const FAQS = [
  {
    q: "How do the 5-hour, 7-day, and 30-day plan windows work?",
    a: "Paid plans use rolling 5-hour and 7-day allowances inside your 30-day cycle so heavy bursts stay smooth and unused balance resets cleanly at the end of each window.",
  },
  {
    q: "Do free models consume my paid plan or wallet balance?",
    a: "No. Free models use a separate daily free-token quota (1M/day on Free, 8M on Pro, 32M on Max, 160M on Ultra, 320M on Power) and never draw from your paid plan or wallet.",
  },
  {
    q: "Which tools work with this API Gateway?",
    a: "Any OpenAI- or Anthropic-compatible client works out of the box: Claude Code, Cursor, OpenCode, Cline, Roo Code, Antigravity, Python/TypeScript SDKs, and curl.",
  },
  {
    q: "Are failed requests billed?",
    a: "Requests that fail before producing any output are not billed. Only completed tokens are recorded.",
  },
];

export default function LandingPage() {
  const [catalog, setCatalog] = useState({ plans: [], models: [], stats: { totalModels: 0, freeModels: 0, totalProviders: 0 } });
  const [modelTab, setModelTab] = useState("all");
  const [search, setSearch] = useState("");
  const [codeTab, setCodeTab] = useState("curl");
  const [period, setPeriod] = useState("month");
  const [openFaq, setOpenFaq] = useState(0);
  const [origin, setOrigin] = useState("https://your-gateway-domain");

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
    fetch("/api/portal/catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setCatalog(data);
      })
      .catch(() => {});
  }, []);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalog.models || [])
      .filter((m) => {
        if (modelTab === "free" && !m.isFree) return false;
        if (modelTab === "vision" && !m.vision) return false;
        if (modelTab === "reasoning" && !m.reasoning) return false;
        if (q && !m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 12);
  }, [catalog.models, modelTab, search]);

  const activePeriod = BILLING_PERIODS.find((p) => p.id === period) || BILLING_PERIODS[0];

  const snippets = {
    curl: `curl ${origin}/v1/chat/completions \\\n  -H "Authorization: Bearer $API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "openai/gpt-5",\n    "messages": [{"role": "user", "content": "Hello!"}]\n  }'`,
    python: `from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${origin}/v1",\n    api_key="YOUR_API_KEY",\n)\n\nres = client.chat.completions.create(\n    model="openai/gpt-5",\n    messages=[{"role": "user", "content": "Hello!"}],\n)\nprint(res.choices[0].message.content)`,
    ts: `import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "${origin}/v1",\n  apiKey: process.env.API_KEY,\n});\n\nconst res = await client.chat.completions.create({\n  model: "openai/gpt-5",\n  messages: [{ role: "user", content: "Hello!" }],\n});\nconsole.log(res.choices[0].message.content);`,
  };

  return (
    <div className="min-h-screen bg-[#0b0d12] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0d12]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold text-white">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-sm font-bold text-black">
              9R
            </span>
            <span className="text-lg tracking-tight">9Router AI Gateway</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <Link href="/models" className="hover:text-white">Models</Link>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            <a href="#api" className="hover:text-white">API Docs</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/portal/login"
              className="rounded-lg border border-white/15 px-3.5 py-1.5 text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              Sign in
            </Link>
            <Link
              href="/portal/register"
              className="rounded-lg bg-orange-500 px-3.5 py-1.5 text-sm font-semibold text-black hover:bg-orange-400"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-medium text-orange-300">
          <span>Unified OpenAI &amp; Anthropic API</span>
          <span>·</span>
          <span>{catalog.stats.totalModels || 100}+ Models</span>
          <span>·</span>
          <span>{catalog.stats.totalProviders || 17}+ Providers</span>
        </div>

        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-6xl">
          Code with Claude, GPT and {catalog.stats.totalModels || 100}+ models.{" "}
          <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">
            One API, one plan.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base text-slate-400 sm:text-lg">
          One unified API key for Claude Code, Cursor, OpenCode, Cline, and your apps — backed by rolling 5h/7d/30d allowances, daily free-model tokens, and live `/v1/usage` tracking.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/portal/register"
            className="rounded-xl bg-orange-500 px-6 py-3 text-sm font-semibold text-black shadow-lg shadow-orange-500/20 hover:bg-orange-400"
          >
            Start free — Get API Key
          </Link>
          <a
            href="#pricing"
            className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-white hover:bg-white/5"
          >
            See pricing
          </a>
        </div>
      </section>

      {/* Model Showcase */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold text-white">Model Catalog</h2>
            <p className="mt-1 text-sm text-slate-400">
              {catalog.stats.totalModels} total models · {catalog.stats.freeModels} free models included daily
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: `All (${catalog.stats.totalModels})` },
              { id: "free", label: `Free (${catalog.stats.freeModels})` },
              { id: "vision", label: "Vision" },
              { id: "reasoning", label: "Reasoning" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setModelTab(t.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  modelTab === t.id ? "bg-orange-500 text-black" : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {t.label}
              </button>
            ))}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model..."
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredModels.map((m) => (
            <div key={m.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs text-orange-400">{m.provider}</div>
                  <div className="mt-0.5 font-semibold text-white">{m.name}</div>
                </div>
                {m.isFree ? (
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    FREE
                  </span>
                ) : (
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                    ${m.inputUsdPer1M}/${m.outputUsdPer1M} /1M
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono">{Math.round((m.contextLength || 128000) / 1000)}K ctx</span>
                {m.vision && <span className="rounded bg-white/5 px-2 py-0.5">Vision</span>}
                {m.reasoning && <span className="rounded bg-white/5 px-2 py-0.5">Reasoning</span>}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 text-center">
          <Link href="/models" className="text-sm font-medium text-orange-400 hover:text-orange-300">
            Browse all {catalog.stats.totalModels} models →
          </Link>
        </div>
      </section>

      {/* API Quick Start */}
      <section id="api" className="mx-auto max-w-6xl px-4 py-12">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold text-white">Or call the API directly.</h2>
              <p className="mt-1 text-sm text-slate-400">
                Drop-in OpenAI &amp; Anthropic compatibility at <code className="text-orange-300">{origin}/v1</code>
              </p>
            </div>
            <div className="flex gap-2">
              {["curl", "python", "ts"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCodeTab(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase ${
                    codeTab === tab ? "bg-orange-500 text-black" : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <pre className="mt-5 overflow-x-auto rounded-xl border border-white/10 bg-black/60 p-4 font-mono text-xs text-slate-200">
            {snippets[codeTab]}
          </pre>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 py-14">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-white">Simple, Transparent Plans</h2>
          <p className="mt-2 text-sm text-slate-400">
            Rolling 5h, 7d, and 30d plan allowances plus dedicated daily free-model token budgets.
          </p>
          <div className="mt-5 inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
            {BILLING_PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                  period === p.id ? "bg-orange-500 text-black" : "text-slate-300 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {(catalog.plans || []).map((plan) => {
            const effectivePrice = (plan.priceMonthly * activePeriod.discount).toFixed(plan.priceMonthly === 0 ? 0 : 2);
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  plan.recommended
                    ? "border-orange-500 bg-orange-500/10"
                    : "border-white/10 bg-white/[0.03]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-white">{plan.name}</span>
                    {plan.recommended && (
                      <span className="rounded bg-orange-500 px-2 py-0.5 text-[10px] font-bold uppercase text-black">
                        Popular
                      </span>
                    )}
                  </div>
                  <div className="mt-3 text-3xl font-bold text-white">
                    ${effectivePrice}
                    <span className="text-xs font-normal text-slate-400">/mo</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{plan.description}</p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-300">
                    {(plan.features || []).map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <span className="text-orange-400">✓</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/portal/register?plan=${plan.id}`}
                  className={`mt-6 block rounded-xl py-2.5 text-center text-xs font-semibold ${
                    plan.recommended
                      ? "bg-orange-500 text-black hover:bg-orange-400"
                      : "border border-white/15 text-white hover:bg-white/10"
                  }`}
                >
                  Choose {plan.name}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-12">
        <h2 className="text-center text-2xl font-bold text-white">Frequently Asked Questions</h2>
        <div className="mt-6 space-y-3">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="rounded-xl border border-white/10 bg-white/[0.03]">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-white"
              >
                <span>{item.q}</span>
                <span className="text-orange-400">{openFaq === idx ? "−" : "+"}</span>
              </button>
              {openFaq === idx && (
                <div className="border-t border-white/10 px-5 py-3.5 text-sm text-slate-400">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4">
          <span>9Router AI Gateway</span>
          <div className="flex gap-4">
            <Link href="/models" className="hover:text-slate-300">Models</Link>
            <Link href="/portal" className="hover:text-slate-300">User Portal</Link>
            <Link href="/dashboard" className="hover:text-slate-300">Admin Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
