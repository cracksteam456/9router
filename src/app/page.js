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

const PREVIEW_MODES = [
  { id: "code", label: "Code" },
  { id: "work", label: "Work" },
];

const PREVIEW_TABS = [
  { id: "desktop", label: "Desktop" },
  { id: "cli", label: "CLI" },
  { id: "api", label: "API" },
];

const FALLBACK_PLANS = [
  {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    description: "Daily free-model tokens, no card required.",
    features: ["1M free tokens / day", "All free models", "5h / 7d / 30d usage tracking", "OpenAI + Anthropic compatible"],
    recommended: false,
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 5,
    description: "For daily coding with Claude and GPT.",
    features: ["8M free tokens / day", "Rolling 5h + 7d allowances", "Wallet top-up fallback", "Usage & logs dashboard"],
    recommended: false,
  },
  {
    id: "max",
    name: "Max",
    priceMonthly: 20,
    description: "Heavy agentic work across many repos.",
    features: ["32M free tokens / day", "Higher rolling limits", "Priority routing", "Full request logs"],
    recommended: true,
  },
  {
    id: "ultra",
    name: "Ultra",
    priceMonthly: 100,
    description: "Teams and continuous automation.",
    features: ["160M free tokens / day", "Extended burst headroom", "Priority upstream routing", "Detailed usage exports"],
    recommended: false,
  },
  {
    id: "power",
    name: "Power",
    priceMonthly: 200,
    description: "Maximum throughput, no throttling.",
    features: ["320M free tokens / day", "Highest concurrency", "Dedicated routing tier", "Priority support"],
    recommended: false,
  },
];

function planPrice(plan, discount) {
  const value = Number(plan.priceMonthly || 0) * discount;
  return value === 0 ? "0" : value.toFixed(2);
}

function PlanCard({ plan, discount, highlighted }) {
  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
        highlighted
          ? "border-emerald-500/40 bg-emerald-500/[0.09]"
          : "border-white/[0.08] bg-[#101211] hover:border-white/[0.13]"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-[#f1f3f1]">{plan.name}</span>
          {highlighted && (
            <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#04130a]">
              Recommended
            </span>
          )}
        </div>
        <div className="mt-3 flex items-end gap-1">
          <span className="text-3xl font-semibold tracking-tight text-[#f1f3f1]">${planPrice(plan, discount)}</span>
          <span className="pb-1 text-xs text-[#acb4ae]">/mo</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#acb4ae]">{plan.description}</p>
        <ul className="mt-4 space-y-2 text-xs text-[#c6cdc8]">
          {(plan.features || []).map((f) => (
            <li key={f} className="flex items-start gap-2">
              <span className="mt-0.5 text-emerald-400">✓</span>
              <span className="leading-relaxed">{f}</span>
            </li>
          ))}
        </ul>
      </div>

      <Link
        href={`/portal/register?plan=${plan.id}`}
        className={`mt-6 block rounded-full py-2.5 text-center text-xs font-semibold transition ${
          highlighted
            ? "bg-emerald-500 text-[#04130a] hover:bg-emerald-400"
            : "border border-white/[0.13] text-[#f1f3f1] hover:bg-[#151816]"
        }`}
      >
        Choose {plan.name}
      </Link>
    </div>
  );
}

