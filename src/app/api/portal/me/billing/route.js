import { NextResponse } from "next/server";
import { getAuthenticatedPortalUser, unauthorizedPortalResponse } from "@/lib/auth/portalRequest";
import { purchasePlanWithWallet, redeemCodeForUser } from "@/lib/db/repos/portalRepo";

export async function POST(request) {
  const user = await getAuthenticatedPortalUser();
  if (!user) return unauthorizedPortalResponse();

  try {
    const body = await request.json();
    if (body.action === "redeem") {
      const result = await redeemCodeForUser(user.id, body.code);
      return NextResponse.json({ ok: true, ...result });
    }
    if (body.action === "buy-plan") {
      const result = await purchasePlanWithWallet(user.id, body.planId);
      return NextResponse.json({ ok: true, ...result });
    }
    return NextResponse.json({ error: "Invalid billing action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Billing action failed" }, { status: 400 });
  }
}
