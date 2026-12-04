"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, CardSkeleton } from "@/shared/components";
import { useNotificationStore } from "@/store/notificationStore";

const PRESET_SIZES = [8, 16, 32, 50, 100];

const PHASE_META = {
  ready: { label: "Ready", variant: "success", dot: "bg-emerald-500" },
  cooldown: { label: "Cooldown (429)", variant: "warning", dot: "bg-orange-500" },
  waiting_streams: { label: "Waiting Streams", variant: "warning", dot: "bg-amber-500 animate-pulse" },
  queued_refresh: { label: "Queued Refresh", variant: "warning", dot: "bg-amber-500" },
  enrolling: { label: "Renewing Key", variant: "warning", dot: "bg-amber-500 animate-pulse" },
  queued_register: { label: "Queued Register", variant: "default", dot: "bg-slate-400" },
  registering: { label: "Registering", variant: "warning", dot: "bg-amber-500 animate-pulse" },
  cf_backoff: { label: "CF Rate-Limit Wait", variant: "warning", dot: "bg-orange-500 animate-pulse" },
  starting: { label: "Starting Proxy", variant: "default", dot: "bg-sky-500 animate-pulse" },
  probing: { label: "Probing IP", variant: "default", dot: "bg-sky-500 animate-pulse" },
  initializing: { label: "Initializing", variant: "default", dot: "bg-slate-400" },
  offline: { label: "Offline", variant: "error", dot: "bg-red-500" },
};

function getSlotMeta(slot) {
  const phase = slot.phase || (slot.reEnrolling ? "enrolling" : !slot.healthy ? "offline" : slot.rateLimited ? "cooldown" : "ready");
  const base = PHASE_META[phase] || PHASE_META.offline;
  let label = base.label;
  if (phase === "cooldown" && slot.cooldownRemainingSec > 0) {
    label = `Cooldown (${slot.cooldownRemainingSec}s)`;
  } else if (phase === "waiting_streams" && slot.inFlight > 0) {
    label = `Wait Streams (${slot.inFlight})`;
  } else if ((phase === "queued_refresh" || phase === "queued_register") && slot.queuePosition) {
    label = `${base.label} (#${slot.queuePosition})`;
  }
  return { ...base, phase, label };
}

function formatTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString();
}

function getEventBadgeVariant(type) {
  if (type === "IP_CHANGED" || type === "STARTUP") return "success";
  if (type === "ROTATE" || type === "REFRESH") return "warning";
  if (type === "WARN" || type === "ERROR" || type === "HEALTH_FAIL") return "error";
  if (type === "SCALE") return "primary";
  return "default";
}

