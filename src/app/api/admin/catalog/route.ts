import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { getD1, type D1Statement } from "@/lib/d1";

type Section = "trending" | "foryou";
type Collection = {
  collection_id: string;
  title: string;
  description?: string | null;
  total_episodes?: number;
  views?: number;
  categories?: string;
  tags?: string[];
  is_limited_free?: boolean;
  label_hot?: boolean;
  label_new?: boolean;
  cover: string;
};

function validSection(value: string): value is Section {
  return value === "trending" || value === "foryou";
}

function parseCollections(input: unknown): Collection[] {
  const source = Array.isArray(input)
    ? input
    : input && typeof input === "object" && Array.isArray((input as { collections?: unknown }).collections)
      ? (input as { collections: unknown[] }).collections
      : null;
  if (!source) throw new Error("JSON harus berupa array drama atau object yang memiliki properti collections.");
  if (source.length < 1 || source.length > 500) throw new Error("Jumlah drama harus antara 1 sampai 500.");

  return source.map((raw, index) => {
    if (!raw || typeof raw !== "object") throw new Error(`Data drama nomor ${index + 1} tidak valid.`);
    const item = raw as Record<string, unknown>;
    const collection_id = String(item.collection_id || "").trim();
    const title = String(item.title || "").trim();
    const cover = String(item.cover || "").trim();
    if (!collection_id || !title || !cover) {
      throw new Error(`Drama nomor ${index + 1} wajib memiliki collection_id, title, dan cover.`);
    }
    let coverUrl: URL;
    try { coverUrl = new URL(cover); } catch { throw new Error(`URL cover drama nomor ${index + 1} tidak valid.`); }
    if (coverUrl.protocol !== "https:") throw new Error(`Cover drama nomor ${index + 1} harus menggunakan HTTPS.`);

    const tags = Array.isArray(item.tags)
      ? item.tags.map((tag) => String(tag).slice(0, 80)).slice(0, 30)
      : [];
    return {
      collection_id: collection_id.slice(0, 100),
      title: title.slice(0, 300),
      description: item.description == null ? null : String(item.description).slice(0, 3000),
      total_episodes: Math.max(0, Math.min(10000, Number(item.total_episodes) || 0)),
      views: Math.max(0, Math.min(2_000_000_000, Number(item.views) || 0)),
      categories: String(item.categories || "").slice(0, 500),
      tags,
      is_limited_free: Boolean(item.is_limited_free),
      label_hot: Boolean(item.label_hot),
      label_new: Boolean(item.label_new),
      cover,
    };
  });
}

async function importCollections(section: Section, items: Collection[], source: "manual" | "api") {
  const db = getD1();
  const statements: D1Statement[] = items.map((item, index) =>
    db.prepare(`INSERT INTO drama_catalog
      (section, collection_id, title, description, total_episodes, views, categories, tags_json,
       is_limited_free, label_hot, label_new, cover, sort_order, source, is_published, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
      ON CONFLICT(section, collection_id) DO UPDATE SET
       title=excluded.title, description=excluded.description, total_episodes=excluded.total_episodes,
       views=excluded.views, categories=excluded.categories, tags_json=excluded.tags_json,
       is_limited_free=excluded.is_limited_free, label_hot=excluded.label_hot,
       label_new=excluded.label_new, cover=excluded.cover, sort_order=excluded.sort_order,
       source=excluded.source, is_published=1, updated_at=datetime('now')`
    ).bind(
      section, item.collection_id, item.title, item.description, item.total_episodes, item.views,
      item.categories, JSON.stringify(item.tags), item.is_limited_free ? 1 : 0,
      item.label_hot ? 1 : 0, item.label_new ? 1 : 0, item.cover, index, source
    )
  );
  for (let index = 0; index < statements.length; index += 50) {
    await db.batch(statements.slice(index, index + 50));
  }
  await db.prepare(
    "INSERT INTO admin_audit_log (actor_email, action, detail) VALUES (?, ?, ?)"
  ).bind("admin", "catalog_import", JSON.stringify({ section, source, count: items.length })).run();
}

