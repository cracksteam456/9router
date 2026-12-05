"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

function fmtReset(sec) {
  if (!sec || sec <= 0) return "now";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function fmtTokens(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toLocaleString();
}

export default function UserPortalPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [catalog, setCatalog] = useState({ plans: [], models: [] });
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [origin, setOrigin] = useState("");

  // Key form
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyCap, setNewKeyCap] = useState("");
  const [visibleKeys, setVisibleKeys] = useState({});

  // Billing form
  const [redeemCode, setRedeemCode] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  // Settings form
  const [displayName, setDisplayName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Models filter
  const [modelSearch, setModelSearch] = useState("");

  const loadPortal = useCallback(async () => {
    try {
      const res = await fetch("/api/portal/me", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/portal/login");
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setDisplayName(json.user?.name || "");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
    loadPortal();
    fetch("/api/portal/catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (c) setCatalog(c); })
      .catch(() => {});
  }, [loadPortal]);

  const flash = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: "", text: "" }), 4000);
  };

  async function handleCreateKey(e) {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await fetch("/api/portal/me/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName || "API Key", monthlySpendUsd: newKeyCap || null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNewKeyName("");
      setNewKeyCap("");
      await loadPortal();
      flash("ok", "Created new API key");
    } catch (err) {
      flash("err", err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteKey(id) {
    const res = await fetch(`/api/portal/me/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      await loadPortal();
      flash("ok", "Deleted API key");
    }
  }

  async function handleToggleKey(id, isActive) {
    await fetch("/api/portal/me/keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    await loadPortal();
  }

  async function handleRedeem(e) {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await fetch("/api/portal/me/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "redeem", code: redeemCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setRedeemCode("");
      await loadPortal();
      flash("ok", json.description || "Code redeemed!");
    } catch (err) {
      flash("err", err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBuyPlan(planId) {
    setBusyAction(true);
    try {
      const res = await fetch("/api/portal/me/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "buy-plan", planId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await loadPortal();
      flash("ok", `Activated ${planId.toUpperCase()} plan!`);
    } catch (err) {
      flash("err", err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleWalletOverage(val) {
    await fetch("/api/portal/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ useWalletAfterLimits: val }),
    });
    await loadPortal();
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await fetch("/api/portal/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: displayName,
          currentPassword: newPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setCurrentPassword("");
      setNewPassword("");
      await loadPortal();
      flash("ok", "Settings saved");
    } catch (err) {
      flash("err", err.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
  }

  if (loading || !data) {
    return <div className="flex min-h-screen items-center justify-center bg-[#0b0d12] text-slate-400">Loading portal...</div>;
  }

  const { user, plan, windows, daily_free_tokens, totals_30d, keys, recent_logs, transactions } = data;
  const firstKey = keys?.[0]?.key || "YOUR_API_KEY";

  const navItems = [
    { id: "overview", label: "Overview" },
    { id: "keys", label: "API Keys" },
    { id: "models", label: "Model List" },
    { id: "logs", label: "Usage & Logs" },
    { id: "billing", label: "Billing & Plans" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="min-h-screen bg-[#0b0d12] text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b0d12]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="font-bold text-white">9Router Portal</Link>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
              API Online
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => setTab("billing")}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs text-white hover:border-orange-500/50"
            >
              Wallet: ${Number(user.walletBalance || 0).toFixed(2)} +
            </button>
            <span className="hidden text-xs text-slate-400 sm:inline">{user.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/5"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        {/* Sidebar */}
        <aside className="w-full shrink-0 md:w-56">
          <div className="space-y-1 rounded-2xl border border-white/10 bg-white/[0.02] p-2">
            {navItems.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setTab(n.id)}
                className={`w-full rounded-xl px-3.5 py-2 text-left text-sm font-medium transition ${
                  tab === n.id ? "bg-orange-500 text-black font-semibold" : "text-slate-300 hover:bg-white/5"
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 text-xs">
            <div className="font-semibold text-orange-300 uppercase">{plan.name} Plan</div>
            <div className="mt-1 text-slate-300">
              {user.planExpiresAt ? `Expires ${new Date(user.planExpiresAt).toLocaleDateString()}` : "Free base tier"}
            </div>
            <button
              type="button"
              onClick={() => setTab("billing")}
              className="mt-3 w-full rounded-lg bg-orange-500 py-1.5 font-semibold text-black hover:bg-orange-400"
            >
              Upgrade / Redeem
            </button>
          </div>
        </aside>

        {/* Main */}
        <main className="min-w-0 flex-1 space-y-6">
          {msg.text && (
            <div className={`rounded-xl border px-4 py-2.5 text-sm ${
              msg.type === "err" ? "border-red-500/40 bg-red-500/10 text-red-300" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
            }`}>
              {msg.text}
            </div>
          )}

          {tab === "overview" && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-xs text-slate-400">Wallet balance</div>
                  <div className="mt-1 text-2xl font-bold text-white">${Number(user.walletBalance || 0).toFixed(2)}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-xs text-slate-400">Spend · 30 days</div>
                  <div className="mt-1 text-2xl font-bold text-white">${totals_30d.spend_usd.toFixed(2)}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-xs text-slate-400">Requests · 30 days</div>
                  <div className="mt-1 text-2xl font-bold text-white">{totals_30d.requests.toLocaleString()}</div>
                  <div className="text-xs text-slate-400">{fmtTokens(totals_30d.tokens)} tokens</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-xs text-slate-400">Avg spend/day (7d)</div>
                  <div className="mt-1 text-2xl font-bold text-white">${totals_30d.avg_spend_per_day_7d.toFixed(2)}</div>
                </div>
              </div>

              {/* Usage Allowance */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Usage Allowance ({plan.name})</h2>
                    <p className="text-xs text-slate-400">Rolling 5h, 7d, and 30d plan budgets + daily free-model quota</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(user.useWalletAfterLimits)}
                      onChange={(e) => handleToggleWalletOverage(e.target.checked)}
                    />
                    <span>Use wallet balance after limits</span>
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {(windows || []).filter((w) => w.limit_usd > 0).map((w) => {
                    const pct = Math.min(100, (w.used_usd / w.limit_usd) * 100);
                    return (
                      <div key={w.kind}>
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-white">{w.label}</span>
                          <span className="font-mono text-slate-400">
                            ${w.used_usd.toFixed(2)} / ${w.limit_usd.toFixed(2)}
                            {w.resets_in_sec > 0 ? ` · resets ${fmtReset(w.resets_in_sec)}` : ""}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full rounded-full bg-orange-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}

                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-white">Free models (daily)</span>
                      <span className="font-mono text-slate-400">
                        {fmtTokens(daily_free_tokens.used_today)} / {fmtTokens(daily_free_tokens.limit_per_day)} · resets {fmtReset(daily_free_tokens.resets_in_sec)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.min(100, (daily_free_tokens.used_today / daily_free_tokens.limit_per_day) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Start */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h2 className="text-base font-semibold text-white">Quick Start</h2>
                <pre className="mt-3 overflow-x-auto rounded-xl bg-black/60 p-4 font-mono text-xs text-slate-200">
{`curl ${origin}/v1/chat/completions \\
  -H "Authorization: Bearer ${firstKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"openai/gpt-5","messages":[{"role":"user","content":"Hi"}]}'`}
                </pre>
              </div>
            </>
          )}

          {tab === "keys" && (
            <div className="space-y-4">
              <form onSubmit={handleCreateKey} className="flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key name (e.g. Claude Code)"
                  className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newKeyCap}
                  onChange={(e) => setNewKeyCap(e.target.value)}
                  placeholder="Monthly cap $ (optional)"
                  className="w-48 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <button
                  type="submit"
                  disabled={busyAction}
                  className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400"
                >
                  Create new key
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Key</th>
                      <th className="px-4 py-3">30d Spend / Cap</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {(keys || []).map((k) => (
                      <tr key={k.id}>
                        <td className="px-4 py-3 font-medium text-white">{k.name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-300">
                          {visibleKeys[k.id] ? k.key : `${k.key.slice(0, 10)}••••${k.key.slice(-4)}`}
                          <button
                            type="button"
                            onClick={() => setVisibleKeys((p) => ({ ...p, [k.id]: !p[k.id] }))}
                            className="ml-2 text-orange-400 hover:underline"
                          >
                            {visibleKeys[k.id] ? "Hide" : "Show"}
                          </button>
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(k.key)}
                            className="ml-2 text-slate-400 hover:text-white"
                          >
                            Copy
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          ${k.spend_30d.toFixed(3)} / {k.limits?.monthlySpendUsd ? `$${k.limits.monthlySpendUsd}` : "No cap"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={`rounded px-2 py-0.5 ${k.isActive ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}`}>
                            {k.isActive ? "Active" : "Paused"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleKey(k.id, !k.isActive)}
                            className="mr-3 text-slate-300 hover:text-white"
                          >
                            {k.isActive ? "Pause" : "Resume"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteKey(k.id)}
                            className="text-red-400 hover:text-red-300"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "models" && (
            <div className="space-y-4">
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Search models..."
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(catalog.models || [])
                  .filter((m) => !modelSearch.trim() || m.id.toLowerCase().includes(modelSearch.toLowerCase()))
                  .map((m) => (
                    <div key={m.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs">
                      <div className="font-mono text-orange-400">{m.provider}</div>
                      <div className="mt-0.5 text-sm font-semibold text-white">{m.id}</div>
                      <div className="mt-2 text-slate-400">
                        {m.isFree ? "FREE (daily quota)" : `$${m.inputUsdPer1M} in / $${m.outputUsdPer1M} out per 1M`}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === "logs" && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Tokens</th>
                    <th className="px-4 py-3">Cost</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 font-mono">
                  {(recent_logs || []).length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No requests yet</td></tr>
                  ) : (
                    recent_logs.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 text-slate-400">{new Date(r.timestamp).toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-white">{r.provider}/{r.model}</td>
                        <td className="px-4 py-2.5">{(Number(r.promptTokens || 0) + Number(r.completionTokens || 0)).toLocaleString()}</td>
                        <td className="px-4 py-2.5">${Number(r.cost || 0).toFixed(5)}</td>
                        <td className="px-4 py-2.5">{r.status || "200"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "billing" && (
            <div className="space-y-6">
              {/* Redeem Code */}
              <form onSubmit={handleRedeem} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h2 className="text-base font-semibold text-white">Redeem Gift / Activation Code</h2>
                <p className="mt-1 text-xs text-slate-400">Enter a code from the admin to top up your wallet or activate a plan.</p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    required
                    value={redeemCode}
                    onChange={(e) => setRedeemCode(e.target.value)}
                    placeholder="9R-XXXXXXXX"
                    className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 font-mono text-sm uppercase text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="rounded-xl bg-orange-500 px-5 py-2 text-sm font-semibold text-black hover:bg-orange-400"
                  >
                    Redeem
                  </button>
                </div>
              </form>

              {/* Plans */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(catalog.plans || []).filter((p) => p.id !== "free").map((p) => (
                  <div key={p.id} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div>
                      <div className="text-lg font-bold text-white">{p.name}</div>
                      <div className="mt-1 text-2xl font-bold text-orange-400">${p.priceMonthly}/mo</div>
                      <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
                        {p.features.map((f) => <li key={f}>• {f}</li>)}
                      </ul>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleBuyPlan(p.id)}
                      className="mt-4 w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-white hover:bg-orange-500 hover:text-black"
                    >
                      {plan.id === p.id ? "Extend 30d with Wallet" : `Activate with Wallet ($${p.priceMonthly})`}
                    </button>
                  </div>
                ))}
              </div>

              {/* Transactions */}
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 font-mono">
                    {(transactions || []).length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No transactions yet</td></tr>
                    ) : (
                      transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-2.5 text-slate-400">{new Date(t.createdAt).toLocaleString()}</td>
                          <td className="px-4 py-2.5">{t.type}</td>
                          <td className="px-4 py-2.5 font-sans">{t.description}</td>
                          <td className={`px-4 py-2.5 ${t.amount >= 0 ? "text-emerald-400" : "text-orange-400"}`}>
                            {t.amount >= 0 ? `+$${Number(t.amount).toFixed(2)}` : `-$${Math.abs(t.amount).toFixed(2)}`}
                          </td>
                          <td className="px-4 py-2.5">${Number(t.balanceAfter).toFixed(2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "settings" && (
            <form onSubmit={handleSaveSettings} className="max-w-lg space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="text-base font-semibold text-white">Account Settings</h2>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Email</label>
                <input type="text" disabled value={user.email} className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-500" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Current Password (only to change password)</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="rounded-xl bg-orange-500 px-5 py-2 text-sm font-semibold text-black hover:bg-orange-400"
              >
                Save Changes
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