export default function WarpPoolPage() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [probingAll, setProbingAll] = useState(false);
  const [applyingSize, setApplyingSize] = useState(false);
  const [startingPool, setStartingPool] = useState(false);
  const [refreshingSlots, setRefreshingSlots] = useState({});
  const [desiredSize, setDesiredSize] = useState("");
  const [sizeDirty, setSizeDirty] = useState(false);
  const [filter, setFilter] = useState("all");
  const [compact, setCompact] = useState(null);
  const notify = useNotificationStore();

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/warp-pool", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        if (!sizeDirty && data?.targetPoolSize) {
          setDesiredSize(String(data.targetPoolSize));
        }
      }
    } catch (err) {
      console.error("Failed to fetch WARP pool status:", err);
    } finally {
      setLoading(false);
    }
  }, [sizeDirty]);

  const isBusy = Boolean(
    status?.scaling ||
    (status?.cfQueueLength || 0) > 0 ||
    (status?.slots || []).some((s) => s.reEnrolling || s.pendingRefresh || s.rateLimited || s.inFlight > 0)
  );

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, isBusy ? 2000 : 5000);
    return () => clearInterval(timer);
  }, [fetchStatus, isBusy]);

  const postAction = async (payload) => {
    const res = await fetch("/api/warp-pool", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Request failed");
    }
    if (data.status) setStatus(data.status);
    return data;
  };

  const handleStartPool = async () => {
    setStartingPool(true);
    try {
      await postAction({ action: "init" });
      notify.success("Starting native WARP pool...");
    } catch (err) {
      notify.error(err.message);
    } finally {
      setStartingPool(false);
    }
  };

  const handleRotate = async () => {
    setRotating(true);
    try {
      const data = await postAction({ action: "rotate" });
      notify.success(`Switched active tunnel to Slot #${data.status?.activeSlot?.slot || "?"}`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setRotating(false);
    }
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    try {
      await postAction({ action: "refresh-all" });
      notify.success("Queued all slots for IP refresh");
    } catch (err) {
      notify.error(err.message);
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleProbeAll = async () => {
    setProbingAll(true);
    try {
      await postAction({ action: "probe-all" });
      notify.success("Running live health check across all idle slots...");
    } catch (err) {
      notify.error(err.message);
    } finally {
      setProbingAll(false);
    }
  };

  const handleRefreshSlot = async (slotNum, forceNew = false) => {
    setRefreshingSlots((prev) => ({ ...prev, [slotNum]: true }));
    try {
      await postAction({ action: "refresh-slot", slot: slotNum, forceNew });
      notify.success(`Queued Slot #${slotNum} for ${forceNew ? "new registration" : "IP refresh"}`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setRefreshingSlots((prev) => ({ ...prev, [slotNum]: false }));
    }
  };

  const handleApplySize = async (overrideSize) => {
    const val = Math.floor(Number(overrideSize ?? desiredSize));
    if (!Number.isFinite(val) || val < 1 || val > 200) {
      notify.error("Slot count must be between 1 and 200");
      return;
    }
    setApplyingSize(true);
    try {
      await postAction({ action: "set-size", poolSize: val });
      setDesiredSize(String(val));
      setSizeDirty(false);
      notify.success(`WARP pool target set to ${val} slots (scaling live in background)`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setApplyingSize(false);
    }
  };

  const slots = status?.slots || [];
  const targetPoolSize = status?.targetPoolSize || slots.length || 8;
  const readyCount = slots.filter((s) => s.healthy && !s.rateLimited && !s.reEnrolling).length;
  const refreshingCount = slots.filter(
    (s) => s.reEnrolling || ["queued_refresh", "enrolling", "queued_register", "registering", "cf_backoff", "starting", "probing"].includes(s.phase)
  ).length;
  const cooldownCount = slots.filter((s) => s.rateLimited && !s.reEnrolling).length;
  const waitingStreamsCount = slots.filter((s) => s.pendingRefresh && s.inFlight > 0).length;
  const offlineCount = slots.filter((s) => !s.healthy && !s.reEnrolling && !["queued_register", "registering", "starting", "probing"].includes(s.phase)).length;
  const activeStreamsTotal = slots.reduce((sum, s) => sum + (s.inFlight || 0), 0);

  const isCompact = compact !== null ? compact : slots.length > 24;

  const filteredSlots = useMemo(() => {
    return slots.filter((s) => {
      if (filter === "ready") return s.healthy && !s.rateLimited && !s.reEnrolling;
      if (filter === "refreshing") {
        return s.reEnrolling || ["queued_refresh", "enrolling", "queued_register", "registering", "cf_backoff", "starting", "probing"].includes(s.phase);
      }
      if (filter === "cooldown") return s.rateLimited && !s.reEnrolling;
      if (filter === "waiting") return s.pendingRefresh && s.inFlight > 0;
      if (filter === "offline") return !s.healthy && !s.reEnrolling;
      return true;
    });
  }, [slots, filter]);

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-1 sm:gap-6 sm:px-0">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-1 sm:gap-6 sm:px-0">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold sm:text-2xl">WARP Pool</h1>
            <Badge variant={status?.scaling ? "warning" : status?.initialized ? "success" : "default"}>
              {status?.scaling
                ? `Scaling (${slots.filter((s) => s.healthy).length}/${targetPoolSize})`
                : status?.initialized
                ? "Active"
                : status?.enabled
                ? "Standby"
                : "Disabled"}
            </Badge>
            {activeStreamsTotal > 0 && (
              <Badge variant="primary" size="sm">
                {activeStreamsTotal} active stream{activeStreamsTotal > 1 ? "s" : ""}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-text-muted">
            Standalone Cloudflare WARP pool (usque MASQUE HTTP/2, IPv6-per-slot) with custom slot capacity, rolling 20s health checks, and automatic 429 recovery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!status?.initialized && status?.enabled && (
            <Button
              size="sm"
              variant="primary"
              icon="play_arrow"
              onClick={handleStartPool}
              loading={startingPool}
            >
              Start Pool
            </Button>
          )}
          <Button
            size="sm"
            variant="primary"
            icon="sync"
            onClick={handleRotate}
            loading={rotating}
            disabled={!status?.enabled}
          >
            Rotate IP Now
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon="health_and_safety"
            onClick={handleProbeAll}
            loading={probingAll}
            disabled={!status?.enabled}
          >
            Check Health
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon="autorenew"
            onClick={handleRefreshAll}
            loading={refreshingAll}
            disabled={!status?.enabled}
          >
            Refresh All Slots
          </Button>
          <Button size="sm" variant="ghost" icon="refresh" onClick={fetchStatus}>
            Reload
          </Button>
        </div>
      </div>

      {/* Missing binary hint */}
      {status && !status.usqueBin && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[22px] text-amber-500">warning</span>
            <div className="text-sm">
              <div className="font-medium text-text-main">usque binary not detected</div>
              <p className="mt-1 text-text-muted">
                Place <code className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">usque.exe</code>{" "}
                in <code className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">~/.9router/warp-pool/bin/</code>{" "}
                or set <code className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">NINEROUTER_USQUE_BIN</code> to enable native multi-slot WARP rotation.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Pool Size Configurator */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-text-main">
              <span className="material-symbols-outlined text-[18px] text-primary">tune</span>
              <span>Pool Capacity</span>
              <span className="text-xs font-normal text-text-muted">(1 – {status?.maxPoolSize || 200} IPs)</span>
            </div>
            <p className="mt-0.5 text-xs text-text-muted">
              Set any slot count (~15 MB RAM/slot, est. ~{Math.max(1, Number(desiredSize || targetPoolSize)) * 15} MB). Scaling up provisions new WARP accounts safely in the background without interrupting active streams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {PRESET_SIZES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setDesiredSize(String(preset));
                    setSizeDirty(true);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    Number(desiredSize) === preset
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border-subtle bg-black/5 text-text-muted hover:text-text-main dark:bg-white/5"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <input
              type="number"
              min={status?.minPoolSize || 1}
              max={status?.maxPoolSize || 200}
              value={desiredSize}
              onChange={(e) => {
                setDesiredSize(e.target.value);
                setSizeDirty(true);
              }}
              aria-label="Custom WARP slot count"
              className="w-20 rounded-md border border-border-subtle bg-bg-main px-2.5 py-1 text-sm font-mono text-text-main focus:border-primary focus:outline-none"
            />

            <Button
              size="sm"
              variant="primary"
              onClick={() => handleApplySize()}
              loading={applyingSize}
              disabled={!status?.enabled}
            >
              Apply Size
            </Button>
          </div>
        </div>

        {(status?.scaling || (status?.cfQueueLength || 0) > 0) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-text-main">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span>
                Background Cloudflare queue active: <strong>{status.cfQueueLength || 0}</strong> slot(s) awaiting register/enroll (~1.5s spacing to avoid Cloudflare rate-limits).
              </span>
            </div>
            <span className="font-mono text-text-muted">
              {slots.filter((s) => s.healthy).length}/{targetPoolSize} online
            </span>
          </div>
        )}
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card padding="sm">
          <div className="text-xs text-text-muted">Ready Slots</div>
          <div className="mt-1 text-2xl font-semibold text-text-main">
            {readyCount} <span className="text-sm font-normal text-text-muted">/ {targetPoolSize}</span>
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-text-muted">Active Slot</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-primary">
              {status?.activeSlot ? `#${status.activeSlot.slot}` : "—"}
            </span>
            {status?.activeSlot?.colo && status.activeSlot.colo !== "-" && (
              <span className="text-xs text-text-muted">{status.activeSlot.colo}</span>
            )}
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-text-muted">IP Changes Verified</div>
          <div className="mt-1 text-2xl font-semibold text-sky-500">
            {status?.totalIpChanges ?? 0}
          </div>
        </Card>
        <Card padding="sm">
          <div className="text-xs text-text-muted">429 Auto-Recovered / Rotations</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-500">
            {status?.total429Saved ?? 0}{" "}
            <span className="text-sm font-normal text-text-muted">/ {status?.rotateCount ?? 0}</span>
          </div>
        </Card>
      </div>

      {/* Filter & Layout Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All", count: slots.length },
            { id: "ready", label: "Ready", count: readyCount },
            { id: "refreshing", label: "Refreshing / Queued", count: refreshingCount },
            { id: "cooldown", label: "Cooldown", count: cooldownCount },
            { id: "waiting", label: "Wait Streams", count: waitingStreamsCount },
            { id: "offline", label: "Offline", count: offlineCount },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? "bg-primary text-white"
                  : "bg-black/5 text-text-muted hover:text-text-main dark:bg-white/5"
              }`}
            >
              <span>{tab.label}</span> <span>({tab.count})</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCompact(!isCompact)}
          className="flex items-center gap-1.5 rounded-md border border-border-subtle px-2.5 py-1 text-xs text-text-muted hover:text-text-main"
        >
          <span className="material-symbols-outlined text-[15px]">
            {isCompact ? "view_agenda" : "grid_view"}
          </span>
          <span>{isCompact ? "Detailed View" : "Compact View"}</span>
        </button>
      </div>

      {/* Slots Grid */}
      {filteredSlots.length === 0 ? (
        <Card>
          <p className="text-center text-sm text-text-muted">
            {slots.length === 0
              ? "Pool is in standby mode. Click 'Start Pool' or send an OpenCode request to initialize slots."
              : "No slots match the selected filter."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {filteredSlots.map((slot) => {
            const isActive = status?.activeSlot?.slot === slot.slot;
            const meta = getSlotMeta(slot);
            return (
              <Card
                key={slot.slot}
                padding="sm"
                className={
                  isActive
                    ? "min-w-0 border-primary/60 ring-1 ring-primary/30"
                    : "min-w-0 border-border-subtle"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 font-semibold text-text-main">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
                    <span className="whitespace-nowrap text-sm">Slot #{slot.slot}</span>
                  </div>
                  <button
                    type="button"
                    title="Refresh IP for this slot"
                    disabled={Boolean(refreshingSlots[slot.slot]) || slot.reEnrolling}
                    onClick={() => handleRefreshSlot(slot.slot, false)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-black/5 hover:text-text-main focus:outline-none disabled:opacity-40 dark:hover:bg-white/10"
                  >
                    <span className="material-symbols-outlined text-[15px]">autorenew</span>
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {isActive && (
                    <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                      Active
                    </span>
                  )}
                  <Badge variant={meta.variant} size="sm">
                    {meta.label}
                  </Badge>
                  {slot.lastIpChanged === true && (
                    <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">
                      Changed
                    </span>
                  )}
                  {slot.lastIpChanged === false && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-500">
                      Same IP
                    </span>
                  )}
                </div>

                <div className="mt-2 rounded-lg bg-black/5 px-2.5 py-1.5 font-mono text-xs dark:bg-white/5">
                  <div className="truncate text-text-main" title={slot.ip || "connecting..."}>
                    {slot.ip || "connecting..."}
                  </div>
                  {!isCompact && slot.previousIp && (
                    <div className="mt-1 truncate text-[10px] text-text-muted" title={`Previous IP: ${slot.previousIp}`}>
                      Prev: {slot.previousIp}
                    </div>
                  )}
                </div>

                <div
                  className={`mt-1.5 truncate text-[11px] ${
                    slot.lastError ? "text-red-400" : "text-text-muted"
                  }`}
                  title={slot.lastError || slot.statusDetail || ""}
                >
                  {slot.statusDetail || (slot.healthy ? "Online" : "Pending")}
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border-subtle/60 pt-1.5 text-[11px] text-text-muted">
                  <span>:{slot.port} · {slot.colo || "—"}{slot.lastLatencyMs ? ` · ${slot.lastLatencyMs}ms` : ""}</span>
                  <span>
                    {slot.inFlight > 0 ? `Live: ${slot.inFlight} · ` : ""}
                    ΔIP: {slot.ipChangeCount ?? 0} · 429: {slot.rotate429Count ?? 0}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-text-muted">
                  <span>Checked: {formatTime(slot.lastCheckedAt)}</span>
                  {!isCompact && (
                    <span>Refreshed: {formatTime(slot.lastIpChangedAt || slot.lastRefreshedAt)}</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Event History */}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-main">Rotation &amp; IP Change Log</h2>
          <span className="text-xs text-text-muted">Auto-refreshes every {isBusy ? "2s" : "5s"}</span>
        </div>

        {status?.eventHistory?.length > 0 ? (
          <div className="max-h-80 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-text-muted">
                  <th className="py-2 pr-3 font-medium">Time</th>
                  <th className="py-2 pr-3 font-medium">Event</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {status.eventHistory.map((ev, idx) => (
                  <tr key={`${ev.time}-${idx}`}>
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-text-muted">
                      {formatTime(ev.time)}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant={getEventBadgeVariant(ev.type)} size="sm">
                        {ev.type}
                      </Badge>
                    </td>
                    <td className="py-2 font-mono text-text-main">{ev.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-text-muted">
            No rotation events yet. Send an OpenCode request or click &ldquo;Rotate IP Now&rdquo; to see live transitions.
          </p>
        )}
      </Card>
    </div>
  );
}