export async function GET(request: NextRequest) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const rows = await getD1().prepare(
      "SELECT section, collection_id, title, total_episodes, views, cover, source, is_published, updated_at FROM drama_catalog ORDER BY section, sort_order, created_at DESC LIMIT 500"
    ).all();
    return NextResponse.json({ items: rows.results || [] });
  } catch (error) {
    console.error("Admin catalog read error:", error);
    return NextResponse.json({ error: "Tidak dapat membaca katalog. Pastikan migrasi D1 sudah dijalankan." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json() as {
      section?: string;
      mode?: "manual" | "api";
      json?: unknown;
      endpoint?: string;
    };
    const section = body.section;
    if (!section || !validSection(section)) {
      return NextResponse.json({ error: "Pilih bagian Trending atau For You." }, { status: 400 });
    }

    let input: unknown;
    let source: "manual" | "api" = "manual";
    if (body.mode === "api") {
      let endpoint: URL;
      try { endpoint = new URL(String(body.endpoint || "")); }
      catch { return NextResponse.json({ error: "URL API tidak valid." }, { status: 400 }); }
      if (
        endpoint.protocol !== "https:" ||
        endpoint.hostname !== "api.sansekai.my.id" ||
        !/^\/api\/pinedrama\/(trending|foryou)$/.test(endpoint.pathname)
      ) {
        return NextResponse.json({ error: "API hanya boleh dari endpoint resmi PineDrama api.sansekai.my.id." }, { status: 400 });
      }
      if (!endpoint.pathname.endsWith(`/${section}`)) {
        return NextResponse.json({ error: "Endpoint API harus sesuai dengan bagian katalog yang dipilih." }, { status: 400 });
      }

      const collections: unknown[] = [];
      let hasMore = false;
      let nextCursor: string | null = null;
      let lastCursor = "";
      for (let page = 0; page < 20 && collections.length < 500; page++) {
        const response = await fetch(endpoint.toString(), {
          cache: "no-store",
          headers: { "User-Agent": "okhttp/4.12.0", accept: "application/json" },
        });
        if (!response.ok) {
          return NextResponse.json({ error: `API PineDrama merespons HTTP ${response.status}.` }, { status: 502 });
        }
        const pageData = await response.json() as { collections?: unknown[]; has_more?: boolean; cursor?: string | null };
        if (Array.isArray(pageData.collections)) {
          collections.push(...pageData.collections.slice(0, 500 - collections.length));
        }
        hasMore = Boolean(pageData.has_more);
        nextCursor = pageData.cursor || null;
        if (!hasMore || !nextCursor || nextCursor === lastCursor || collections.length >= 500) break;
        lastCursor = nextCursor;
        endpoint.searchParams.set("cursor", nextCursor);
      }
      input = { collections, has_more: hasMore, cursor: nextCursor };
      source = "api";
    } else {
      input = typeof body.json === "string" ? JSON.parse(body.json) : body.json;
    }

    const items = parseCollections(input);
    await importCollections(section, items, source);
    return NextResponse.json({
      ok: true,
      imported: items.length,
      section: section,
      source,
      has_more: Boolean((input as { has_more?: boolean })?.has_more),
      cursor: (input as { cursor?: string })?.cursor || null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import gagal.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const section = request.nextUrl.searchParams.get("section") || "";
  const collectionId = request.nextUrl.searchParams.get("collection_id") || "";
  if (!validSection(section) || !collectionId) {
    return NextResponse.json({ error: "Parameter penghapusan tidak lengkap." }, { status: 400 });
  }
  await getD1().prepare(
    "DELETE FROM drama_catalog WHERE section = ? AND collection_id = ?"
  ).bind(section, collectionId).run();
  return NextResponse.json({ ok: true });
}
