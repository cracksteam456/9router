// Per-API-key access control for the /v1/* inference keys.
//
// Two modes per key: UNRESTRICTED (default — exactly today's behaviour) or
// RESTRICTED, where the key may call ONLY the combos and models in its allow
// list. No wildcards, no deny mode. Matching is exact and case-insensitive, on
// RESOLVED identities, so every spelling that routes to the same target is
// treated the same and no spelling can route somewhere the list does not name:
//
//   * a request that routes as a combo (getComboModels — the lookup routing
//     itself uses) is allowed iff that combo's name is listed;
//   * a request that routes to a model is allowed iff its resolved
//     `providerId/model` equals the resolved `providerId/model` of a listed
//     model entry. So `cx/gpt-5`, `codex/gpt-5` and an alias that points there
//     are one target; a raw string that merely looks like a listed entry but
//     routes elsewhere (e.g. `MAIN` when the combo is `Main`, which routes to
//     `openai/MAIN`) is not;
//   * search/fetch (provider IS the model) are allowed iff the resolved
//     provider id is listed, or the request is a listed combo.
//
// An allowed combo grants its members when they are reached THROUGH that combo
// (the check runs once, on the requested target, before combo expansion). It
// does not grant calling a member directly by name — that needs its own entry.
// The check runs before any credential lookup, so a denied request never
// touches a provider account.
import { getApiKeyByKey, getApiKeyQuotaStatus, getApiKeyTokenUsage } from "@/lib/db/repos/apiKeysRepo.js";
import { getPortalUserUsageSummary } from "@/lib/db/repos/portalRepo.js";
import { hasAnyKeyLimit } from "@/shared/utils/keyLimits.js";
import { isFreeModelId } from "@/shared/utils/portalPlans.js";
import { getCombos } from "@/lib/db/repos/combosRepo.js";
import { getModelInfo, getComboModels } from "./model.js";
import { resolveProviderId } from "@/shared/constants/providers.js";
import {
  KEY_ACCESS_COMBO_OWNER,
  KEY_ACCESS_PROVIDER_AS_MODEL_KINDS,
  keyAccessDeniedMessage,
} from "@/shared/constants/keyAccess.js";
import { errorResponse } from "open-sse/utils/error.js";
import { HTTP_STATUS } from "open-sse/config/runtimeConfig.js";
import * as log from "../utils/logger.js";

const lower = (s) => String(s).toLowerCase();
const canonicalModel = (provider, model) => lower(`${provider}/${model}`);

/**
 * The client key, read from the same places and in the same order as the
 * middleware (src/dashboardGuard.js) reads the key it authorizes a remote
 * /v1 call with: Bearer, x-api-key, x-goog-api-key, ?key=. Handlers' own
 * extractApiKey() only reads the first two, so using it here would let a
 * restricted key sent as x-goog-api-key look like "no key" (= unrestricted).
 */
