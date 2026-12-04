export const DEFAULT_KEY_LIMITS = {
  plan: "custom",
  tokenLimit: null,
  tokenPeriod: "lifetime",
  dailyTokenLimit: null,
  dailyRequestLimit: null,
  shortWindowTokens: null,
  shortWindowSec: 18000,
  expiresAt: null,
  usageResetAt: null,
};

export const KEY_PLAN_PRESETS = {
  free: {
    label: "Free",
    subtitle: "1M tok/day · 500 req",
    plan: "free",
    shortWindowTokens: null,
    shortWindowSec: 18000,
    dailyTokenLimit: 1_000_000,
    dailyRequestLimit: 500,
    tokenLimit: null,
    tokenPeriod: "lifetime",
  },
  pro: {
    label: "Pro",
    subtitle: "15M tok/5h · 50M/day",
    plan: "pro",
    shortWindowTokens: 15_000_000,
    shortWindowSec: 18000,
    dailyTokenLimit: 50_000_000,
    dailyRequestLimit: 5000,
    tokenLimit: null,
    tokenPeriod: "lifetime",
  },
  ultra: {
    label: "Ultra",
    subtitle: "100M tok/5h · 300M/day",
    plan: "ultra",
    shortWindowTokens: 100_000_000,
    shortWindowSec: 18000,
    dailyTokenLimit: 300_000_000,
    dailyRequestLimit: null,
    tokenLimit: null,
    tokenPeriod: "lifetime",
  },
  custom: {
    label: "Unlimited / Custom",
    subtitle: "No cap",
    plan: "custom",
    shortWindowTokens: null,
    shortWindowSec: 18000,
    dailyTokenLimit: null,
    dailyRequestLimit: null,
    tokenLimit: null,
    tokenPeriod: "lifetime",
  },
};

function validatePosInt(val, fieldName) {
  if (val === null || val === undefined || val === "") return { value: null };
  const n = Number(val);
  if (!Number.isSafeInteger(n) || n < 1) {
    return { error: `${fieldName} must be a positive whole number, or empty` };
  }
  return { value: n };
}

export function normalizeKeyLimits(limits) {
  if (!limits || typeof limits !== "object") return { ...DEFAULT_KEY_LIMITS };
  return { ...DEFAULT_KEY_LIMITS, ...limits };
}

export function hasAnyKeyLimit(limits) {
  const l = normalizeKeyLimits(limits);
  return (
    l.tokenLimit != null ||
    l.dailyTokenLimit != null ||
    l.dailyRequestLimit != null ||
    l.shortWindowTokens != null ||
    l.expiresAt != null
  );
}

export function validateKeyLimits(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Limits must be an object" };
  }

  const merged = normalizeKeyLimits(input);
  const {
    plan,
    tokenLimit,
    tokenPeriod,
    dailyTokenLimit,
    dailyRequestLimit,
    shortWindowTokens,
    shortWindowSec,
    expiresAt,
    usageResetAt,
  } = merged;

  const validPlans = new Set(["free", "pro", "ultra", "custom"]);
  const cleanPlan = typeof plan === "string" && validPlans.has(plan.toLowerCase()) ? plan.toLowerCase() : "custom";

  const tl = validatePosInt(tokenLimit, "Token budget");
  if (tl.error) return { error: tl.error };

  if (tokenPeriod !== "lifetime" && tokenPeriod !== "monthly" && tokenPeriod !== "daily") {
    return { error: "Budget period must be lifetime, monthly, or daily" };
  }

  const dtl = validatePosInt(dailyTokenLimit, "Daily token limit");
  if (dtl.error) return { error: dtl.error };

  const drl = validatePosInt(dailyRequestLimit, "Daily request limit");
  if (drl.error) return { error: drl.error };

  const swt = validatePosInt(shortWindowTokens, "Rolling window token limit");
  if (swt.error) return { error: swt.error };

  const swSec = shortWindowSec == null || shortWindowSec === "" ? 18000 : Number(shortWindowSec);
  if (!Number.isSafeInteger(swSec) || swSec < 60 || swSec > 604800) {
    return { error: "Rolling window duration must be between 60 and 604800 seconds" };
  }

  if (expiresAt !== null && expiresAt !== "" && (typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt)))) {
    return { error: "Enter a valid expiration time" };
  }
  if (usageResetAt !== null && usageResetAt !== "" && (typeof usageResetAt !== "string" || !Number.isFinite(Date.parse(usageResetAt)))) {
    return { error: "Invalid usageResetAt timestamp" };
  }

  const value = {
    tokenLimit: tl.value,
    tokenPeriod,
    expiresAt: !expiresAt ? null : new Date(expiresAt).toISOString(),
  };
  if (cleanPlan !== "custom") value.plan = cleanPlan;
  if (dtl.value !== null) value.dailyTokenLimit = dtl.value;
  if (drl.value !== null) value.dailyRequestLimit = drl.value;
  if (swt.value !== null) {
    value.shortWindowTokens = swt.value;
    value.shortWindowSec = swSec;
  } else if (swSec !== 18000) {
    value.shortWindowSec = swSec;
  }
  if (usageResetAt) value.usageResetAt = new Date(usageResetAt).toISOString();

  return { value };
}

export function dailyTokenWindow(now = new Date()) {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function monthlyTokenWindow(now = new Date()) {
  const start = new Date(now);
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
