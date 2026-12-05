import { NextResponse } from "next/server";
import { AI_MODELS } from "@/shared/constants/config";
import { getCapabilitiesForModel } from "open-sse/providers/capabilities.js";
import { getPricingForModel } from "open-sse/providers/pricing.js";
import { PORTAL_PLANS, PORTAL_PLAN_ORDER, isFreeModelId } from "@/shared/utils/portalPlans";

export const dynamic = "force-dynamic";

export async function GET() {
  const models = AI_MODELS.map((m) => {
    const id = `${m.provider}/${m.model}`;
    const caps = getCapabilitiesForModel(m.provider, m.model) || {};
    const pricing = getPricingForModel(m.provider, m.model);
    const isFree = isFreeModelId(id) || m.provider === "opencode";
    return {
      id,
      provider: m.provider,
      model: m.model,
      name: m.name || m.model,
      isFree,
      vision: Boolean(caps.vision),
      tools: Boolean(caps.tools ?? true),
      reasoning: Boolean(caps.reasoning || caps.thinking),
      contextLength: caps.contextLength || m.contextLength || 128000,
      inputUsdPer1M: pricing?.input ?? 0,
      outputUsdPer1M: pricing?.output ?? 0,
    };
  });

  const providers = [...new Set(models.map((m) => m.provider))];

  return NextResponse.json({
    plans: PORTAL_PLAN_ORDER.map((id) => PORTAL_PLANS[id]),
    models,
    stats: {
      totalModels: models.length,
      freeModels: models.filter((m) => m.isFree).length,
      totalProviders: providers.length,
    },
  });
}
