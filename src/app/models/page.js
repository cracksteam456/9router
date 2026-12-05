"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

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
      if (q && !m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.models, filter, search]);

  return (
    <div className="min-h-screen bg-[#0b0d12] text-slate-100">
      <header className="border-b border-white/10 bg-[#0b0d12]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="font-semibold text-white">← 9Router AI Gateway</Link>
          <div className="flex gap-2">
            <Link href="/portal/login" className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-slate-200">Sign in</Link>
            <Link href="/portal/register" className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-black">Start free</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-white">All Supported Models</h1>
            <p className="mt-1 text-sm text-slate-400">
              {data.stats.totalModels} models across {data.stats.totalProviders} providers · {data.stats.freeModels} free models
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["all", "free", "vision", "reasoning"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium uppercase ${
                  filter === t ? "bg-orange-500 text-black" : "bg-white/5 text-slate-300"
                }`}
              >
                {t}
              </button>
            ))}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name or provider..."
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Model ID</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Context</th>
                <th className="px-4 py-3">Pricing (Input / Output per 1M)</th>
                <th className="px-4 py-3">Capabilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-white">{m.id}</td>
                  <td className="px-4 py-3 text-xs text-orange-300">{m.provider}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{Math.round((m.contextLength || 128000) / 1000)}K</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {m.isFree ? (
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">FREE</span>
                    ) : (
                      <span>${m.inputUsdPer1M} / ${m.outputUsdPer1M}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {[m.vision && "Vision", m.tools && "Tools", m.reasoning && "Reasoning"].filter(Boolean).join(" · ") || "Chat"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
