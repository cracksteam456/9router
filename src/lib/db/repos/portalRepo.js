import { v4 as uuidv4 } from "uuid";
import crypto from "node:crypto";
import { getAdapter } from "../driver.js";
import { getPortalPlan, isFreeModelId } from "@/shared/utils/portalPlans.js";
import { createApiKey } from "./apiKeysRepo.js";

function rowToPortalUser(row) {
  if (!row) return null;
  const now = new Date();
  let effectivePlan = row.plan || "free";
  if (effectivePlan !== "free" && row.planExpiresAt && now >= new Date(row.planExpiresAt)) {
    effectivePlan = "free";
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.passwordHash,
    role: row.role || "user",
    plan: effectivePlan,
    rawPlan: row.plan || "free",
    planExpiresAt: row.planExpiresAt || null,
    walletBalance: Number(row.walletBalance || 0),
    useWalletAfterLimits: row.useWalletAfterLimits === 1 || row.useWalletAfterLimits === true,
    isActive: row.isActive === 1 || row.isActive === true,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function sanitizePortalUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export async function getPortalUserByEmail(email) {
  if (!email) return null;
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM portalUsers WHERE lower(email) = lower(?)`, [String(email).trim()]);
  return rowToPortalUser(row);
}

export async function getPortalUserById(id) {
  if (!id) return null;
  const db = await getAdapter();
  const row = db.get(`SELECT * FROM portalUsers WHERE id = ?`, [id]);
  return rowToPortalUser(row);
}

export async function listPortalUsers() {
  const db = await getAdapter();
  const rows = db.all(`SELECT * FROM portalUsers ORDER BY createdAt DESC`);
  return rows.map((r) => sanitizePortalUser(rowToPortalUser(r)));
}

export async function createPortalUser({ email, name, passwordHash, machineId = "portal" }) {
  const db = await getAdapter();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanName = String(name || cleanEmail.split("@")[0] || "User").trim();
  const now = new Date().toISOString();
  const userId = uuidv4();

  db.run(
    `INSERT INTO portalUsers(id, email, name, passwordHash, role, plan, planExpiresAt, walletBalance, useWalletAfterLimits, isActive, createdAt, updatedAt)
     VALUES(?, ?, ?, ?, 'user', 'free', NULL, 0, 0, 1, ?, ?)`,
    [userId, cleanEmail, cleanName, passwordHash, now, now]
  );

  // Provision one starter API key automatically
  await createApiKey("Default Key", machineId, { userId });
  return sanitizePortalUser(await getPortalUserById(userId));
}

export async function updatePortalUser(id, patch) {
  const db = await getAdapter();
  const sets = [];
  const params = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    params.push(String(patch.name).trim());
  }
  if (patch.passwordHash !== undefined) {
    sets.push("passwordHash = ?");
    params.push(patch.passwordHash);
  }
  if (patch.plan !== undefined) {
    sets.push("plan = ?");
    params.push(patch.plan);
  }
  if (patch.planExpiresAt !== undefined) {
    sets.push("planExpiresAt = ?");
    params.push(patch.planExpiresAt);
  }
  if (patch.walletBalance !== undefined) {
    sets.push("walletBalance = ?");
    params.push(Number(patch.walletBalance));
  }
  if (patch.useWalletAfterLimits !== undefined) {
    sets.push("useWalletAfterLimits = ?");
    params.push(patch.useWalletAfterLimits ? 1 : 0);
  }
  if (patch.isActive !== undefined) {
    sets.push("isActive = ?");
    params.push(patch.isActive ? 1 : 0);
  }
  if (sets.length === 0) return sanitizePortalUser(await getPortalUserById(id));
  sets.push("updatedAt = ?");
  params.push(new Date().toISOString(), id);
  db.run(`UPDATE portalUsers SET ${sets.join(", ")} WHERE id = ?`, params);
  return sanitizePortalUser(await getPortalUserById(id));
}

export async function getUserApiKeys(userId) {
  const db = await getAdapter();
  const rows = db.all(`SELECT * FROM apiKeys WHERE userId = ? ORDER BY createdAt DESC`, [userId]);
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    name: row.name,
    isActive: row.isActive === 1 || row.isActive === true,
    createdAt: row.createdAt,
    limits: row.limits ? JSON.parse(row.limits) : {},
    userId: row.userId,
  }));
}

export async function getPortalUserUsageSummary(userId, now = new Date()) {
  const user = await getPortalUserById(userId);
  if (!user) return null;
  const plan = getPortalPlan(user.plan);
  const db = await getAdapter();

  const keys = await getUserApiKeys(userId);
  const keyValues = keys.map((k) => k.key);

  const nowMs = now.getTime();
  const start30dIso = new Date(nowMs - 30 * 86400 * 1000).toISOString();
  const start7dMs = nowMs - 7 * 86400 * 1000;
  const start5hMs = nowMs - 5 * 3600 * 1000;
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const utcDayResetSec = Math.max(
    1,
    Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - nowMs) / 1000)
  );

  let spend5h = 0;
  let spend7d = 0;
  let spend30d = 0;
  let oldest5hTs = null;
  let oldest7dTs = null;
  let oldest30dTs = null;
  let freeTokensToday = 0;
  let requests30d = 0;
  let tokens30d = 0;
  const perKeySpend30d = {};
  let recentLogs = [];

  if (keyValues.length > 0) {
    const placeholders = keyValues.map(() => "?").join(",");
    const rows = db.all(
      `SELECT id, timestamp, provider, model, apiKey, promptTokens, completionTokens, cost, status
       FROM usageHistory
       WHERE apiKey IN (${placeholders}) AND timestamp >= ?
       ORDER BY timestamp DESC`,
      [...keyValues, start30dIso]
    );

    recentLogs = rows.slice(0, 50);

    for (const r of rows) {
      const tsMs = Date.parse(r.timestamp);
      const tok = Number(r.promptTokens || 0) + Number(r.completionTokens || 0);
      const cost = Number(r.cost || 0);

      requests30d += 1;
      tokens30d += tok;
      spend30d += cost;
      if (oldest30dTs == null || tsMs < oldest30dTs) oldest30dTs = tsMs;
      perKeySpend30d[r.apiKey] = (perKeySpend30d[r.apiKey] || 0) + cost;

      if (tsMs >= start7dMs) {
        spend7d += cost;
        if (oldest7dTs == null || tsMs < oldest7dTs) oldest7dTs = tsMs;
      }
      if (tsMs >= start5hMs) {
        spend5h += cost;
        if (oldest5hTs == null || tsMs < oldest5hTs) oldest5hTs = tsMs;
      }
      if (r.timestamp >= utcDayStart && isFreeModelId(r.model)) {
        freeTokensToday += tok;
      }
    }
  }

  return {
    user: sanitizePortalUser(user),
    plan,
    windows: [
      {
        kind: "5h",
        label: "5-Hour Window",
        used_usd: Number(spend5h.toFixed(4)),
        limit_usd: plan.window5hUsd,
        resets_in_sec: oldest5hTs ? Math.max(1, Math.ceil((oldest5hTs + 5 * 3600 * 1000 - nowMs) / 1000)) : 0,
      },
      {
        kind: "7d",
        label: "7-Day Window",
        used_usd: Number(spend7d.toFixed(4)),
        limit_usd: plan.window7dUsd,
        resets_in_sec: oldest7dTs ? Math.max(1, Math.ceil((oldest7dTs + 7 * 86400 * 1000 - nowMs) / 1000)) : 0,
      },
      {
        kind: "30d",
        label: "30-Day Cycle",
        used_usd: Number(spend30d.toFixed(4)),
        limit_usd: plan.window30dUsd,
        resets_in_sec: oldest30dTs ? Math.max(1, Math.ceil((oldest30dTs + 30 * 86400 * 1000 - nowMs) / 1000)) : 0,
      },
    ],
    daily_free_tokens: {
      used_today: freeTokensToday,
      limit_per_day: plan.dailyFreeTokens,
      resets_in_sec: utcDayResetSec,
    },
    totals_30d: {
      requests: requests30d,
      tokens: tokens30d,
      spend_usd: Number(spend30d.toFixed(4)),
      avg_spend_per_day_7d: Number((spend7d / 7).toFixed(4)),
    },
    per_key_spend_30d: perKeySpend30d,
    recent_logs: recentLogs,
  };
}

export async function getUserTransactions(userId) {
  const db = await getAdapter();
  return db.all(
    `SELECT * FROM portalTransactions WHERE userId = ? ORDER BY createdAt DESC LIMIT 100`,
    [userId]
  );
}

export async function recordPortalTransaction(db, { userId, type, amount, balanceAfter, description, reference }) {
  const id = uuidv4();
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO portalTransactions(id, userId, type, amount, balanceAfter, description, reference, createdAt)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, type, Number(amount), Number(balanceAfter), description || "", reference || "", now]
  );
  return { id, userId, type, amount, balanceAfter, description, reference, createdAt: now };
}

export async function adminAdjustUserWallet(userId, amount, description = "Admin balance adjustment") {
  const db = await getAdapter();
  const delta = Number(amount);
  if (!Number.isFinite(delta) || delta === 0) throw new Error("Invalid adjustment amount");

  return db.transaction(() => {
    const row = db.get(`SELECT * FROM portalUsers WHERE id = ?`, [userId]);
    if (!row) throw new Error("User not found");
    const nextBal = Math.max(0, Number((Number(row.walletBalance || 0) + delta).toFixed(4)));
    db.run(`UPDATE portalUsers SET walletBalance = ?, updatedAt = ? WHERE id = ?`, [
      nextBal,
      new Date().toISOString(),
      userId,
    ]);
    recordPortalTransaction(db, {
      userId,
      type: "admin_adjust",
      amount: delta,
      balanceAfter: nextBal,
      description,
      reference: "admin",
    });
    return { walletBalance: nextBal };
  });
}

export async function purchasePlanWithWallet(userId, planId) {
  const plan = getPortalPlan(planId);
  if (plan.id === "free" || plan.priceMonthly <= 0) {
    throw new Error("Choose a paid plan (Pro, Max, Ultra, or Power)");
  }
  const db = await getAdapter();

  return db.transaction(() => {
    const row = db.get(`SELECT * FROM portalUsers WHERE id = ?`, [userId]);
    if (!row) throw new Error("User not found");
    const bal = Number(row.walletBalance || 0);
    if (bal < plan.priceMonthly) {
      throw new Error(`Insufficient wallet balance ($${bal.toFixed(2)} < $${plan.priceMonthly.toFixed(2)})`);
    }
    const nextBal = Number((bal - plan.priceMonthly).toFixed(4));
    const baseTime =
      row.plan === plan.id && row.planExpiresAt && Date.parse(row.planExpiresAt) > Date.now()
        ? Date.parse(row.planExpiresAt)
        : Date.now();
    const expiresAt = new Date(baseTime + 30 * 86400 * 1000).toISOString();
    const nowIso = new Date().toISOString();

    db.run(
      `UPDATE portalUsers SET walletBalance = ?, plan = ?, planExpiresAt = ?, updatedAt = ? WHERE id = ?`,
      [nextBal, plan.id, expiresAt, nowIso, userId]
    );
    recordPortalTransaction(db, {
      userId,
      type: "plan_purchase",
      amount: -plan.priceMonthly,
      balanceAfter: nextBal,
      description: `Activated ${plan.name} plan (30 days)`,
      reference: plan.id,
    });
    return { plan: plan.id, planExpiresAt: expiresAt, walletBalance: nextBal };
  });
}

export async function createRedeemCode({ kind = "wallet", amount = 5, plan = null, durationDays = 30, maxUses = 1, code = null }) {
  const db = await getAdapter();
  const finalCode = (code ? String(code).trim().toUpperCase() : `9R-${crypto.randomBytes(4).toString("hex").toUpperCase()}`);
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO redeemCodes(code, kind, amount, plan, durationDays, maxUses, usedCount, expiresAt, createdAt)
     VALUES(?, ?, ?, ?, ?, ?, 0, NULL, ?)`,
    [finalCode, kind, Number(amount || 0), plan || null, Number(durationDays || 30), Number(maxUses || 1), now]
  );
  return db.get(`SELECT * FROM redeemCodes WHERE code = ?`, [finalCode]);
}

export async function listRedeemCodes() {
  const db = await getAdapter();
  return db.all(`SELECT * FROM redeemCodes ORDER BY createdAt DESC LIMIT 100`);
}

export async function redeemCodeForUser(userId, rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) throw new Error("Redeem code is required");
  const db = await getAdapter();

  return db.transaction(() => {
    const rc = db.get(`SELECT * FROM redeemCodes WHERE code = ?`, [code]);
    if (!rc) throw new Error("Invalid redeem code");
    if (rc.expiresAt && Date.now() >= Date.parse(rc.expiresAt)) {
      throw new Error("Redeem code expired");
    }
    if (Number(rc.usedCount || 0) >= Number(rc.maxUses || 1)) {
      throw new Error("Redeem code has already been used");
    }
    const user = db.get(`SELECT * FROM portalUsers WHERE id = ?`, [userId]);
    if (!user) throw new Error("User not found");

    const nowIso = new Date().toISOString();
    let nextBal = Number(user.walletBalance || 0);
    let nextPlan = user.plan || "free";
    let nextExp = user.planExpiresAt || null;
    let desc = "";

    if (rc.kind === "plan" && rc.plan) {
      const planObj = getPortalPlan(rc.plan);
      const baseMs =
        user.plan === planObj.id && user.planExpiresAt && Date.parse(user.planExpiresAt) > Date.now()
          ? Date.parse(user.planExpiresAt)
          : Date.now();
      nextPlan = planObj.id;
      nextExp = new Date(baseMs + Number(rc.durationDays || 30) * 86400 * 1000).toISOString();
      desc = `Redeemed ${planObj.name} plan (${rc.durationDays || 30}d)`;
    } else {
      const credit = Number(rc.amount || 0);
      nextBal = Number((nextBal + credit).toFixed(4));
      desc = `Redeemed $${credit.toFixed(2)} wallet credit`;
    }

    db.run(
      `UPDATE portalUsers SET walletBalance = ?, plan = ?, planExpiresAt = ?, updatedAt = ? WHERE id = ?`,
      [nextBal, nextPlan, nextExp, nowIso, userId]
    );
    db.run(`UPDATE redeemCodes SET usedCount = usedCount + 1 WHERE code = ?`, [code]);

    recordPortalTransaction(db, {
      userId,
      type: "redeem",
      amount: rc.kind === "plan" ? 0 : Number(rc.amount || 0),
      balanceAfter: nextBal,
      description: desc,
      reference: code,
    });

    return { walletBalance: nextBal, plan: nextPlan, planExpiresAt: nextExp, description: desc };
  });
}
