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

const NAV_GROUPS = [
  { label: "Workspace", items: [{ id: "overview", label: "Overview" }] },
  { label: "AI", items: [{ id: "models", label: "Model List" }] },
  {
    label: "API",
    items: [
      { id: "keys", label: "API Keys" },
      { id: "logs", label: "Usage & Logs" },
    ],
  },
  { label: "Billing", items: [{ id: "billing", label: "Billing & Plans" }] },
  { label: "Account", items: [{ id: "settings", label: "Settings" }] },
];

const FLAT_NAV = NAV_GROUPS.reduce((acc, g) => acc.concat(g.items), []);

const INPUT_CLS =
  "w-full rounded-lg border border-[#2c3035] bg-[#0f1113] px-3 py-2 text-sm text-[#e0e4e8] placeholder:text-[#8a9299]/70 outline-none transition focus:border-[#22c55e]/60 focus:ring-1 focus:ring-[#22c55e]/20";

const BTN_PRIMARY =
  "rounded-lg bg-[#22c55e] px-4 py-2 text-sm font-semibold text-[#04130a] transition hover:bg-[#4ade80] disabled:cursor-not-allowed disabled:opacity-60";

const BTN_GHOST =
  "rounded-lg border border-[#2c3035] bg-[#16181b] px-3 py-2 text-sm font-medium text-[#e0e4e8] transition hover:border-[#3a4046] hover:bg-[#252829]";