export default function LandingPage() {
  const [catalog, setCatalog] = useState({ plans: [], models: [], stats: { totalModels: 0, freeModels: 0, totalProviders: 0 } });
  const [modelTab, setModelTab] = useState("all");
  const [search, setSearch] = useState("");
  const [codeTab, setCodeTab] = useState("curl");
  const [period, setPeriod] = useState("month");
  const [openFaq, setOpenFaq] = useState(0);
  const [origin, setOrigin] = useState("https://your-gateway-domain");
  const [previewMode, setPreviewMode] = useState("code");
  const [previewTab, setPreviewTab] = useState("desktop");
  const [planTab, setPlanTab] = useState("ultra");
  const [copied, setCopied] = useState(false);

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

  const planList = catalog.plans && catalog.plans.length ? catalog.plans : FALLBACK_PLANS;
  const findPlan = (id) => planList.find((p) => p.id === id) || FALLBACK_PLANS.find((p) => p.id === id) || null;
  const proPlan = findPlan("pro");
  const maxPlan = findPlan("max");
  const ultraPlan = findPlan("ultra");
  const powerPlan = findPlan("power");
  const freePlan = findPlan("free");
  const thirdPlan = planTab === "power" ? powerPlan : ultraPlan;

  const snippets = {
    curl: `curl ${origin}/v1/chat/completions \\\n  -H "Authorization: Bearer $API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "openai/gpt-5",\n    "messages": [{"role": "user", "content": "Hello!"}]\n  }'`,
    python: `from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${origin}/v1",\n    api_key="YOUR_API_KEY",\n)\n\nres = client.chat.completions.create(\n    model="openai/gpt-5",\n    messages=[{"role": "user", "content": "Hello!"}],\n)\nprint(res.choices[0].message.content)`,
    ts: `import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "${origin}/v1",\n  apiKey: process.env.API_KEY,\n});\n\nconst res = await client.chat.completions.create({\n  model: "openai/gpt-5",\n  messages: [{ role: "user", content: "Hello!" }],\n});\nconsole.log(res.choices[0].message.content);`,
  };

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippets[codeTab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const previewPrompt =
    previewMode === "code"
      ? "Refactor the auth middleware to async/await and add refresh-token rotation."
      : "Summarize this quarter's invoices and draft the client follow-up email.";

  const previewAnswer =
    previewMode === "code"
      ? [
          "Read src/middleware/auth.ts — 3 call sites",
          "Swapped callback chain for async/await",
          "Added rotateRefreshToken() with 15m skew",
          "Tests: 14 passed, 0 failed",
        ]
      : [
          "Scanning 428 invoices across 3 accounts",
          "Total billed $182,430 — up 12.4% QoQ",
          "Two overdue (>30d): Acme, Northwind",
          "Draft email ready for review",
        ];

  const cliPrompt = previewMode === "code" ? "9router run \"fix auth tests\"" : "9router ask \"draft follow-up email\"";
  const cliLines =
    previewMode === "code"
      ? [
          "→ resolving model: anthropic/claude-sonnet-4.5",
          "→ tools: read, edit, bash",
          "✓ edited src/middleware/auth.ts",
          "✓ edited src/lib/tokens.ts",
          "✓ 14 tests passed",
          "done in 6.2s · 12,840 tokens",
        ]
      : [
          "→ resolving model: openai/gpt-5",
          "→ tools: read, fetch, web",
          "✓ parsed 428 invoices",
          "✓ drafted follow-up email",
          "done in 4.8s · 9,210 tokens",
        ];

  return (
    <div className="min-h-screen bg-[#0a0b0a] text-[#f1f3f1] antialiased selection:bg-emerald-500/25">
      {/* Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#0a0b0a]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-[13px] font-extrabold tracking-tight text-[#04130a]">
              9R
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-[#f1f3f1]">9Router</span>
          </Link>

          <nav className="hidden items-center gap-7 text-[13px] text-[#c6cdc8] md:flex">
            <Link href="/" className="text-[#f1f3f1]">Home</Link>
            <Link href="/models" className="transition hover:text-[#f1f3f1]">Models</Link>
            <a href="#pricing" className="transition hover:text-[#f1f3f1]">Pricing</a>
            <a href="#api" className="transition hover:text-[#f1f3f1]">API</a>
            <a href="#faq" className="transition hover:text-[#f1f3f1]">FAQ</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/portal/login"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#c6cdc8] transition hover:text-[#f1f3f1]"
            >
              Sign in
            </Link>
            <Link
              href="/portal/register"
              className="rounded-full bg-emerald-500 px-4 py-1.5 text-[13px] font-semibold text-[#04130a] transition hover:bg-emerald-400"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1240px] border-x border-white/[0.07]">
        {/* Hero */}
        <section className="px-4 pb-16 pt-16 text-center sm:px-8 sm:pt-24">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/[0.09] px-3.5 py-1 text-[11px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Unified OpenAI &amp; Anthropic API</span>
            <span className="text-emerald-500/60">·</span>
            <span>{catalog.stats.totalModels || 100}+ models</span>
            <span className="text-emerald-500/60">·</span>
            <span>{catalog.stats.totalProviders || 17}+ providers</span>
          </div>

          <h1 className="mx-auto mt-7 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-[#f1f3f1] sm:text-[56px]">
            Code with Claude, GPT and {catalog.stats.totalModels || 100}+ models.
            <span className="mt-2 block text-[#acb4ae]">One API, one plan.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-[#acb4ae]">
            One key for Claude Code, Cursor, OpenCode and your own apps — rolling 5h/7d/30d allowances, daily free-model
            tokens, and live usage tracking.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/portal/register"
              className="rounded-full bg-emerald-500 px-5 py-2.5 text-[13px] font-semibold text-[#04130a] transition hover:bg-emerald-400"
            >
              Start free →
            </Link>
            <a
              href="#pricing"
              className="rounded-full border border-white/[0.13] px-5 py-2.5 text-[13px] font-semibold text-[#f1f3f1] transition hover:bg-[#151816]"
            >
              See pricing
            </a>
          </div>

          {/* Interactive preview panel */}
          <div className="mx-auto mt-14 max-w-3xl overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101211] text-left shadow-[0_24px_80px_-40px_rgba(0,0,0,0.9)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-3 py-2.5">
              <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#0d0f0e] p-0.5">
                {PREVIEW_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPreviewMode(m.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      previewMode === m.id
                        ? "bg-emerald-500/[0.16] text-emerald-300"
                        : "text-[#8f978f] hover:text-[#c6cdc8]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {PREVIEW_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPreviewTab(t.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      previewTab === t.id
                        ? "bg-[#151816] text-[#f1f3f1]"
                        : "text-[#8f978f] hover:text-[#c6cdc8]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#0d0f0e] p-4 sm:p-5">
              {previewTab === "desktop" && (
                <div className="space-y-3">
                  <div className="ml-auto max-w-[85%] rounded-xl border border-white/[0.08] bg-[#151816] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#c6cdc8]">
                    {previewPrompt}
                  </div>
                  <div className="max-w-[92%] rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5">
                    <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                      {previewMode === "code" ? "claude-sonnet-4.5 → applied" : "gpt-5 → completed"}
                    </div>
                    <ul className="space-y-1.5">
                      {previewAnswer.map((line) => (
                        <li key={line} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[#c6cdc8]">
                          <span className="mt-0.5 text-emerald-400">✓</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#101211] px-3 py-2 text-[12px] text-[#8f978f]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span className="truncate">{previewPrompt}</span>
                  </div>
                </div>
              )}

              {previewTab === "cli" && (
                <div className="rounded-xl border border-white/[0.08] bg-[#070908] p-4 font-mono text-[12px] leading-relaxed">
                  <div className="text-[#8f978f]">
                    <span className="text-emerald-400">$</span> {cliPrompt}
                  </div>
                  <div className="mt-2 space-y-1">
                    {cliLines.map((line) => (
                      <div key={line} className={line.startsWith("✓") ? "text-[#c6cdc8]" : "text-[#8f978f]"}>
                        {line}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-[#8f978f]">
                    <span className="text-emerald-400">$</span>
                    <span className="ml-1.5 inline-block h-3.5 w-[7px] animate-pulse bg-emerald-400/70 align-middle" />
                  </div>
                </div>
              )}

              {previewTab === "api" && (
                <pre className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#070908] p-4 font-mono text-[11.5px] leading-relaxed text-[#c6cdc8]">
                  <code>{snippets.curl}</code>
                </pre>
              )}
            </div>
          </div>
        </section>

        {/* Model Catalog */}
        <section className="border-t border-white/[0.07] px-4 py-14 sm:px-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-[#f1f3f1]">Model catalog</h2>
              <p className="mt-1.5 text-[13px] text-[#acb4ae]">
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
                  className={`rounded-full px-3.5 py-1.5 text-[11px] font-medium transition ${
                    modelTab === t.id
                      ? "border border-emerald-500/35 bg-emerald-500/[0.09] text-emerald-300"
                      : "border border-white/[0.08] bg-[#101211] text-[#acb4ae] hover:border-white/[0.13] hover:text-[#f1f3f1]"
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
                className="w-40 rounded-full border border-white/[0.08] bg-[#0d0f0e] px-3.5 py-1.5 text-[11px] text-[#f1f3f1] placeholder-[#8f978f] outline-none transition focus:border-emerald-500/35 focus:bg-emerald-500/[0.04]"
              />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredModels.map((m) => (
              <div
                key={m.id}
                className="group rounded-xl border border-white/[0.08] bg-[#101211] p-4 transition hover:border-white/[0.13] hover:bg-[#151816]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[10.5px] uppercase tracking-wide text-emerald-400/90">{m.provider}</div>
                    <div className="mt-1 truncate text-[13.5px] font-semibold text-[#f1f3f1]">{m.name}</div>
                  </div>
                  {m.isFree ? (
                    <span className="shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/[0.09] px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      FREE
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5 font-mono text-[10px] text-[#acb4ae]">
                      ${m.inputUsdPer1M}/${m.outputUsdPer1M}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px] text-[#acb4ae]">
                  <span className="rounded-md border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5 font-mono">
                    {Math.round((m.contextLength || 128000) / 1000)}K ctx
                  </span>
                  {m.vision && (
                    <span className="rounded-md border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5">Vision</span>
                  )}
                  {m.reasoning && (
                    <span className="rounded-md border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5">Reasoning</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {filteredModels.length === 0 && (
            <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#101211] px-4 py-10 text-center text-[13px] text-[#8f978f]">
              No models match that filter.
            </div>
          )}

          <div className="mt-7 text-center">
            <Link href="/models" className="text-[13px] font-medium text-emerald-400 transition hover:text-emerald-300">
              See all models →
            </Link>
          </div>
        </section>

        {/* Developer API */}
        <section id="api" className="border-t border-white/[0.07] px-4 py-14 sm:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#101211] px-3 py-1 text-[11px] font-medium text-[#acb4ae]">
                Developer API
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#f1f3f1] sm:text-3xl">
                Or call the API directly.
              </h2>
              <p className="mt-3 max-w-md text-[13.5px] leading-relaxed text-[#acb4ae]">
                Drop-in OpenAI and Anthropic compatibility at{" "}
                <code className="rounded-md border border-white/[0.08] bg-[#101211] px-1.5 py-0.5 font-mono text-[12px] text-emerald-300">
                  {origin}/v1
                </code>
                . Swap the base URL, keep your SDK, ship.
              </p>
              <ul className="mt-5 space-y-2 text-[13px] text-[#c6cdc8]">
                {["OpenAI & Anthropic compatible endpoints", "Streaming, tools, and vision supported", "Per-request usage logs and token accounting"].map(
                  (item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-0.5 text-emerald-400">✓</span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  )
                )}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/portal/register"
                  className="rounded-full bg-emerald-500 px-5 py-2.5 text-[13px] font-semibold text-[#04130a] transition hover:bg-emerald-400"
                >
                  Get an API key →
                </Link>
                <a
                  href="#pricing"
                  className="rounded-full border border-white/[0.13] px-5 py-2.5 text-[13px] font-semibold text-[#f1f3f1] transition hover:bg-[#151816]"
                >
                  View plans
                </a>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#070908]">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
                </div>
                <div className="flex items-center gap-1">
                  {[
                    { id: "curl", label: "curl" },
                    { id: "python", label: "Python" },
                    { id: "ts", label: "TypeScript" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCodeTab(tab.id)}
                      className={`rounded-full px-2.5 py-1 text-[10.5px] font-medium transition ${
                        codeTab === tab.id
                          ? "bg-emerald-500/[0.16] text-emerald-300"
                          : "text-[#8f978f] hover:text-[#c6cdc8]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={copySnippet}
                  className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-[#acb4ae] transition hover:border-white/[0.13] hover:text-[#f1f3f1]"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="max-h-[340px] overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-[#c6cdc8]">
                <code>{snippets[codeTab]}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-white/[0.07] px-4 py-16 sm:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-semibold tracking-tight text-[#f1f3f1] sm:text-3xl">Simple, transparent plans</h2>
            <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-[#acb4ae]">
              Rolling 5h, 7d, and 30d allowances plus a dedicated daily free-model token budget on every tier.
            </p>

            <div className="mt-6 inline-flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#101211] p-1">
              {BILLING_PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-medium transition ${
                    period === p.id
                      ? "bg-emerald-500 text-[#04130a]"
                      : "text-[#acb4ae] hover:text-[#f1f3f1]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {proPlan && <PlanCard plan={proPlan} discount={activePeriod.discount} highlighted={false} />}
            {maxPlan && <PlanCard plan={maxPlan} discount={activePeriod.discount} highlighted={true} />}

            <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#101211] p-5">
              <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#0d0f0e] p-0.5">
                {[
                  { id: "ultra", label: `Ultra $${ultraPlan ? ultraPlan.priceMonthly : 100}` },
                  { id: "power", label: `Power $${powerPlan ? powerPlan.priceMonthly : 200}` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPlanTab(t.id)}
                    className={`flex-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      planTab === t.id
                        ? "bg-[#151816] text-[#f1f3f1]"
                        : "text-[#8f978f] hover:text-[#c6cdc8]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {thirdPlan && (
                <div className="mt-4 flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-semibold text-[#f1f3f1]">{thirdPlan.name}</span>
                      <span className="rounded-full border border-white/[0.08] bg-[#0d0f0e] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#acb4ae]">
                        Scale
                      </span>
                    </div>
                    <div className="mt-3 flex items-end gap-1">
                      <span className="text-3xl font-semibold tracking-tight text-[#f1f3f1]">
                        ${planPrice(thirdPlan, activePeriod.discount)}
                      </span>
                      <span className="pb-1 text-xs text-[#acb4ae]">/mo</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#acb4ae]">{thirdPlan.description}</p>
                    <ul className="mt-4 space-y-2 text-xs text-[#c6cdc8]">
                      {(thirdPlan.features || []).map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <span className="mt-0.5 text-emerald-400">✓</span>
                          <span className="leading-relaxed">{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href={`/portal/register?plan=${thirdPlan.id}`}
                    className="mt-6 block rounded-full border border-white/[0.13] py-2.5 text-center text-xs font-semibold text-[#f1f3f1] transition hover:bg-[#151816]"
                  >
                    Choose {thirdPlan.name}
                  </Link>
                </div>
              )}
            </div>
          </div>

          {freePlan && (
            <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#0d0f0e] p-5">
              <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                <div className="md:max-w-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-[#f1f3f1]">{freePlan.name}</span>
                    <span className="rounded-full border border-emerald-500/35 bg-emerald-500/[0.09] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                      Forever
                    </span>
                  </div>
                  <div className="mt-2 flex items-end gap-1">
                    <span className="text-3xl font-semibold tracking-tight text-[#f1f3f1]">
                      ${planPrice(freePlan, 1)}
                    </span>
                    <span className="pb-1 text-xs text-[#acb4ae]">/mo</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#acb4ae]">{freePlan.description}</p>
                </div>

                <ul className="grid flex-1 grid-cols-1 gap-2 text-xs text-[#c6cdc8] sm:grid-cols-2">
                  {(freePlan.features || []).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <span className="mt-0.5 text-emerald-400">✓</span>
                      <span className="leading-relaxed">{f}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={`/portal/register?plan=${freePlan.id}`}
                  className="shrink-0 rounded-full border border-white/[0.13] px-5 py-2.5 text-center text-xs font-semibold text-[#f1f3f1] transition hover:bg-[#151816]"
                >
                  Start free
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-white/[0.07] px-4 py-16 sm:px-8">
          <div className="mx-auto max-w-2xl">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-[#f1f3f1]">
              Frequently asked questions
            </h2>
            <div className="mt-7 space-y-2.5">
              {FAQS.map((item, idx) => (
                <div
                  key={item.q}
                  className={`overflow-hidden rounded-xl border transition ${
                    openFaq === idx
                      ? "border-white/[0.13] bg-[#101211]"
                      : "border-white/[0.08] bg-[#0d0f0e] hover:border-white/[0.13]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[13.5px] font-medium text-[#f1f3f1]"
                  >
                    <span className="leading-relaxed">{item.q}</span>
                    <span className={`shrink-0 text-[15px] ${openFaq === idx ? "text-emerald-400" : "text-[#8f978f]"}`}>
                      {openFaq === idx ? "−" : "+"}
                    </span>
                  </button>
                  {openFaq === idx && (
                    <div className="border-t border-white/[0.08] px-4 py-3.5 text-[13px] leading-relaxed text-[#acb4ae]">
                      {item.a}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#0d0f0e]">
        <div className="mx-auto max-w-[1240px] px-4 py-12 sm:px-8">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-[11px] font-extrabold text-[#04130a]">
                  9R
                </span>
                <span className="text-[13.5px] font-semibold text-[#f1f3f1]">9Router</span>
              </div>
              <p className="mt-3 max-w-[220px] text-[12px] leading-relaxed text-[#8f978f]">
                One API key, {catalog.stats.totalModels || 100}+ models, transparent usage.
              </p>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f1f3f1]">Product</div>
              <ul className="mt-3 space-y-2 text-[12.5px] text-[#8f978f]">
                <li><Link href="/models" className="transition hover:text-[#f1f3f1]">Models</Link></li>
                <li><a href="#pricing" className="transition hover:text-[#f1f3f1]">Pricing</a></li>
                <li><a href="#api" className="transition hover:text-[#f1f3f1]">API</a></li>
                <li><Link href="/portal" className="transition hover:text-[#f1f3f1]">Portal</Link></li>
              </ul>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f1f3f1]">Resources</div>
              <ul className="mt-3 space-y-2 text-[12.5px] text-[#8f978f]">
                <li><a href="#faq" className="transition hover:text-[#f1f3f1]">FAQ</a></li>
                <li><Link href="/portal/register" className="transition hover:text-[#f1f3f1]">Get API key</Link></li>
                <li><Link href="/dashboard" className="transition hover:text-[#f1f3f1]">Admin dashboard</Link></li>
              </ul>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f1f3f1]">Account</div>
              <ul className="mt-3 space-y-2 text-[12.5px] text-[#8f978f]">
                <li><Link href="/portal/login" className="transition hover:text-[#f1f3f1]">Sign in</Link></li>
                <li><Link href="/portal/register" className="transition hover:text-[#f1f3f1]">Create account</Link></li>
                <li><Link href="/portal/billing" className="transition hover:text-[#f1f3f1]">Billing</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.08] pt-6 text-[11.5px] text-[#8f978f] sm:flex-row">
            <span>© {new Date().getFullYear()} 9Router. All rights reserved.</span>
            <div className="flex items-center gap-4">
              <Link href="/models" className="transition hover:text-[#c6cdc8]">Models</Link>
              <Link href="/portal" className="transition hover:text-[#c6cdc8]">User Portal</Link>
              <Link href="/dashboard" className="transition hover:text-[#c6cdc8]">Admin</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
