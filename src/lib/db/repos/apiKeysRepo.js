import { v4 as uuidv4 } from "uuid";
import { getAdapter } from "../driver.js";
import { keyAccessFromColumns, keyAccessToColumns } from "@/shared/utils/keyAccess.js";
import { KEY_ACCESS_UNRESTRICTED } from "@/shared/constants/keyAccess.js";
import { DEFAULT_KEY_LIMITS, dailyTokenWindow, monthlyTokenWindow, normalizeKeyLimits } from "@/shared/utils/keyLimits.js";
import { parseJson } from "../helpers/jsonCol.js";

function rowToKey(row) {
  if (!row) return null;
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    machineId: row.machineId,
    isActive: row.isActive === 1 || row.isActive === true,
    createdAt: row.createdAt,
    access: keyAccessFromColumns(row.accessRestricted, row.accessAllow),
    limits: parseJson(row.limits, DEFAULT_KEY_LIMITS),
    userId: row.userId || null,
  };
}

export async function getApiKeys() {
  const db = await getAdapter();
  const rows = db.all(`SELECT * FROM apiKeys ORDER BY createdAt ASC`);
  return rows.map(rowToKey);
}

export async function getApiKeyById(id) {
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]);
  return rowToKey(row);
}

export async function getApiKeyByKey(key) {
  if (!key) return null;
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM apiKeys WHERE key = ?`, [key]);
  return rowToKey(row);
}

export async function createApiKey(name, machineId, { limits = DEFAULT_KEY_LIMITS, access = KEY_ACCESS_UNRESTRICTED, userId = null } = {}) {
  if (!machineId) throw new Error("machineId is required");
  const db = await getAdapter();
  const { generateApiKeyWithMachine } = await import("@/shared/utils/apiKey");
  const result = generateApiKeyWithMachine(machineId);
  const apiKey = {
    id: uuidv4(),
    name,
    key: result.key,
    machineId,
    isActive: true,
    createdAt: new Date().toISOString(),
    access,
    limits,
    userId,
  };
  const cols = keyAccessToColumns(access);
  db.run(
    `INSERT INTO apiKeys(id, key, name, machineId, isActive, createdAt, accessRestricted, accessAllow, limits, userId) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [apiKey.id, apiKey.key, apiKey.name, apiKey.machineId, 1, apiKey.createdAt, cols.accessRestricted, cols.accessAllow, JSON.stringify(limits), userId]
  );
  return apiKey;
}

export async function updateApiKey(id, data) {
  const db = await getAdapter();
  let result = null;
  db.transaction(() => {
    const row = db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]);
    if (!row) return;
    const merged = { ...rowToKey(row), ...data };
    const cols = keyAccessToColumns(merged.access);
    db.run(
      `UPDATE apiKeys SET key = ?, name = ?, machineId = ?, isActive = ?, accessRestricted = ?, accessAllow = ?, limits = ? WHERE id = ?`,
      [merged.key, merged.name, merged.machineId, merged.isActive ? 1 : 0, cols.accessRestricted, cols.accessAllow, JSON.stringify(merged.limits), id]
    );
    result = rowToKey(db.get(`SELECT * FROM apiKeys WHERE id = ?`, [id]));
  });
  return result;
}

export async function deleteApiKey(id) {
  const db = await getAdapter();
  const res = db.run(`DELETE FROM apiKeys WHERE id = ?`, [id]);
  return (res?.changes ?? 0) > 0;
}

export async function validateApiKey(key) {
  const db = await getAdapter();
  const row = db.get(`SELECT isActive FROM apiKeys WHERE key = ?`, [key]);
  if (!row) return false;
  return row.isActive === 1 || row.isActive === true;
}

