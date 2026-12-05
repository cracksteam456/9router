import { describe, it, expect } from "vitest";
import { PORTAL_PLANS, getPortalPlan, isFreeModelId } from "../../src/shared/utils/portalPlans.js";

describe("portalPlans", () => {
  it("defines 5h/7d/30d windows matching xKiro tiers", () => {
    const pro = getPortalPlan("pro");
    expect(pro.priceMonthly).toBe(5);
    expect(pro.window5hUsd).toBe(1.5);
    expect(pro.window7dUsd).toBe(3.0);
    expect(pro.window30dUsd).toBe(5.0);
    expect(pro.dailyFreeTokens).toBe(8_000_000);

    expect(PORTAL_PLANS.max.priceMonthly).toBe(20);
    expect(PORTAL_PLANS.ultra.priceMonthly).toBe(100);
    expect(PORTAL_PLANS.power.priceMonthly).toBe(200);
  });

  it("detects free-suffixed models", () => {
    expect(isFreeModelId("opencode/qwen3-coder:free")).toBe(true);
    expect(isFreeModelId("google/gemini-2.5-pro-free")).toBe(true);
    expect(isFreeModelId("openai/gpt-5")).toBe(false);
  });
});
