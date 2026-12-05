import { NextResponse } from "next/server";
import { getAuthenticatedPortalUser, unauthorizedPortalResponse } from "@/lib/auth/portalRequest";
import { createApiKey, deleteApiKey, getApiKeyById, updateApiKey } from "@/lib/db/repos/apiKeysRepo";
import { getUserApiKeys } from "@/lib/db/repos/portalRepo";
import { getConsistentMachineId } from "@/shared/utils/machineId";

export async function POST(request) {
  const user = await getAuthenticatedPortalUser();
  if (!user) return unauthorizedPortalResponse();

  try {
    const body = await request.json();
    const name = String(body.name || "").trim() || "API Key";
    const existing = await getUserApiKeys(user.id);
    if (existing.length >= 20) {
      return NextResponse.json({ error: "Maximum 20 API keys per account" }, { status: 400 });
    }
    const monthlySpendUsd =
      body.monthlySpendUsd != null && body.monthlySpendUsd !== "" && Number(body.monthlySpendUsd) > 0
        ? Number(body.monthlySpendUsd)
        : null;

    const machineId = await getConsistentMachineId().catch(() => "portal");
    const created = await createApiKey(name, machineId, {
      userId: user.id,
      limits: { monthlySpendUsd },
    });
    return NextResponse.json({ key: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to create API key" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const user = await getAuthenticatedPortalUser();
  if (!user) return unauthorizedPortalResponse();

  try {
    const body = await request.json();
    const record = await getApiKeyById(body.id);
    if (!record || record.userId !== user.id) {
      return NextResponse.json({ error: "API key not found" }, { status: 404 });
    }

    const patch = {};
    if (typeof body.isActive === "boolean") patch.isActive = body.isActive;
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (body.monthlySpendUsd !== undefined) {
      const cap =
        body.monthlySpendUsd === null || body.monthlySpendUsd === ""
          ? null
          : Number(body.monthlySpendUsd);
      if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) {
        return NextResponse.json({ error: "Monthly cap must be positive" }, { status: 400 });
      }
      patch.limits = { ...(record.limits || {}), monthlySpendUsd: cap };
    }

    const updated = await updateApiKey(record.id, patch);
    return NextResponse.json({ key: updated });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update key" }, { status: 500 });
  }
}

export async function DELETE(request) {
  const user = await getAuthenticatedPortalUser();
  if (!user) return unauthorizedPortalResponse();

  const id = request.nextUrl.searchParams.get("id");
  const record = await getApiKeyById(id);
  if (!record || record.userId !== user.id) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 });
  }
  await deleteApiKey(record.id);
  return NextResponse.json({ ok: true });
}