function maxIso(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

function queryWindowStats(db, apiKey, startIso, endIso) {
  const clauses = ["apiKey = ?"];
  const params = [apiKey];
  if (startIso) {
    clauses.push("timestamp >= ?");
    params.push(startIso);
  }
  if (endIso) {
    clauses.push("timestamp < ?");
    params.push(endIso);
  }
  const row = db.get(
    `SELECT
       COUNT(*) AS requests,
       COALESCE(SUM(COALESCE(promptTokens, 0) + COALESCE(completionTokens, 0)), 0) AS tokens,
       MIN(timestamp) AS oldestTs
     FROM usageHistory
     WHERE ${clauses.join(" AND ")}`,
    params
  );
  return {
    requests: Number(row?.requests || 0),
    tokens: Number(row?.tokens || 0),
    oldestTs: row?.oldestTs || null,
  };
}

export async function getApiKeyTokenUsage(record, now = new Date()) {
  const db = await getAdapter();
  const limits = normalizeKeyLimits(record.limits);
  const window =
    limits.tokenPeriod === "monthly"
      ? monthlyTokenWindow(now)
      : limits.tokenPeriod === "daily"
      ? dailyTokenWindow(now)
      : null;
  const startIso = maxIso(window?.start ?? null, limits.usageResetAt);
  const stats = queryWindowStats(db, record.key, startIso, window?.end ?? null);
  return { used: stats.tokens, resetsAt: window?.end ?? null };
}

export async function getApiKeyQuotaStatus(record, now = new Date()) {
  const db = await getAdapter();
  const limits = normalizeKeyLimits(record.limits);
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const resetAt = limits.usageResetAt;

  const dayWin = dailyTokenWindow(now);
  const monthWin = monthlyTokenWindow(now);
  const shortSec = limits.shortWindowSec || 18000;
  const shortStart = maxIso(new Date(nowMs - shortSec * 1000).toISOString(), resetAt);

  const lifetimeStats = queryWindowStats(db, record.key, resetAt, null);
  const dailyStats = queryWindowStats(db, record.key, maxIso(dayWin.start, resetAt), dayWin.end);
  const monthlyStats = queryWindowStats(db, record.key, maxIso(monthWin.start, resetAt), monthWin.end);
  const shortStats = limits.shortWindowTokens != null ? queryWindowStats(db, record.key, shortStart, nowIso) : null;

  const shortResetsInSec = shortStats?.oldestTs
    ? Math.max(0, Math.ceil((Date.parse(shortStats.oldestTs) + shortSec * 1000 - nowMs) / 1000))
    : 0;

  const tokenWindows = [];
  if (limits.shortWindowTokens != null && shortStats) {
    tokenWindows.push({
      kind: "short",
      window_sec: shortSec,
      used_tokens: shortStats.tokens,
      limit_tokens: limits.shortWindowTokens,
      remaining_tokens: Math.max(0, limits.shortWindowTokens - shortStats.tokens),
      resets_in_sec: shortResetsInSec,
    });
  }

  const periodTokens =
    limits.tokenPeriod === "monthly"
      ? monthlyStats.tokens
      : limits.tokenPeriod === "daily"
      ? dailyStats.tokens
      : lifetimeStats.tokens;
  const periodResetsAt =
    limits.tokenPeriod === "monthly"
      ? monthWin.end
      : limits.tokenPeriod === "daily"
      ? dayWin.end
      : null;

  const dailyResetsInSec = Math.max(0, Math.ceil((Date.parse(dayWin.end) - nowMs) / 1000));
  const expired = Boolean(limits.expiresAt && nowMs >= Date.parse(limits.expiresAt));
  const shortTokensExhausted = tokenWindows.some((w) => w.used_tokens >= w.limit_tokens);
  const dailyTokenExhausted = limits.dailyTokenLimit != null && dailyStats.tokens >= limits.dailyTokenLimit;
  const dailyReqExhausted = limits.dailyRequestLimit != null && dailyStats.requests >= limits.dailyRequestLimit;
  const periodTokenExhausted = limits.tokenLimit != null && periodTokens >= limits.tokenLimit;
  const exhausted = shortTokensExhausted || dailyTokenExhausted || dailyReqExhausted || periodTokenExhausted;

  const status = !record.isActive
    ? "paused"
    : expired
    ? "expired"
    : exhausted
    ? "exhausted"
    : "active";

  return {
    plan: limits.plan || "custom",
    status,
    token_windows: tokenWindows,
    daily_tokens: {
      used_today: dailyStats.tokens,
      limit_per_day: limits.dailyTokenLimit,
      remaining: limits.dailyTokenLimit != null ? Math.max(0, limits.dailyTokenLimit - dailyStats.tokens) : null,
      resets_in_sec: dailyResetsInSec,
    },
    daily_requests: {
      used_today: dailyStats.requests,
      limit_per_day: limits.dailyRequestLimit,
      remaining: limits.dailyRequestLimit != null ? Math.max(0, limits.dailyRequestLimit - dailyStats.requests) : null,
      resets_in_sec: dailyResetsInSec,
    },
    period_tokens: {
      period: limits.tokenPeriod,
      used: periodTokens,
      limit: limits.tokenLimit,
      remaining: limits.tokenLimit != null ? Math.max(0, limits.tokenLimit - periodTokens) : null,
      resets_at: periodResetsAt,
    },
    totals: {
      requests_total: lifetimeStats.requests,
      requests_today: dailyStats.requests,
      tokens_total: lifetimeStats.tokens,
    },
  };
}
