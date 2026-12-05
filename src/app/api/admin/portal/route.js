import { NextResponse } from "next/server";
import {
  adminAdjustUserWallet,
  createRedeemCode,
  listPortalUsers,
  listRedeemCodes,
  updatePortalUser,
} from "@/lib/db/repos/portalRepo";

export const dynamic = "force-dynamic";

export async function GET() {
  const [users, redeemCodes] = await Promise.all([listPortalUsers(), listRedeemCodes()]);
  return NextResponse.json({ users, redeemCodes });
}

export async function POST(request) {
  try {
    const body = await request.json();
    if (body.action === "adjust-wallet") {
      const result = await adminAdjustUserWallet(body.userId, body.amount, body.description);
      return NextResponse.json({ ok: true, ...result });
    }
    if (body.action === "set-plan") {
      const days = Math.max(1, Number(body.durationDays || 30));
      const expiresAt = body.plan === "free" ? null : new Date(Date.now() + days * 86400 * 1000).toISOString();
      const user = await updatePortalUser(body.userId, { plan: body.plan, planExpiresAt: expiresAt });
      return NextResponse.json({ ok: true, user });
    }
    if (body.action === "toggle-user") {
      const user = await updatePortalUser(body.userId, { isActive: Boolean(body.isActive) });
      return NextResponse.json({ ok: true, user });
    }
    if (body.action === "create-redeem") {
      const created = await createRedeemCode({
        kind: body.kind || "wallet",
        amount: Number(body.amount || 5),
        plan: body.plan || null,
        durationDays: Number(body.durationDays || 30),
        maxUses: Number(body.maxUses || 1),
        code: body.code || null,
      });
      return NextResponse.json({ ok: true, redeemCode: created }, { status: 201 });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Admin action failed" }, { status: 400 });
  }
}
