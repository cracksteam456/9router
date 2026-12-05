"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, Input } from "@/shared/components";

export default function PortalAdminPage() {
  const [users, setUsers] = useState([]);
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  // Redeem generator state
  const [kind, setKind] = useState("wallet");
  const [amount, setAmount] = useState("5");
  const [plan, setPlan] = useState("pro");
  const [durationDays, setDurationDays] = useState("30");
  const [maxUses, setMaxUses] = useState("1");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/portal", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setCodes(data.redeemCodes || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function postAdmin(payload) {
    const res = await fetch("/api/admin/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Action failed");
    await load();
    return data;
  }

  async function handleCreateCode(e) {
    e.preventDefault();
    try {
      const res = await postAdmin({
        action: "create-redeem",
        kind,
        amount: Number(amount),
        plan,
        durationDays: Number(durationDays),
        maxUses: Number(maxUses),
      });
      setMsg(`Created code: ${res.redeemCode.code}`);
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Portal Users &amp; Redeem Codes</h1>
        <p className="mt-1 text-sm text-text-muted">
          Manage registered customer accounts, wallet balances, plans, and activation codes.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary">
          {msg}
        </div>
      )}

      {/* Generate Redeem Code */}
      <Card>
        <h2 className="mb-3 text-base font-semibold">Create Redeem Code</h2>
        <form onSubmit={handleCreateCode} className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
          <div>
            <label className="mb-1 block text-xs text-text-muted">Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-surface-2 px-3 py-2 text-sm"
            >
              <option value="wallet">Wallet Credit ($)</option>
              <option value="plan">Plan Activation</option>
            </select>
          </div>
          {kind === "wallet" ? (
            <Input label="Credit ($)" type="number" step="0.5" min="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} />
          ) : (
            <div>
              <label className="mb-1 block text-xs text-text-muted">Plan</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                className="w-full rounded-lg border border-border-subtle bg-surface-2 px-3 py-2 text-sm"
              >
                <option value="pro">Pro ($5/mo)</option>
                <option value="max">Max ($20/mo)</option>
                <option value="ultra">Ultra ($100/mo)</option>
                <option value="power">Power ($200/mo)</option>
              </select>
            </div>
          )}
          <Input label="Days (for plan)" type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />
          <Input label="Max Uses" type="number" min="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          <Button type="submit">Generate Code</Button>
        </form>

        {codes.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-text-muted">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Reward</th>
                  <th className="py-2 pr-3">Uses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50 font-mono">
                {codes.map((c) => (
                  <tr key={c.code}>
                    <td className="py-2 pr-3 font-semibold text-primary">{c.code}</td>
                    <td className="py-2 pr-3">
                      {c.kind === "plan" ? `${c.plan?.toUpperCase()} (${c.durationDays}d)` : `$${Number(c.amount).toFixed(2)} Wallet`}
                    </td>
                    <td className="py-2 pr-3">{c.usedCount} / {c.maxUses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Users Table */}
      <Card>
        <h2 className="mb-3 text-base font-semibold">Registered Users ({users.length})</h2>
        {loading ? (
          <p className="text-sm text-text-muted">Loading...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-text-muted">No users registered at /portal/register yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-text-muted">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Wallet</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-text-main">{u.name}</div>
                      <div className="font-mono text-text-muted">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-semibold">{u.plan}</td>
                    <td className="py-2.5 pr-3 font-mono">${Number(u.walletBalance || 0).toFixed(2)}</td>
                    <td className="py-2.5 pr-3">{u.isActive ? "Active" : "Suspended"}</td>
                    <td className="py-2.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => postAdmin({ action: "adjust-wallet", userId: u.id, amount: 5 })}>+$5</Button>
                        <Button size="sm" variant="secondary" onClick={() => postAdmin({ action: "adjust-wallet", userId: u.id, amount: 20 })}>+$20</Button>
                        <Button size="sm" variant="secondary" onClick={() => postAdmin({ action: "set-plan", userId: u.id, plan: "pro", durationDays: 30 })}>Set Pro</Button>
                        <Button size="sm" variant="ghost" onClick={() => postAdmin({ action: "toggle-user", userId: u.id, isActive: !u.isActive })}>
                          {u.isActive ? "Suspend" : "Activate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
