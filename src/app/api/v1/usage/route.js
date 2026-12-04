import { NextResponse } from "next/server";
import { getApiKeyByKey, getApiKeyQuotaStatus } from "@/lib/db/repos/apiKeysRepo.js";
import { extractClientApiKey } from "@/sse/services/keyAccess.js";

export const dynamic = "force-dynamic";

// GET /v1/usage (rewritten to /api/v1/usage)
// Free self-check endpoint for shared API keys (0 token cost).
export async function GET(request) {
  const rawKey = extractClientApiKey(request);
  if (!rawKey) {
    return NextResponse.json(
      { error: { message: "Missing API key (use Authorization: Bearer <key> or x-api-key)", type: "authentication_error" } },
      { status: 401 }
    );
  }

  const record = await getApiKeyByKey(rawKey);
  if (!record) {
    return NextResponse.json(
      { error: { message: "Invalid API key", type: "authentication_error" } },
      { status: 401 }
    );
  }

  const quota = await getApiKeyQuotaStatus(record, new Date());

  return NextResponse.json({
    object: "usage",
    plan: quota.plan,
    status: quota.status,
    key: {
      id: record.id,
      name: record.name,
      active: record.isActive,
      expires_at: record.limits?.expiresAt ?? null,
    },
    token_windows: quota.token_windows,
    daily_tokens: quota.daily_tokens,
    daily_requests: quota.daily_requests,
    period_tokens: quota.period_tokens,
    totals: quota.totals,
  });
}
