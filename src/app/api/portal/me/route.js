import { NextResponse } from "next/server";
import { getAuthenticatedPortalUser, getAuthenticatedPortalUserWithHash, unauthorizedPortalResponse } from "@/lib/auth/portalRequest";
import { hashPortalPassword, verifyPortalPassword } from "@/lib/auth/portalSession";
import {
  getPortalUserUsageSummary,
  getUserApiKeys,
  getUserTransactions,
  updatePortalUser,
} from "@/lib/db/repos/portalRepo";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthenticatedPortalUser();
  if (!user) return unauthorizedPortalResponse();

  const summary = await getPortalUserUsageSummary(user.id, new Date());
  const keys = await getUserApiKeys(user.id);
  const transactions = await getUserTransactions(user.id);

  return NextResponse.json({
    ...summary,
    keys: keys.map((k) => ({
      ...k,
      spend_30d: Number((summary.per_key_spend_30d?.[k.key] || 0).toFixed(4)),
    })),
    transactions,
  });
}

export async function PATCH(request) {
  const user = await getAuthenticatedPortalUserWithHash();
  if (!user) return unauthorizedPortalResponse();

  try {
    const body = await request.json();
    const patch = {};

    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (typeof body.useWalletAfterLimits === "boolean") {
      patch.useWalletAfterLimits = body.useWalletAfterLimits;
    }
    if (body.newPassword) {
      if (String(body.newPassword).length < 6) {
        return NextResponse.json({ error: "New password must be at least 6 characters" }, { status: 400 });
      }
      if (!(await verifyPortalPassword(body.currentPassword || "", user.passwordHash))) {
        return NextResponse.json({ error: "Current password is incorrect" }, { status: 403 });
      }
      patch.passwordHash = await hashPortalPassword(body.newPassword);
    }

    const updated = await updatePortalUser(user.id, patch);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Update failed" }, { status: 500 });
  }
}
