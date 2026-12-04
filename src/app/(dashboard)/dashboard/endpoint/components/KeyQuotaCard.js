"use client";

import { useState } from "react";

function formatResetDuration(sec) {
  if (!sec || sec <= 0) return "now";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function formatCompactTokens(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

function QuotaBar({ label, valueText, pct, resetDuration }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const barColor =
    clamped >= 100 ? "bg-red-500" : clamped >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-text-main">{label}</span>
        <span className="font-mono text-text-muted">
          <span>{valueText}</span>
          {resetDuration ? (
            <>
              <span> · </span>
              <span>resets</span>
              <span> {resetDuration}</span>
            </>
          ) : null}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

const STATUS_BADGE = {
  active: { label: "Active", cls: "bg-emerald-500/15 text-emerald-500" },
  paused: { label: "Paused", cls: "bg-orange-500/15 text-orange-500" },
  expired: { label: "Expired", cls: "bg-red-500/15 text-red-500" },
  exhausted: { label: "Limit Reached", cls: "bg-red-500/15 text-red-500" },
};

export default function KeyQuotaCard({ apiKey, endpointUrl, onEditLimits }) {
  const [copiedCurl, setCopiedCurl] = useState(false);
  const quota = apiKey.quota;
  const statusKey = quota?.status || (apiKey.isActive === false ? "paused" : "active");
  const statusInfo = STATUS_BADGE[statusKey] || STATUS_BADGE.active;
  const planLabel = (quota?.plan || apiKey.limits?.plan || "custom").toUpperCase();

  const tokenWindows = quota?.token_windows || [];
  const dailyTokens = quota?.daily_tokens;
  const dailyRequests = quota?.daily_requests;
  const periodTokens = quota?.period_tokens;
  const totals = quota?.totals;

  const hasBars =
    tokenWindows.length > 0 ||
    dailyTokens?.limit_per_day != null ||
    dailyRequests?.limit_per_day != null ||
    periodTokens?.limit != null;

  const handleCopyUsageCurl = async () => {
    const origin = endpointUrl ? endpointUrl.replace(/\/v1\/?$/, "") : window.location.origin;
    const cmd = `curl "${origin}/v1/usage" -H "Authorization: Bearer ${apiKey.key}"`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    } catch {}
  };

  return (
    <div className="mt-3 rounded-xl border border-black/10 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${statusInfo.cls}`}>
            {statusInfo.label}
          </span>
          <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-semibold uppercase text-primary">
            {planLabel}
          </span>
          {totals && (
            <span className="text-sm text-text-muted">
              {totals.requests_total.toLocaleString()} req · {formatCompactTokens(totals.tokens_total)} tokens
            </span>
          )}
          {apiKey.limits?.expiresAt && (
            <span className="text-sm text-text-muted">
              <span>· </span>
              <span>Expires</span>
              <span> {new Date(apiKey.limits.expiresAt).toLocaleDateString()}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUsageCurl}
            className="rounded-lg border border-black/10 px-3 py-1.5 text-xs font-medium text-text-muted transition-colors hover:border-primary/40 hover:text-primary dark:border-white/10"
            title="Copy GET /v1/usage curl command"
          >
            {copiedCurl ? "Copied /v1/usage" : "Copy /v1/usage"}
          </button>
          <button
            type="button"
            className="rounded-lg bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/25"
            onClick={onEditLimits}
          >
            Plan &amp; Limits
          </button>
        </div>
      </div>

      {hasBars ? (
        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tokenWindows.map((tw) => (
            <QuotaBar
              key={tw.kind}
              label={
                <>
                  <span>{Math.round(tw.window_sec / 3600)}h</span>{" "}
                  <span>Window Tokens</span>
                </>
              }
              valueText={`${formatCompactTokens(tw.used_tokens)} / ${formatCompactTokens(tw.limit_tokens)}`}
              pct={tw.limit_tokens > 0 ? (tw.used_tokens / tw.limit_tokens) * 100 : 0}
              resetDuration={tw.resets_in_sec > 0 ? formatResetDuration(tw.resets_in_sec) : ""}
            />
          ))}

          {dailyTokens?.limit_per_day != null && (
            <QuotaBar
              label="Daily Tokens"
              valueText={`${formatCompactTokens(dailyTokens.used_today)} / ${formatCompactTokens(dailyTokens.limit_per_day)}`}
              pct={(dailyTokens.used_today / dailyTokens.limit_per_day) * 100}
              resetDuration={formatResetDuration(dailyTokens.resets_in_sec)}
            />
          )}

          {dailyRequests?.limit_per_day != null && (
            <QuotaBar
              label="Daily Requests"
              valueText={`${dailyRequests.used_today.toLocaleString()} / ${dailyRequests.limit_per_day.toLocaleString()}`}
              pct={(dailyRequests.used_today / dailyRequests.limit_per_day) * 100}
              resetDuration={formatResetDuration(dailyRequests.resets_in_sec)}
            />
          )}

          {periodTokens?.limit != null && (
            <QuotaBar
              label={
                <>
                  <span>Token Budget</span> ({periodTokens.period})
                </>
              }
              valueText={`${formatCompactTokens(periodTokens.used)} / ${formatCompactTokens(periodTokens.limit)}`}
              pct={(periodTokens.used / periodTokens.limit) * 100}
            />
          )}
        </div>
      ) : (
        <div className="mt-2.5 text-sm text-text-muted">
          <span>Unlimited quota</span>
          <span> · </span>
          {totals ? (
            <>
              <span>{totals.requests_today.toLocaleString()} req / {formatCompactTokens(dailyTokens?.used_today || 0)} </span>
              <span>tokens today</span>
            </>
          ) : (
            <span>0 today</span>
          )}
        </div>
      )}
    </div>
  );
}