export function extractClientApiKey(request) {
  const headers = request?.headers;
  if (!headers?.get) return null;
  const auth = headers.get("Authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const xApiKey = headers.get("x-api-key");
  if (xApiKey) return xApiKey;
  const googKey = headers.get("x-goog-api-key");
  if (googKey) return googKey;
  try {
    return new URL(request.url).searchParams.get("key") || null;
  } catch {
    return null;
  }
}

/**
 * Access context for the request's key, or null when the request is
 * unrestricted (no key, unknown key, or a key whose access is unrestricted).
 * Keys are only authenticated elsewhere (middleware / requireApiKey); this only
 * decides what an identified key may call.
 */
export async function getKeyAccessContext(request) {
  const apiKey = extractClientApiKey(request);
  if (!apiKey) return null;
  const record = await getApiKeyByKey(apiKey);
  if (!record) return null;
  const restricted = record.access?.restricted === true;
  const hasLimits = hasAnyKeyLimit(record.limits) || Boolean(record.userId);
  if (!restricted && !hasLimits) return null;
  return {
    keyId: record.id,
    keyName: record.name || record.id,
    allow: record.access.allow || [],
    restricted,
    limitedKey: hasLimits ? record : null,
    _sets: null,
  };
}

async function enforceKeyLimits(ctx, requestedModel = "") {
  const record = ctx?.limitedKey;
  if (!record) return null;
  if (!record.isActive) return errorResponse(401, "API key is paused");
  const now = new Date();
  const limits = record.limits || {};
  const { expiresAt, tokenLimit, dailyTokenLimit, dailyRequestLimit, shortWindowTokens } = limits;
  if (expiresAt && now >= new Date(expiresAt)) return errorResponse(401, "API key expired");

  if (record.userId) {
    const summary = await getPortalUserUsageSummary(record.userId, now);
    if (!summary || !summary.user?.isActive) {
      return errorResponse(401, "User account is inactive");
    }
    const keySpend = Number(summary.per_key_spend_30d?.[record.key] || 0);
    if (limits.monthlySpendUsd != null && keySpend >= Number(limits.monthlySpendUsd)) {
      return errorResponse(429, "API key monthly spending cap reached");
    }
    const user = summary.user;
    const isFree = isFreeModelId(requestedModel);
    if (isFree) {
      if (summary.daily_free_tokens.used_today >= summary.daily_free_tokens.limit_per_day) {
        if (!(user.useWalletAfterLimits && user.walletBalance > 0)) {
          return errorResponse(429, "Daily free-model token quota exhausted", {
            "Retry-After": String(summary.daily_free_tokens.resets_in_sec || 3600),
          });
        }
      }
    } else {
      if (user.plan === "free") {
        if (user.walletBalance <= 0) {
          return errorResponse(429, "Free plan covers free models only. Upgrade plan or top up wallet.");
        }
      } else {
        for (const w of summary.windows || []) {
          if (w.limit_usd > 0 && w.used_usd >= w.limit_usd) {
            if (!(user.useWalletAfterLimits && user.walletBalance > 0)) {
              const retryAfter = w.resets_in_sec > 0 ? { "Retry-After": String(w.resets_in_sec) } : null;
              return errorResponse(429, `Plan ${w.kind} limit reached`, retryAfter);
            }
          }
        }
      }
    }
  }

  const hasExtendedCaps = dailyTokenLimit != null || dailyRequestLimit != null || shortWindowTokens != null;
  if (!hasExtendedCaps) {
    if (tokenLimit == null) return null;
    const { used, resetsAt } = await getApiKeyTokenUsage(record, now);
    if (used < tokenLimit) return null;
    const retryAfter = resetsAt && Math.ceil((Date.parse(resetsAt) - now.getTime()) / 1000);
    return errorResponse(429, "API key token budget exhausted", retryAfter ? { "Retry-After": String(retryAfter) } : null);
  }

  const quota = await getApiKeyQuotaStatus(record, now);
  for (const tw of quota.token_windows || []) {
    if (tw.used_tokens >= tw.limit_tokens) {
      const retryAfter = tw.resets_in_sec > 0 ? { "Retry-After": String(tw.resets_in_sec) } : null;
      return errorResponse(429, `API key ${tw.kind} token window exhausted`, retryAfter);
    }
  }
  if (quota.daily_requests?.limit_per_day != null && quota.daily_requests.used_today >= quota.daily_requests.limit_per_day) {
    const retryAfter = quota.daily_requests.resets_in_sec > 0 ? { "Retry-After": String(quota.daily_requests.resets_in_sec) } : null;
    return errorResponse(429, "API key daily request limit reached", retryAfter);
  }
  if (quota.daily_tokens?.limit_per_day != null && quota.daily_tokens.used_today >= quota.daily_tokens.limit_per_day) {
    const retryAfter = quota.daily_tokens.resets_in_sec > 0 ? { "Retry-After": String(quota.daily_tokens.resets_in_sec) } : null;
    return errorResponse(429, "API key daily token budget exhausted", retryAfter);
  }
  if (quota.period_tokens?.limit != null && quota.period_tokens.used >= quota.period_tokens.limit) {
    const retryAfter = quota.period_tokens.resets_at
      ? Math.max(1, Math.ceil((Date.parse(quota.period_tokens.resets_at) - now.getTime()) / 1000))
      : null;
    return errorResponse(429, "API key token budget exhausted", retryAfter ? { "Retry-After": String(retryAfter) } : null);
  }
  return null;
}

// Resolve the allow list once per request: combo names, resolved model ids,
// and resolved provider ids (for provider-as-model kinds).
async function getAllowSets(ctx) {
  if (ctx._sets) return ctx._sets;
  const comboNames = new Set((await getCombos()).map((c) => lower(c.name)));
  const combos = new Set();
  const models = new Set();
  const providers = new Set();
  for (const entry of ctx.allow) {
    const key = lower(entry);
    if (comboNames.has(key)) {
      combos.add(key);
      continue;
    }
    const info = await getModelInfo(entry);
    if (info?.provider && info.model) models.add(canonicalModel(info.provider, info.model));
    if (!entry.includes("/")) providers.add(lower(resolveProviderId(entry)));
  }
  ctx._sets = { combos, models, providers };
  return ctx._sets;
}

async function isModelStringAllowed(ctx, requested) {
  const sets = await getAllowSets(ctx);
  const info = await getModelInfo(requested);
  // provider null ⇔ an existing combo with no members (routes nowhere).
  if (!info?.provider) return sets.combos.has(lower(requested));
  return sets.models.has(canonicalModel(info.provider, info.model));
}

export function keyAccessDeniedResponse(ctx, requested) {
  log.warn("AUTH", `key-access: key "${ctx.keyName}" denied "${requested}"`);
  return errorResponse(HTTP_STATUS.FORBIDDEN, keyAccessDeniedMessage(requested));
}

/**
 * Gate for endpoints whose `model` may be a combo or a model (chat, image, tts).
 * Call with the requested string BEFORE combo expansion.
 * @returns {Promise<Response|null>} a 403 Response, or null when allowed.
 */
export async function enforceKeyAccess(ctx, requested) {
  const limited = await enforceKeyLimits(ctx, requested);
  if (limited || !ctx || ctx.restricted === false) return limited;
  if (typeof requested !== "string" || !requested) return keyAccessDeniedResponse(ctx, String(requested ?? ""));
  const sets = await getAllowSets(ctx);
  const comboModels = await getComboModels(requested);
  const allowed = comboModels
    ? sets.combos.has(lower(requested))
    : await isModelStringAllowed(ctx, requested);
  return allowed ? null : keyAccessDeniedResponse(ctx, requested);
}

/**
 * Gate for endpoints that resolve a single provider/model themselves
 * (embeddings, stt, systemone, video, Gemini-native TTS). A missing model
 * (e.g. a multipart video body we do not parse) is denied for restricted keys:
 * an unverifiable target is not an allowed one.
 */
export async function enforceKeyAccessResolved(ctx, requested, provider, model) {
  const limited = await enforceKeyLimits(ctx, requested || (provider ? `${provider}/${model ?? ""}` : ""));
  if (limited || !ctx || ctx.restricted === false) return limited;
  const label = requested || (provider ? `${provider}/${model ?? ""}` : "");
  if (!provider || !model) return keyAccessDeniedResponse(ctx, label);
  const sets = await getAllowSets(ctx);
  return sets.models.has(canonicalModel(provider, model)) ? null : keyAccessDeniedResponse(ctx, label);
}

/**
 * Gate for search/fetch, where the provider IS the model.
 * @param {string[]|null} comboModels - routing's own combo resolution for `requested`
 */
export async function enforceKeyAccessProvider(ctx, requested, comboModels) {
  const limited = await enforceKeyLimits(ctx, requested);
  if (limited || !ctx || ctx.restricted === false) return limited;
  if (typeof requested !== "string" || !requested) return keyAccessDeniedResponse(ctx, String(requested ?? ""));
  const sets = await getAllowSets(ctx);
  const allowed = comboModels
    ? sets.combos.has(lower(requested))
    : sets.providers.has(lower(resolveProviderId(requested)));
  return allowed ? null : keyAccessDeniedResponse(ctx, requested);
}

/**
 * Capacity-adapter models are appended by the gateway, not chosen by the
 * client. For a restricted key keep only the adapter models the key may call
 * directly; the original targets (already gated) are always kept. Dropping a
 * model just shortens the fallback list, so combo failover is unaffected.
 */
export async function filterAdapterModels(ctx, augmented, original) {
  if (!ctx || ctx.restricted === false || !Array.isArray(augmented)) return augmented;
  const keep = new Set(original || []);
  const out = [];
  for (const m of augmented) {
    if (keep.has(m) || await isModelStringAllowed(ctx, m)) out.push(m);
    else log.info("AUTH", `key-access: key "${ctx.keyName}" skips adapter model "${m}" (not allowed)`);
  }
  return out;
}

/** /v1/models: a restricted key sees only the combos and models it may call. */
export async function filterModelsListForKey(ctx, list) {
  if (!ctx || ctx.restricted === false || !Array.isArray(list)) return list;
  const sets = await getAllowSets(ctx);
  const out = [];
  for (const entry of list) {
    if (!entry?.id) continue;
    if (entry.owned_by === KEY_ACCESS_COMBO_OWNER) {
      if (sets.combos.has(lower(entry.id))) out.push(entry);
      continue;
    }
    const info = await getModelInfo(entry.id);
    if (!info?.provider) continue;
    if (KEY_ACCESS_PROVIDER_AS_MODEL_KINDS.includes(entry.kind)) {
      if (sets.providers.has(lower(info.provider))) out.push(entry);
      continue;
    }
    if (sets.models.has(canonicalModel(info.provider, info.model))) out.push(entry);
  }
  return out;
}
