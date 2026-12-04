import { NextResponse } from "next/server";
import { getApiKeys, createApiKey } from "@/lib/localDb";
import { getConsistentMachineId } from "@/shared/utils/machineId";
import { getApiKeyQuotaStatus, getApiKeyTokenUsage } from "@/lib/db/repos/apiKeysRepo.js";
import { validateKeyLimits } from "@/shared/utils/keyLimits.js";
import { validateKeyAccessInput } from "@/shared/utils/keyAccess.js";

export const dynamic = "force-dynamic";

// GET /api/keys - List API keys
export async function GET() {
  try {
    const keys = await getApiKeys();
    const now = new Date();
    const withUsage = await Promise.all(keys.map(async (key) => ({
      ...key,
      tokenUsage: await getApiKeyTokenUsage(key, now),
      quota: await getApiKeyQuotaStatus(key, now),
    })));
    return NextResponse.json({ keys: withUsage });
  } catch (error) {
    console.log("Error fetching keys:", error);
    return NextResponse.json({ error: "Failed to fetch keys" }, { status: 500 });
  }
}

// POST /api/keys - Create new API key
export async function POST(request) {
  try {
    const body = await request.json();
    const { name } = body;

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }
    const checked = body.limits === undefined ? {} : validateKeyLimits(body.limits);
    if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
    const access = body.access === undefined ? {} : validateKeyAccessInput(body.access);
    if (access.error) return NextResponse.json({ error: access.error }, { status: 400 });

    const machineId = await getConsistentMachineId();
    const apiKey = await createApiKey(name.trim(), machineId, { limits: checked.value, access: access.value });

    return NextResponse.json({
      key: apiKey.key,
      name: apiKey.name,
      id: apiKey.id,
      machineId: apiKey.machineId,
      access: apiKey.access,
      limits: apiKey.limits,
    }, { status: 201 });
  } catch (error) {
    console.log("Error creating key:", error);
    return NextResponse.json({ error: "Failed to create key" }, { status: 500 });
  }
}