function Kpi({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-[#252829] bg-[#16181b] p-4">
      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#8a9299]">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight text-[#e0e4e8]">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-[#8a9299]">{hint}</div> : null}
    </div>
  );
}

function LogRows({ rows, compact }) {
  const list = compact ? rows.slice(0, 6) : rows;
  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-[#252829] text-[10px] uppercase tracking-[0.12em] text-[#8a9299]">
        <tr>
          <th className="px-3 py-2.5 font-medium">Time</th>
          <th className="px-3 py-2.5 font-medium">Model</th>
          <th className="px-3 py-2.5 font-medium">Tokens</th>
          <th className="px-3 py-2.5 font-medium">Cost</th>
          <th className="px-3 py-2.5 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {list.length === 0 ? (
          <tr>
            <td colSpan={5} className="px-3 py-8 text-center text-[#8a9299]">
              No requests yet
            </td>
          </tr>
        ) : (
          list.map((r) => (
            <tr key={r.id} className="border-b border-[#222528] last:border-0 hover:bg-[#222528]/60">
              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#8a9299]">
                {new Date(r.timestamp).toLocaleString()}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#e0e4e8]">
                {r.provider}/{r.model}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#c6cdc8]">
                {(Number(r.promptTokens || 0) + Number(r.completionTokens || 0)).toLocaleString()}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-[#c6cdc8]">
                ${Number(r.cost || 0).toFixed(5)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                <span className="rounded bg-[#22c55e]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#22c55e]">
                  {r.status || "200"}
                </span>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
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
      .then((c) => {
        if (c) setCatalog(c);
      })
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
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#08090f] text-sm text-[#8a9299]">
        Loading portal...
      </div>
    );
  }

  const { user, plan, windows, daily_free_tokens, totals_30d, keys, recent_logs, transactions } = data;
  const firstKey = keys?.[0]?.key || "YOUR_API_KEY";
  const wallet = Number(user.walletBalance || 0);
  const freeUsed = Number(daily_free_tokens.used_today || 0);
  const freeLimit = Number(daily_free_tokens.limit_per_day || 1);
  const freePct = Math.min(100, (freeUsed / (freeLimit || 1)) * 100);
  const planExpiry = user.planExpiresAt
    ? `expires ${new Date(user.planExpiresAt).toLocaleDateString()}`
    : "free base tier";

  const previewKey = keys?.[0]
    ? `${keys[0].key.slice(0, 10)}\u2022\u2022\u2022\u2022${keys[0].key.slice(-4)}`
    : "no keys yet";

  return (
    <div className="min-h-screen bg-[#08090f] text-[#e0e4e8]">
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#22262a] bg-[#131516] px-3 sm:px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#22c55e] text-[11px] font-bold tracking-tight text-[#04130a]">
            9R
          </span>
          <span className="truncate text-[13px] font-semibold tracking-tight text-[#e0e4e8]">
            9Router <span className="font-normal text-[#8a9299]">Dashboard</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("billing")}
            className="flex items-center gap-1.5 rounded-full border border-[#2c3035] bg-[#1c1e20] px-3 py-1.5 font-mono text-[11px] text-[#e0e4e8] transition hover:border-[#22c55e]/40 hover:bg-[#252829]"
          >
            ${wallet.toFixed(2)}
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#22c55e]/15 text-[10px] font-bold leading-none text-[#22c55e]">
              +
            </span>
          </button>

          <span className="hidden items-center gap-1.5 rounded-full border border-[#22c55e]/25 bg-[#22c55e]/10 px-2.5 py-1 text-[10px] font-medium text-[#22c55e] sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
            API Online
          </span>

          <span className="hidden max-w-[180px] truncate text-[11px] text-[#8a9299] lg:inline">{user.email}</span>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-[#2c3035] px-2.5 py-1.5 text-[11px] font-medium text-[#c6cdc8] transition hover:border-[#3a4046] hover:bg-[#252829] hover:text-[#e0e4e8]"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 flex-col border-r border-[#22262a] bg-[#131516] px-3 py-4 md:flex">
          <nav className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6b7378]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                          active
                            ? "bg-[#22c55e]/12 font-semibold text-[#22c55e]"
                            : "text-[#8a9299] hover:bg-[#252829] hover:text-[#e0e4e8]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            active ? "bg-[#22c55e]" : "bg-[#4a5259]"
                          }`}
                        />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-auto rounded-xl border border-[#22c55e]/25 bg-[#22c55e]/[0.06] p-3.5">
            <div className="text-[12px] font-semibold text-[#e0e4e8]">Upgrade for higher limits</div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#8a9299]">
              {plan.name} plan &middot; {planExpiry}
            </p>
            <button
              type="button"
              onClick={() => setTab("billing")}
              className="mt-2.5 w-full rounded-lg bg-[#22c55e] py-1.5 text-[11px] font-semibold text-[#04130a] transition hover:bg-[#4ade80]"
            >
              View plans &rarr;
            </button>
          </div>
        </aside>

        {/* Main viewport */}
        <div className="min-w-0 flex-1 p-2.5">
          <main className="min-h-[calc(100vh-4.75rem)] rounded-xl border border-[#2c3035] bg-[#1c1e20] p-4 sm:p-6">
            {/* Mobile nav */}
            <div className="mb-4 flex gap-1 overflow-x-auto pb-1 md:hidden">
              {FLAT_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] transition ${
                    tab === item.id
                      ? "bg-[#22c55e]/12 font-semibold text-[#22c55e]"
                      : "bg-[#16181b] text-[#8a9299] hover:bg-[#252829] hover:text-[#e0e4e8]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {msg.text && (
              <div
                className={`mb-4 rounded-lg border px-3.5 py-2.5 text-[13px] ${
                  msg.type === "err"
                    ? "border-red-500/30 bg-red-500/10 text-red-300"
                    : "border-[#22c55e]/30 bg-[#22c55e]/10 text-[#4ade80]"
                }`}
              >
                {msg.text}
              </div>
            )}

            {tab === "overview" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">Overview</h1>
                    <p className="text-[12px] text-[#8a9299]">
                      {plan.name} plan &middot; {planExpiry}
                    </p>
                  </div>
                  <button type="button" onClick={() => setTab("keys")} className={BTN_GHOST}>
                    Create API key
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Kpi label="Wallet balance" value={`$${wallet.toFixed(2)}`} hint="Available credit" />
                  <Kpi label="Spend \u00b7 30d" value={`$${Number(totals_30d.spend_usd || 0).toFixed(2)}`} hint="Rolling month" />
                  <Kpi
                    label="Requests \u00b7 30d"
                    value={Number(totals_30d.requests || 0).toLocaleString()}
                    hint={`${fmtTokens(totals_30d.tokens)} tokens`}
                  />
                  <Kpi
                    label="Avg spend / day"
                    value={`$${Number(totals_30d.avg_spend_per_day_7d || 0).toFixed(2)}`}
                    hint="Last 7 days"
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                  {/* Usage allowance */}
                  <section className="rounded-xl border border-[#252829] bg-[#16181b] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-[#e0e4e8]">Usage allowance</h2>
                        <p className="mt-0.5 text-[12px] text-[#8a9299]">
                          Rolling 5h, 7d and 30d budgets plus daily free-model quota
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleWalletOverage(!user.useWalletAfterLimits)}
                        className="flex items-center gap-2 text-[11px] text-[#8a9299] transition hover:text-[#e0e4e8]"
                      >
                        <span
                          className={`flex h-5 w-9 items-center rounded-full border transition ${
                            user.useWalletAfterLimits
                              ? "justify-end border-[#22c55e]/50 bg-[#22c55e]/30"
                              : "justify-start border-[#2c3035] bg-[#222528]"
                          }`}
                        >
                          <span
                            className={`mx-0.5 h-4 w-4 rounded-full transition ${
                              user.useWalletAfterLimits ? "bg-[#22c55e]" : "bg-[#5c646b]"
                            }`}
                          />
                        </span>
                        Use wallet balance after limits
                      </button>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {(windows || [])
                        .filter((w) => w.limit_usd > 0)
                        .map((w) => {
                          const pct = Math.min(100, (Number(w.used_usd || 0) / Number(w.limit_usd || 1)) * 100);
                          return (
                            <div key={w.kind}>
                              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                                <span className="font-medium text-[#e0e4e8]">{w.label}</span>
                                <span className="font-mono text-[#8a9299]">
                                  ${Number(w.used_usd || 0).toFixed(2)} / ${Number(w.limit_usd || 0).toFixed(2)}
                                  {w.resets_in_sec > 0 ? ` \u00b7 ${fmtReset(w.resets_in_sec)}` : ""}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#222528]">
                                <div
                                  className="h-full rounded-full bg-[#22c55e] transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}

                      <div>
                        <div className="flex items-baseline justify-between gap-2 text-[11px]">
                          <span className="font-medium text-[#e0e4e8]">Daily free tokens</span>
                          <span className="font-mono text-[#8a9299]">
                            {fmtTokens(freeUsed)} / {fmtTokens(freeLimit)} &middot; {fmtReset(daily_free_tokens.resets_in_sec)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#222528]">
                          <div
                            className="h-full rounded-full bg-[#22c55e] transition-all"
                            style={{ width: `${freePct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {(!windows || windows.filter((w) => w.limit_usd > 0).length === 0) && (
                      <p className="mt-4 rounded-lg border border-dashed border-[#2c3035] px-3 py-2.5 text-[11px] text-[#8a9299]">
                        Free tier has no rolling plan budgets &mdash; you are limited by the daily free quota and wallet
                        balance.
                      </p>
                    )}
                  </section>

                  {/* Upgrade promo */}
                  <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#4ade80] via-[#22c55e] to-[#15803d] p-5 text-[#04130a]">
                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#04130a]/60">
                      Current &middot; {plan.name}
                    </div>
                    <h2 className="mt-2 text-lg font-bold tracking-tight">Upgrade to Pro</h2>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#04130a]/70">
                      Higher rolling limits, priority routing and every frontier model on one key.
                    </p>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab("billing")}
                        className="rounded-lg bg-[#04130a] px-3.5 py-2 text-[12px] font-semibold text-[#4ade80] transition hover:bg-[#0b1f12]"
                      >
                        View plans &rarr;
                      </button>
                      <span className="font-mono text-[11px] text-[#04130a]/60">from $5/mo</span>
                    </div>
                  </section>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                  {/* Recent requests */}
                  <section className="overflow-hidden rounded-xl border border-[#252829] bg-[#16181b]">
                    <div className="flex items-center justify-between border-b border-[#252829] px-4 py-3">
                      <h2 className="text-sm font-semibold text-[#e0e4e8]">Recent requests</h2>
                      <button
                        type="button"
                        onClick={() => setTab("logs")}
                        className="text-[11px] font-medium text-[#22c55e] transition hover:text-[#4ade80]"
                      >
                        View all &rarr;
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <LogRows rows={recent_logs || []} compact />
                    </div>
                  </section>

                  <div className="space-y-4">
                    {/* API key preview */}
                    <section className="rounded-xl border border-[#252829] bg-[#16181b] p-4">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
                          Default API key
                        </div>
                        <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                      </div>
                      <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#2c3035] bg-[#0f1113] px-2.5 py-2">
                        <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#c6cdc8]">
                          {previewKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => keys?.[0] && navigator.clipboard?.writeText(keys[0].key)}
                          className="shrink-0 rounded border border-[#2c3035] px-1.5 py-0.5 text-[10px] text-[#8a9299] transition hover:border-[#22c55e]/40 hover:text-[#22c55e]"
                        >
                          Copy
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab("keys")}
                        className="mt-3 w-full rounded-lg border border-[#2c3035] bg-[#222528] py-1.5 text-[11px] font-medium text-[#e0e4e8] transition hover:bg-[#252829]"
                      >
                        Manage keys
                      </button>
                    </section>

                    {/* Quick start */}
                    <section className="rounded-xl border border-[#252829] bg-[#16181b] p-4">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
                        Quick start
                      </div>
                      <pre className="mt-2.5 overflow-x-auto rounded-lg border border-[#2c3035] bg-[#0f1113] p-3 font-mono text-[10.5px] leading-relaxed text-[#c6cdc8]">
{`curl ${origin}/v1/chat/completions \\
  -H "Authorization: Bearer ${firstKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"openai/gpt-5","messages":[{"role":"user","content":"Hi"}]}'`}
                      </pre>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {tab === "keys" && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">API Keys</h1>
                  <p className="text-[12px] text-[#8a9299]">Issue, pause and revoke keys for your clients.</p>
                </div>

                <form
                  onSubmit={handleCreateKey}
                  className="flex flex-wrap gap-2 rounded-xl border border-[#252829] bg-[#16181b] p-4"
                >
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Key name (e.g. Claude Code)"
                    className={`${INPUT_CLS} min-w-[200px] flex-1`}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newKeyCap}
                    onChange={(e) => setNewKeyCap(e.target.value)}
                    placeholder="Monthly cap $ (optional)"
                    className={`${INPUT_CLS} w-48`}
                  />
                  <button type="submit" disabled={busyAction} className={BTN_PRIMARY}>
                    Create new key
                  </button>
                </form>

                <div className="overflow-x-auto rounded-xl border border-[#252829] bg-[#16181b]">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#252829] text-[10px] uppercase tracking-[0.12em] text-[#8a9299]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Name</th>
                        <th className="px-4 py-3 font-medium">Key</th>
                        <th className="px-4 py-3 font-medium">30d Spend / Cap</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(keys || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-[#8a9299]">
                            No API keys yet
                          </td>
                        </tr>
                      ) : (
                        (keys || []).map((k) => (
                          <tr key={k.id} className="border-b border-[#222528] last:border-0 hover:bg-[#222528]/60">
                            <td className="whitespace-nowrap px-4 py-3 text-[13px] font-medium text-[#e0e4e8]">
                              {k.name}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#8a9299]">
                              {visibleKeys[k.id] ? k.key : `${k.key.slice(0, 10)}\u2022\u2022\u2022\u2022${k.key.slice(-4)}`}
                              <button
                                type="button"
                                onClick={() => setVisibleKeys((p) => ({ ...p, [k.id]: !p[k.id] }))}
                                className="ml-2 text-[#22c55e] transition hover:text-[#4ade80]"
                              >
                                {visibleKeys[k.id] ? "Hide" : "Show"}
                              </button>
                              <button
                                type="button"
                                onClick={() => navigator.clipboard?.writeText(k.key)}
                                className="ml-2 text-[#8a9299] transition hover:text-[#e0e4e8]"
                              >
                                Copy
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#c6cdc8]">
                              ${Number(k.spend_30d || 0).toFixed(3)} /{" "}
                              {k.limits?.monthlySpendUsd ? `$${k.limits.monthlySpendUsd}` : "No cap"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                                  k.isActive
                                    ? "bg-[#22c55e]/10 text-[#22c55e]"
                                    : "bg-red-500/10 text-red-400"
                                }`}
                              >
                                {k.isActive ? "Active" : "Paused"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right text-[12px]">
                              <button
                                type="button"
                                onClick={() => handleToggleKey(k.id, !k.isActive)}
                                className="mr-3 text-[#8a9299] transition hover:text-[#e0e4e8]"
                              >
                                {k.isActive ? "Pause" : "Resume"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKey(k.id)}
                                className="text-red-400 transition hover:text-red-300"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "models" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">Model List</h1>
                    <p className="text-[12px] text-[#8a9299]">
                      {catalog.models?.length || 0} models available on your key
                    </p>
                  </div>
                  <Link
                    href="/models"
                    className="text-[12px] font-medium text-[#22c55e] transition hover:text-[#4ade80]"
                  >
                    Public catalog &rarr;
                  </Link>
                </div>

                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models..."
                  className={INPUT_CLS}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(catalog.models || [])
                    .filter((m) => !modelSearch.trim() || m.id.toLowerCase().includes(modelSearch.toLowerCase()))
                    .map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#252829] bg-[#16181b] p-4 transition hover:border-[#2c3035] hover:bg-[#222528]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#22c55e]">
                            {m.provider}
                          </span>
                          {m.isFree ? (
                            <span className="rounded bg-[#22c55e]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#22c55e]">
                              FREE
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 truncate text-[13px] font-semibold text-[#e0e4e8]">{m.id}</div>
                        <div className="mt-2 font-mono text-[11px] text-[#8a9299]">
                          {m.isFree
                            ? "Daily quota"
                            : `$${m.inputUsdPer1M} in / $${m.outputUsdPer1M} out per 1M`}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {tab === "logs" && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">Usage &amp; Logs</h1>
                  <p className="text-[12px] text-[#8a9299]">Every request routed through your keys.</p>
                </div>
                <div className="overflow-x-auto rounded-xl border border-[#252829] bg-[#16181b]">
                  <LogRows rows={recent_logs || []} />
                </div>
              </div>
            )}

            {tab === "billing" && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">Billing &amp; Plans</h1>
                  <p className="text-[12px] text-[#8a9299]">Wallet balance is used for plan activation and overage.</p>
                </div>

                <form onSubmit={handleRedeem} className="rounded-xl border border-[#252829] bg-[#16181b] p-5">
                  <h2 className="text-sm font-semibold text-[#e0e4e8]">Redeem gift / activation code</h2>
                  <p className="mt-1 text-[12px] text-[#8a9299]">
                    Enter a code from the admin to top up your wallet or activate a plan.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={redeemCode}
                      onChange={(e) => setRedeemCode(e.target.value)}
                      placeholder="9R-XXXXXXXX"
                      className={`${INPUT_CLS} min-w-[200px] flex-1 font-mono uppercase`}
                    />
                    <button type="submit" disabled={busyAction} className={BTN_PRIMARY}>
                      Redeem
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(catalog.plans || [])
                    .filter((p) => p.id !== "free")
                    .map((p) => {
                      const isCurrent = plan.id === p.id;
                      return (
                        <div
                          key={p.id}
                          className={`flex flex-col justify-between rounded-xl border p-4 ${
                            isCurrent
                              ? "border-[#22c55e]/40 bg-[#22c55e]/[0.06]"
                              : "border-[#252829] bg-[#16181b]"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-[13px] font-semibold text-[#e0e4e8]">{p.name}</span>
                              {isCurrent ? (
                                <span className="rounded bg-[#22c55e]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#22c55e]">
                                  CURRENT
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1.5 text-xl font-semibold tracking-tight text-[#22c55e]">
                              ${p.priceMonthly}
                              <span className="text-[11px] font-normal text-[#8a9299]">/mo</span>
                            </div>
                            <ul className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-[#8a9299]">
                              {(p.features || []).map((f) => (
                                <li key={f} className="flex gap-1.5">
                                  <span className="text-[#22c55e]">&bull;</span>
                                  <span>{f}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleBuyPlan(p.id)}
                            className={`mt-4 w-full rounded-lg py-2 text-[11px] font-semibold transition ${
                              isCurrent
                                ? "border border-[#22c55e]/40 bg-transparent text-[#22c55e] hover:bg-[#22c55e]/10"
                                : "bg-[#22c55e] text-[#04130a] hover:bg-[#4ade80]"
                            }`}
                          >
                            {isCurrent ? "Extend 30d with wallet" : `Activate with wallet ($${p.priceMonthly})`}
                          </button>
                        </div>
                      );
                    })}
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#252829] bg-[#16181b]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#252829] text-[10px] uppercase tracking-[0.12em] text-[#8a9299]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Time</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Description</th>
                        <th className="px-4 py-3 font-medium">Amount</th>
                        <th className="px-4 py-3 font-medium">Balance after</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(transactions || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-[#8a9299]">
                            No transactions yet
                          </td>
                        </tr>
                      ) : (
                        transactions.map((t) => (
                          <tr key={t.id} className="border-b border-[#222528] last:border-0 hover:bg-[#222528]/60">
                            <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#8a9299]">
                              {new Date(t.createdAt).toLocaleString()}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5">
                              <span className="rounded bg-[#222528] px-1.5 py-0.5 font-mono text-[10px] text-[#c6cdc8]">
                                {t.type}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[#e0e4e8]">{t.description}</td>
                            <td
                              className={`whitespace-nowrap px-4 py-2.5 font-mono text-[11px] ${
                                t.amount >= 0 ? "text-[#22c55e]" : "text-red-400"
                              }`}
                            >
                              {t.amount >= 0
                                ? `+$${Number(t.amount).toFixed(2)}`
                                : `-$${Math.abs(t.amount).toFixed(2)}`}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#c6cdc8]">
                              ${Number(t.balanceAfter).toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "settings" && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-[#e0e4e8]">Settings</h1>
                  <p className="text-[12px] text-[#8a9299]">Profile and credential management.</p>
                </div>

                <form
                  onSubmit={handleSaveSettings}
                  className="max-w-lg space-y-4 rounded-xl border border-[#252829] bg-[#16181b] p-5"
                >
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[#8a9299]">Email</label>
                    <input
                      type="text"
                      disabled
                      value={user.email}
                      className="w-full rounded-lg border border-[#2c3035] bg-[#0f1113] px-3 py-2 text-sm text-[#6b7378]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[#8a9299]">Display name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-[#2c3035] bg-[#1c1e20] px-3 py-2 text-sm text-[#e0e4e8] focus:border-[#22c55e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[#8a9299]">
                      Current password (only to change password)
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#2c3035] bg-[#1c1e20] px-3 py-2 text-sm text-[#e0e4e8] focus:border-[#22c55e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-[#8a9299]">New password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#2c3035] bg-[#1c1e20] px-3 py-2 text-sm text-[#e0e4e8] focus:border-[#22c55e] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="rounded-lg bg-[#22c55e] px-4 py-2 text-[13px] font-semibold text-[#04130a] transition hover:bg-[#4ade80] disabled:opacity-50"
                  >
                    {busyAction ? "Saving..." : "Save changes"}
                  </button>
                </form>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
