import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createPortalUser, getPortalUserByEmail } from "@/lib/db/repos/portalRepo";
import { hashPortalPassword, setPortalAuthCookie } from "@/lib/auth/portalSession";
import { getConsistentMachineId } from "@/shared/utils/machineId";

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const existing = await getPortalUserByEmail(email);
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const passwordHash = await hashPortalPassword(password);
    const machineId = await getConsistentMachineId().catch(() => "portal");
    const user = await createPortalUser({ email, name, passwordHash, machineId });

    const cookieStore = await cookies();
    await setPortalAuthCookie(cookieStore, request, user);

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Registration failed" }, { status: 500 });
  }
}
