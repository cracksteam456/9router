import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "@/lib/dataDir";
import { shouldUseSecureCookie } from "./dashboardSession";

export const PORTAL_COOKIE = "portal_token";
const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;

function loadPortalJwtSecret() {
  if (process.env.PORTAL_JWT_SECRET) return process.env.PORTAL_JWT_SECRET;
  const file = path.join(DATA_DIR, "portal-jwt-secret");
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {}
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(file, generated, { mode: 0o600 });
  return generated;
}

const PORTAL_SECRET = new TextEncoder().encode(loadPortalJwtSecret());

export async function hashPortalPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPortalPassword(password, hash) {
  if (!password || !hash) return false;
  return bcrypt.compare(password, hash);
}

export async function createPortalAuthToken(user) {
  return new SignJWT({
    portalUserId: user.id,
    email: user.email,
    role: user.role || "user",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(PORTAL_SECRET);
}

export async function getPortalSessionFromToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, PORTAL_SECRET);
    if (!payload?.portalUserId) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function setPortalAuthCookie(cookieStore, request, user) {
  const token = await createPortalAuthToken(user);
  cookieStore.set(PORTAL_COOKIE, token, {
    httpOnly: true,
    secure: shouldUseSecureCookie(request),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export function clearPortalAuthCookie(cookieStore) {
  cookieStore.delete(PORTAL_COOKIE);
}
