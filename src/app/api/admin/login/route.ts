import { NextRequest, NextResponse } from "next/server";
import {
  adminConfigurationReady,
  createAdminSession,
  setAdminCookie,
  verifyAdminCredentials,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  if (!adminConfigurationReady()) {
    return NextResponse.json(
      { error: "Admin belum dikonfigurasi. Tambahkan ADMIN_EMAIL, ADMIN_PASSWORD, dan ADMIN_SESSION_SECRET di Cloudflare." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json() as { email?: string; password?: string };
    const email = String(body.email || "");
    const password = String(body.password || "");
    if (!(await verifyAdminCredentials(email, password))) {
      return NextResponse.json({ error: "Email atau password salah." }, { status: 401 });
    }

    const token = await createAdminSession(email.trim());
    const response = NextResponse.json({ ok: true });
    setAdminCookie(response, token);
    return response;
  } catch {
    return NextResponse.json({ error: "Permintaan login tidak valid." }, { status: 400 });
  }
}
