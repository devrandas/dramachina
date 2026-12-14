import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyRequestSignature } from "@/lib/crypto";

const rateLimit = new Map<string, { count: number; startTime: number }>();

const STREAM_PROXY_PREFIXES = [
  "/api/proxy/video",
  "/api/proxy/warmup",
  "/api/dramabox/decrypt-stream",
  "/api/goodshort/stream-proxy",
  "/api/goodshort/ts-proxy",
  "/api/flickreels/hls",
  "/api/shortmax/hls",
];

const BLOCKED_UA_PATTERN =
  /\b(curl|wget|python-requests|python-urllib|httpx|aiohttp|scrapy|go-http-client|axios|node-fetch|undici|postmanruntime|insomnia|libwww-perl|httpclient|java\/)\b/i;

function getClientIp(request: NextRequest): string {
  const raw =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1";
  return raw === "::1" ? "127.0.0.1" : raw;
}

function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateLimit.size > 2000) {
    for (const [k, v] of rateLimit.entries()) {
      if (now - v.startTime > windowMs) rateLimit.delete(k);
    }
  }
  const existing = rateLimit.get(key);
  if (!existing || now - existing.startTime > windowMs) {
    rateLimit.set(key, { count: 1, startTime: now });
    return true;
  }
  existing.count++;
  return existing.count <= limit;
}

function forbiddenResponse(message = "Forbidden") {
  return new NextResponse(
    JSON.stringify({ success: false, message, error: "Akses ditolak." }),
    { status: 403, headers: { "content-type": "application/json" } }
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!pathname.startsWith("/api")) return NextResponse.next();

  const ua = request.headers.get("user-agent") || "";
  if (!ua.trim() || BLOCKED_UA_PATTERN.test(ua)) {
    return forbiddenResponse("Automated access blocked");
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return forbiddenResponse("Cross-site access blocked");
  }

  const origin = request.headers.get("origin");
  const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const host = rawHost?.split(",")[0]?.trim();
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return forbiddenResponse("Origin mismatch");
    } catch {
      return forbiddenResponse("Invalid origin");
    }
  }

  const isStreamProxy = STREAM_PROXY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isAdminApi = pathname.startsWith("/api/admin/");

  // Admin routes use their own HTTP-only signed session cookie, not the public API signature.
  if (!isStreamProxy && !isAdminApi) {
    const ts = request.headers.get("x-sd-ts");
    const nonce = request.headers.get("x-sd-nonce");
    const sig = request.headers.get("x-sd-sig");
    if (!verifyRequestSignature(`${pathname}${search}`, ts, nonce, sig)) {
      return forbiddenResponse("Invalid request signature");
    }
  }

  const ip = getClientIp(request);
  const bucketKey = isStreamProxy ? `stream:${ip}` : isAdminApi ? `admin:${ip}` : `api:${ip}`;
  const limit = isStreamProxy ? 300 : isAdminApi ? 30 : 100;
  if (!checkRateLimit(bucketKey, limit, 60 * 1000)) {
    return new NextResponse(
      JSON.stringify({
        success: false,
        message: "Too Many Requests",
        error: "Terlalu banyak permintaan. Mohon tunggu sebentar.",
      }),
      { status: 429, headers: { "content-type": "application/json" } }
    );
  }

  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
