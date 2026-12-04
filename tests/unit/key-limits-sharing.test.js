import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

let tmpDir;

async function bootDb() {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-key-sharing-"));
  process.env.DATA_DIR = tmpDir;
  delete global._dbAdapter;
  vi.resetModules();
  await import("@/lib/db/index.js");
}

describe("Shared API key token limits, expiration, and /v1/usage", () => {
  beforeEach(async () => {
    await bootDb();
  });

  afterEach(() => {
    try { global._dbAdapter?.close?.(); } catch {}
    delete global._dbAdapter;
    if (tmpDir && fs.existsSync(tmpDir)) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  });

  it("validates plan presets, rolling tokens, daily requests, and expiration", async () => {
    const { validateKeyLimits, KEY_PLAN_PRESETS } = await import("@/shared/utils/keyLimits.js");

    const ok = validateKeyLimits({
      ...KEY_PLAN_PRESETS.pro,
      expiresAt: "2027-01-01T00:00:00.000Z",
    });
    expect(ok.error).toBeUndefined();
    expect(ok.value.plan).toBe("pro");
    expect(ok.value.shortWindowTokens).toBe(15_000_000);
    expect(ok.value.dailyTokenLimit).toBe(50_000_000);
    expect(ok.value.dailyRequestLimit).toBe(5000);
    expect(ok.value.expiresAt).toBe("2027-01-01T00:00:00.000Z");

    expect(validateKeyLimits({ shortWindowTokens: 0 }).error).toBeDefined();
    expect(validateKeyLimits({ dailyRequestLimit: -1 }).error).toBeDefined();
    expect(validateKeyLimits({ expiresAt: "not-a-date" }).error).toBeDefined();
  });

  it("tracks rolling 5h tokens, daily tokens/requests, reset offset, and enforces 401/429", async () => {
    const { createApiKey, getApiKeyQuotaStatus, updateApiKey } = await import("@/lib/db/repos/apiKeysRepo.js");
    const { getAdapter } = await import("@/lib/db/driver.js");
    const { getKeyAccessContext, enforceKeyAccess } = await import("@/sse/services/keyAccess.js");
    const { GET } = await import("@/app/api/v1/usage/route.js");

    const key = await createApiKey("friend-key", "machine-1", {
      limits: {
        plan: "free",
        shortWindowTokens: 1000,
        shortWindowSec: 18000,
        dailyTokenLimit: 2000,
        dailyRequestLimit: 5,
        tokenLimit: null,
        tokenPeriod: "lifetime",
        expiresAt: null,
      },
    });

    const adapter = await getAdapter();
    adapter.run(
      `INSERT INTO usageHistory(apiKey, provider, model, promptTokens, completionTokens, cost, timestamp) VALUES(?, ?, ?, ?, ?, ?, ?)`,
      [key.key, "opencode", "deepseek", 700, 400, 0, new Date().toISOString()]
    );

    const req = new Request("http://localhost/v1/usage", {
      headers: { Authorization: `Bearer ${key.key}` },
    });
    const usageRes = await GET(req);
    expect(usageRes.status).toBe(200);
    const body = await usageRes.json();
    expect(body.object).toBe("usage");
    expect(body.status).toBe("exhausted");
    expect(body.token_windows[0].used_tokens).toBe(1100);
    expect(body.daily_requests.used_today).toBe(1);

    const ctx = await getKeyAccessContext(req);
    const blocked = await enforceKeyAccess(ctx, "opencode/deepseek");
    expect(blocked.status).toBe(429);

    // Resetting usage restores active status without deleting history
    const reset = await updateApiKey(key.id, {
      limits: { ...key.limits, usageResetAt: new Date(Date.now() + 1000).toISOString() },
    });
    const afterReset = await getApiKeyQuotaStatus(reset, new Date(Date.now() + 2000));
    expect(afterReset.status).toBe("active");
    expect(afterReset.daily_tokens.used_today).toBe(0);

    // Expiration returns 401
    await updateApiKey(key.id, {
      limits: { ...key.limits, expiresAt: "2020-01-01T00:00:00.000Z" },
    });
    const expiredCtx = await getKeyAccessContext(req);
    const expiredRes = await enforceKeyAccess(expiredCtx, "opencode/deepseek");
    expect(expiredRes.status).toBe(401);
  });
});
