export const PORTAL_PLANS = {
  free: {
    id: "free",
    name: "Free",
    priceMonthly: 0,
    badge: "Free Tier",
    description: "Free models daily allowance & OpenAI/Anthropic-compatible API key.",
    window5hUsd: 0,
    window7dUsd: 0,
    window30dUsd: 0,
    dailyFreeTokens: 1_000_000,
    features: [
      "1M free-model tokens / day",
      "OpenAI & Anthropic API compatible",
      "Real-time usage & request logs",
      "Community / free models included",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceMonthly: 5,
    badge: "Starter",
    description: "Everyday coding & chat with rolling 5h, 7d, and 30d budgets.",
    window5hUsd: 1.5,
    window7dUsd: 3.0,
    window30dUsd: 5.0,
    dailyFreeTokens: 8_000_000,
    features: [
      "$1.50 every 5h · $3 every 7d · $5 / month",
      "8M free-model tokens / day",
      "All paid & coding models unlocked",
      "Plan usage never draws from wallet",
    ],
  },
  max: {
    id: "max",
    name: "Max",
    priceMonthly: 20,
    badge: "Recommended",
    recommended: true,
    description: "Heavy daily coding agents (Claude Code, Cursor, OpenCode, Cline).",
    window5hUsd: 6.0,
    window7dUsd: 12.0,
    window30dUsd: 20.0,
    dailyFreeTokens: 32_000_000,
    features: [
      "$6.00 every 5h · $12 every 7d · $20 / month",
      "32M free-model tokens / day",
      "Priority WARP Pool routing",
      "Per-key monthly spending caps",
    ],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    priceMonthly: 100,
    badge: "High Volume",
    description: "Sustained multi-agent workflows and team sharing.",
    window5hUsd: 30.0,
    window7dUsd: 60.0,
    window30dUsd: 100.0,
    dailyFreeTokens: 160_000_000,
    features: [
      "$30 every 5h · $60 every 7d · $100 / month",
      "160M free-model tokens / day",
      "Full model catalog + high concurrency",
      "Dedicated API key caps & logs",
    ],
  },
  power: {
    id: "power",
    name: "Power",
    priceMonthly: 200,
    badge: "Enterprise Scale",
    description: "Maximum throughput for power users & production automation.",
    window5hUsd: 60.0,
    window7dUsd: 120.0,
    window30dUsd: 200.0,
    dailyFreeTokens: 320_000_000,
    features: [
      "$60 every 5h · $120 every 7d · $200 / month",
      "320M free-model tokens / day",
      "Unlimited API keys per account",
      "Wallet overage fallback supported",
    ],
  },
};

export const PORTAL_PLAN_ORDER = ["free", "pro", "max", "ultra", "power"];

export function getPortalPlan(planId) {
  return PORTAL_PLANS[String(planId || "free").toLowerCase()] || PORTAL_PLANS.free;
}

export function isFreeModelId(modelId) {
  const m = String(modelId || "").toLowerCase();
  return m.includes(":free") || m.endsWith("-free") || m.includes("/free");
}
