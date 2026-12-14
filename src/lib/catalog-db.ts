import { getD1 } from "@/lib/d1";

type Section = "trending" | "foryou";

type CatalogRow = {
  collection_id: string;
  title: string;
  description: string | null;
  total_episodes: number;
  views: number;
  categories: string | null;
  tags_json: string;
  is_limited_free: number;
  label_hot: number;
  label_new: number;
  cover: string;
};

export async function readManualCatalog(
  section: Section,
  offset = 0,
  limit = 100
): Promise<{ has_more: boolean; cursor: string | null; collections: Array<Record<string, unknown>> } | null> {
  try {
    const db = getD1();
    const countRow = await db.prepare(
      "SELECT COUNT(*) AS total FROM drama_catalog WHERE section = ? AND is_published = 1"
    ).bind(section).first<{ total: number }>();
    const total = Number(countRow?.total || 0);
    if (!total) return null;

    const rows = await db.prepare(
      "SELECT collection_id, title, description, total_episodes, views, categories, tags_json, is_limited_free, label_hot, label_new, cover FROM drama_catalog WHERE section = ? AND is_published = 1 ORDER BY sort_order ASC, created_at ASC LIMIT ? OFFSET ?"
    ).bind(section, limit, Math.max(0, offset)).all<CatalogRow>();

    const collections = (rows.results || []).map((row) => {
      let tags: string[] = [];
      try {
        const parsed = JSON.parse(row.tags_json || "[]");
        if (Array.isArray(parsed)) tags = parsed.map(String);
      } catch { /* keep an empty tag list for malformed legacy rows */ }
      return {
        collection_id: row.collection_id,
        title: row.title,
        description: row.description,
        total_episodes: Number(row.total_episodes || 0),
        views: Number(row.views || 0),
        categories: row.categories || "",
        tags,
        is_limited_free: Boolean(row.is_limited_free),
        label_hot: Boolean(row.label_hot),
        label_new: Boolean(row.label_new),
        cover: row.cover,
      };
    });

    const nextOffset = offset + collections.length;
    return {
      has_more: nextOffset < total,
      cursor: nextOffset < total ? String(nextOffset) : null,
      collections,
    };
  } catch (error) {
    console.error("Manual D1 catalog unavailable; using upstream API:", error);
    return null;
  }
}
