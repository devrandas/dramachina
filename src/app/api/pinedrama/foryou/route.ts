import { NextRequest } from "next/server";
import { encryptedResponse, getRequestLanguage } from "@/lib/api-utils";
import { readManualCatalog } from "@/lib/catalog-db";

const UPSTREAM_API = process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.sansekai.my.id/api";

export async function GET(req: NextRequest) {
  try {
    const cursor = req.nextUrl.searchParams.get("cursor") || "1";
    const lang = getRequestLanguage(req);
    // The provider's first-page cursor is "1"; our D1 pagination uses zero-based offsets.
    const offset = cursor === "1" ? 0 : /^\d+$/.test(cursor) ? Number(cursor) : 0;
    const manual = await readManualCatalog("foryou", offset, 16);

    if (manual) return encryptedResponse(manual);

    const res = await fetch(
      `${UPSTREAM_API}/pinedrama/foryou?cursor=${encodeURIComponent(cursor)}&lang=${lang}`,
      {
        cache: "no-store",
        headers: { "User-Agent": "okhttp/4.12.0" },
      }
    );

    if (!res.ok) throw new Error(`Failed to fetch pinedrama foryou: ${res.status}`);
    return encryptedResponse(await res.json());
  } catch (error) {
    console.error("PineDrama foryou fetch error:", error);
    return encryptedResponse(
      { status: 500, message: "Failed to fetch from PineDrama", data: null },
      500
    );
  }
}
