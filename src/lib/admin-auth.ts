import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "drax_admin_session";
const SESSION_SECONDS = 60 * 60 * 8;
const encoder = new TextEncoder();

type AdminEnv = {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_SESSION_SECRET?: string;
};

function getAdminEnv(): AdminEnv {
  let cloudflareEnv: AdminEnv = {};
  try {
    const context = getCloudflareContext() as unknown as { env?: AdminEnv };
    cloudflareEnv = context.env || {};
  } catch {
    // Local development may use .env.local instead of Worker bindings.
  }

  // OpenNext exposes Worker runtime variables and secrets through process.env.
  // Keep Cloudflare bindings as a fallback for compatible deployments.
  return { ...cloudflareEnv, ...(process.env as AdminEnv) };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function sign(value: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const leftBytes = new Uint8Array(left);
  const rightBytes = new Uint8Array(right);
  let mismatch = 0;
  for (let i = 0; i < leftBytes.length; i++) mismatch |= leftBytes[i] ^ rightBytes[i];
  return mismatch === 0;
}

export function adminConfigurationReady(): boolean {
  const env = getAdminEnv();
  return Boolean(
    env.ADMIN_EMAIL &&
    env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 12 &&
    env.ADMIN_SESSION_SECRET && env.ADMIN_SESSION_SECRET.length >= 32
  );
}

export async function verifyAdminCredentials(email: string, password: string): Promise<boolean> {
  const env = getAdminEnv();
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return false;
  const [emailMatches, passwordMatches] = await Promise.all([
    constantTimeEqual(email.trim().toLowerCase(), env.ADMIN_EMAIL.trim().toLowerCase()),
    constantTimeEqual(password, env.ADMIN_PASSWORD),
  ]);
  return emailMatches && passwordMatches;
}

export async function createAdminSession(email: string): Promise<string> {
  const secret = getAdminEnv().ADMIN_SESSION_SECRET;
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is not configured.");
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = toBase64Url(encoder.encode(JSON.stringify({ email, exp: expiresAt })));
  const signature = toBase64Url(await sign(payload, secret));
  return `${payload}.${signature}`;
}

export async function isAdminRequest(request: NextRequest | Request): Promise<boolean> {
  const env = getAdminEnv();
  const secret = env.ADMIN_SESSION_SECRET;
  if (!secret || !env.ADMIN_EMAIL) return false;
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return false;

  const token = cookie.slice(COOKIE_NAME.length + 1);
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;

  try {
    const expected = toBase64Url(await sign(payload, secret));
    if (!(await constantTimeEqual(signature, expected))) return false;
    const decoded = new TextDecoder().decode(fromBase64Url(payload));
    const session = JSON.parse(decoded) as { email?: string; exp?: number };
    return Boolean(
      session.email &&
      session.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase() &&
      typeof session.exp === "number" &&
      session.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export function setAdminCookie(response: NextResponse, token: string): void {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export function clearAdminCookie(response: NextResponse): void {
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}
