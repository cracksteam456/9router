import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPortalUserByEmail, sanitizePortalUser } from "@/lib/db/repos/portalRepo";
import { verifyPortalPassword, setPortalAuthCookie } from "@/lib/auth/portalSession";

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const user = await getPortalUserByEmail(email);
    if (!user || !(await verifyPortalPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    if (!user.isActive) {
      return NextResponse.json({ error: "This account has been suspended" }, { status: 403 });
    }

    const cookieStore = await cookies();
    await setPortalAuthCookie(cookieStore, request, user);

    return NextResponse.json({ user: sanitizePortalUser(user) });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Login failed" }, { status: 500 });
  }
}
