"use client";

import { useState } from "react";
import { Button, Input, Modal } from "@/shared/components";
import { DEFAULT_KEY_LIMITS, KEY_PLAN_PRESETS, validateKeyLimits } from "@/shared/utils/keyLimits";
import { translate } from "@/i18n/runtime";

function toLocalInput(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function addDaysLocal(days) {
  const d = new Date(Date.now() + days * 86400 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function KeyLimitsModal({ apiKey, onClose, onSaved }) {
  const initial = { ...DEFAULT_KEY_LIMITS, ...(apiKey.limits || {}) };
  const [plan, setPlan] = useState(initial.plan || "custom");
  const [shortWindowTokens, setShortWindowTokens] = useState(initial.shortWindowTokens?.toString() ?? "");
  const [shortWindowSec, setShortWindowSec] = useState(String(initial.shortWindowSec || 18000));
  const [dailyTokenLimit, setDailyTokenLimit] = useState(initial.dailyTokenLimit?.toString() ?? "");
  const [dailyRequestLimit, setDailyRequestLimit] = useState(initial.dailyRequestLimit?.toString() ?? "");
  const [tokenLimit, setTokenLimit] = useState(initial.tokenLimit?.toString() ?? "");
  const [tokenPeriod, setTokenPeriod] = useState(initial.tokenPeriod || "lifetime");
  const [expiresAt, setExpiresAt] = useState(toLocalInput(initial.expiresAt));
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");

  function applyPreset(presetKey) {
    const p = KEY_PLAN_PRESETS[presetKey];
    if (!p) return;
    setPlan(p.plan);
    setShortWindowTokens(p.shortWindowTokens?.toString() ?? "");
    setShortWindowSec(String(p.shortWindowSec || 18000));
    setDailyTokenLimit(p.dailyTokenLimit?.toString() ?? "");
    setDailyRequestLimit(p.dailyRequestLimit?.toString() ?? "");
    setTokenLimit(p.tokenLimit?.toString() ?? "");
    setTokenPeriod(p.tokenPeriod || "lifetime");
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const checked = validateKeyLimits({
      plan,
      shortWindowTokens: shortWindowTokens === "" ? null : Number(shortWindowTokens),
      shortWindowSec: Number(shortWindowSec) || 18000,
      dailyTokenLimit: dailyTokenLimit === "" ? null : Number(dailyTokenLimit),
      dailyRequestLimit: dailyRequestLimit === "" ? null : Number(dailyRequestLimit),
      tokenLimit: tokenLimit === "" ? null : Number(tokenLimit),
      tokenPeriod,
      expiresAt: expiresAt === toLocalInput(initial.expiresAt) ? initial.expiresAt : expiresAt || null,
      usageResetAt: initial.usageResetAt ?? null,
    });
    if (checked.error) {
      setError(checked.error);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/keys/${apiKey.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limits: checked.value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save limits");
      onSaved(data.key);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetUsage() {
    if (resetting || saving) return;
    setResetting(true);
    setError("");
    try {
      const response = await fetch(`/api/keys/${apiKey.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetUsage: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to reset usage");
      onSaved(data.key);
    } catch (e) {
      setError(e.message);
    } finally {
      setResetting(false);
    }
  }

  return (
    <Modal isOpen size="xl" title={`${translate("Plan & Quota for")} ${apiKey.name}`} onClose={() => { if (!saving && !resetting) onClose(); }}>
      <form onSubmit={save} className="flex flex-col gap-5">
        <div>
          <div className="mb-2 text-sm font-medium text-text-muted">Quick Plan Presets</div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {Object.entries(KEY_PLAN_PRESETS).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                  plan === key
                    ? "border-primary bg-primary/10 text-primary font-semibold"
                    : "border-border-subtle bg-black/5 text-text-muted hover:text-text-main dark:bg-white/5"
                }`}
              >
                <div>{preset.label}</div>
                <div className="mt-0.5 text-xs opacity-80">{preset.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Input
              id="api-key-short-tokens"
              type="number"
              label="Rolling Window Tokens"
              min="1"
              step="1"
              value={shortWindowTokens}
              onChange={(e) => setShortWindowTokens(e.target.value)}
              placeholder={translate("Unlimited")}
            />
            <select
              className="w-full rounded-[8px] border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-text-main"
              value={shortWindowSec}
              onChange={(e) => setShortWindowSec(e.target.value)}
              aria-label="Rolling window duration"
            >
              <option value="3600">1 hour window</option>
              <option value="18000">5 hour window</option>
              <option value="86400">24 hour rolling</option>
            </select>
          </div>

          <Input
            id="api-key-daily-requests"
            type="number"
            label="Daily Request Limit"
            min="1"
            step="1"
            value={dailyRequestLimit}
            onChange={(e) => setDailyRequestLimit(e.target.value)}
            placeholder={translate("Unlimited")}
            hint="Resets daily at 00:00 UTC"
          />

          <Input
            id="api-key-daily-tokens"
            type="number"
            label="Daily Token Limit"
            min="1"
            step="1"
            value={dailyTokenLimit}
            onChange={(e) => setDailyTokenLimit(e.target.value)}
            placeholder={translate("Unlimited")}
          />

          <div className="flex flex-col gap-1">
            <Input
              id="api-key-token-limit"
              type="number"
              label="Period Token Budget"
              min="1"
              step="1"
              value={tokenLimit}
              onChange={(e) => setTokenLimit(e.target.value)}
              placeholder={translate("Unlimited")}
            />
            <select
              className="w-full rounded-[8px] border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-text-main"
              value={tokenPeriod}
              onChange={(e) => setTokenPeriod(e.target.value)}
              aria-label="Budget period"
            >
              <option value="lifetime">Lifetime</option>
              <option value="monthly">Calendar month (UTC)</option>
              <option value="daily">Daily (UTC)</option>
            </select>
          </div>
        </div>

        <div>
          <Input
            id="api-key-expiry"
            type="datetime-local"
            label="Expires at"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              { label: "+7 days", days: 7 },
              { label: "+30 days", days: 30 },
              { label: "+90 days", days: 90 },
            ].map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setExpiresAt(addDaysLocal(p.days))}
                className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-text-muted hover:text-text-main"
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setExpiresAt("")}
              className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-text-muted hover:text-text-main"
            >
              Never
            </button>
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetUsage}
            disabled={saving || resetting}
          >
            {resetting ? "Resetting..." : "Reset Key Usage"}
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving || resetting}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || resetting}>
              {saving ? "Saving..." : "Save Plan & Limits"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
