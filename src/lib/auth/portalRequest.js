import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { PORTAL_COOKIE, getPortalSessionFromToken } from "./portalSession";
import { getPortalUserById, sanitizePortalUser } from "@/lib/db/repos/portalRepo";

export async function getAuthenticatedPortalUserWithHash() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PORTAL_COOKIE)?.value;
  if (!token) return null;
  const session = await getPortalSessionFromToken(token);
  if (!session?.portalUserId) return null;
  const user = await getPortalUserById(session.portalUserId);
  if (!user || !user.isActive) return null;
  return user;
}

export async function getAuthenticatedPortalUser() {
  const user = await getAuthenticatedPortalUserWithHash();
  return sanitizePortalUser(user);
}

export function unauthorizedPortalResponse() {
  return NextResponse.json({ error: "Portal login required" }, { status: 401 });
}
