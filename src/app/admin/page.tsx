"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileJson, Film, RefreshCw, Upload, LogOut, Trash2, CheckCircle2, AlertCircle, Database, Link2, Eye, EyeOff } from "lucide-react";

type CatalogItem = {
  section: "trending" | "foryou";
  collection_id: string;
  title: string;
  total_episodes: number;
  views: number;
  cover: string;
  source: string;
  is_published: number;
};

const DEFAULT_ENDPOINT = "https://api.sansekai.my.id/api/pinedrama/trending?lang=id";

export default function AdminPage() {
  const [email, setEmail] = useState("rockstylemelayu@gmail.com");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [mode, setMode] = useState<"manual" | "api">("manual");
  const [section, setSection] = useState<"trending" | "foryou">("trending");
  const [jsonText, setJsonText] = useState("");
  const [endpoint, setEndpoint] = useState(DEFAULT_ENDPOINT);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const parsed = useMemo(() => {
    if (!jsonText.trim()) return { count: 0, valid: false, error: "" };
    try {
      const value = JSON.parse(jsonText);
      const list = Array.isArray(value) ? value : value?.collections;
      if (!Array.isArray(list)) return { count: 0, valid: false, error: "JSON harus memiliki properti collections atau berupa array." };
      return { count: list.length, valid: list.length > 0, error: "" };
    } catch {
      return { count: 0, valid: false, error: "Format JSON belum valid." };
    }
  }, [jsonText]);

  const loadCatalog = useCallback(async () => {
    const response = await fetch("/api/admin/catalog", { cache: "no-store" });
    if (response.status === 401) {
      setAuthenticated(false);
      return;
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Gagal memuat katalog.");
    setItems(data.items || []);
    setAuthenticated(true);
  }, []);

  useEffect(() => {
    loadCatalog().catch(() => setAuthenticated(false));
  }, [loadCatalog]);

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 503) setConfigured(false);
        throw new Error(data.error || "Login gagal.");
      }
      setAuthenticated(true);
      setPassword("");
      await loadCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function importCatalog() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          section,
          mode,
          ...(mode === "manual" ? { json: jsonText } : { endpoint }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import gagal.");
      setMessage(`${data.imported} drama berhasil disimpan ke D1 pada bagian ${section === "trending" ? "Trending" : "For You"}.`);
      await loadCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(item: CatalogItem) {
    if (!window.confirm(`Hapus "${item.title}" dari katalog?`)) return;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ section: item.section, collection_id: item.collection_id });
      const response = await fetch(`/api/admin/catalog?${query}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menghapus.");
      await loadCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menghapus.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setItems([]);
  }

  async function readFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".json")) {
      setError("Pilih file dengan ekstensi .json.");
      return;
    }
    setJsonText(await file.text());
    setError("");
    setMessage("File JSON berhasil dibaca. Periksa preview sebelum menyimpan.");
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen pt-24 px-4 pb-12 flex items-center justify-center">
        <form onSubmit={handleLogin} className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-2xl space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Film size={28} /></div>
          <div className="text-center">
            <p className="text-sm font-semibold tracking-[0.2em] text-primary">DRAX CONTROL</p>
            <h1 className="mt-2 text-2xl font-bold">Admin Dashboard</h1>
            <p className="mt-2 text-sm text-muted-foreground">Masuk untuk mengelola katalog drama.</p>
          </div>
          {!configured && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Admin belum dikonfigurasi. Tambahkan ADMIN_EMAIL, ADMIN_PASSWORD, dan ADMIN_SESSION_SECRET di Cloudflare Worker Settings → Variables and Secrets.</p>}
          <label className="block space-y-2 text-sm"><span>Email admin</span><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" required className="w-full rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-primary" placeholder="admin@example.com" /></label>
          <label className="block space-y-2 text-sm"><span>Password</span><div className="relative"><input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? "text" : "password"} autoComplete="current-password" required className="w-full rounded-xl border border-border bg-background px-4 py-3 pr-12 outline-none focus:border-primary" placeholder="Password admin" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute inset-y-0 right-0 flex items-center justify-center px-4 text-muted-foreground transition-colors hover:text-foreground" aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div></label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Memeriksa..." : "Masuk Dashboard"}</button>
          <p className="text-center text-xs text-muted-foreground">Akses admin dilindungi session cookie HTTP-only.</p>
        </form>
      </main>
    );
  }

  const trendingCount = items.filter((item) => item.section === "trending").length;
  const foryouCount = items.filter((item) => item.section === "foryou").length;

  return (
    <main className="min-h-screen pt-24 px-4 pb-16">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="text-xs font-bold tracking-[0.22em] text-primary">DRAX CONTROL</p><h1 className="mt-1 text-3xl font-bold">Dashboard Admin</h1><p className="mt-1 text-sm text-muted-foreground">Kelola katalog dan impor data drama.</p></div>
          <button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted"><LogOut size={16} /> Keluar</button>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5"><div className="flex items-center gap-2 text-muted-foreground"><Database size={17} /><span className="text-sm">Total tersimpan</span></div><p className="mt-3 text-3xl font-bold">{items.length}</p><p className="text-xs text-muted-foreground">Drama di database D1</p></div>
          <div className="rounded-2xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Trending</p><p className="mt-3 text-3xl font-bold">{trendingCount}</p><p className="text-xs text-muted-foreground">Drama yang dipublikasikan</p></div>
          <div className="rounded-2xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">For You</p><p className="mt-3 text-3xl font-bold">{foryouCount}</p><p className="text-xs text-muted-foreground">Drama yang dipublikasikan</p></div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-5 sm:p-7 space-y-5">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-primary/15 p-3 text-primary"><FileJson size={22} /></div><div><h2 className="text-xl font-bold">JSON Generator</h2><p className="text-sm text-muted-foreground">Impor katalog manual atau ambil dari API PineDrama.</p></div></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setMode("manual")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${mode === "manual" ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`}>JSON Manual</button>
            <button onClick={() => setMode("api")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${mode === "api" ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`}>Ambil dari API</button>
          </div>
          <div className="grid gap-4 md:grid-cols-[220px_1fr]">
            <label className="space-y-2 text-sm"><span className="font-medium">Simpan ke bagian</span><select value={section} onChange={(e) => { const next = e.target.value as "trending" | "foryou"; setSection(next); setEndpoint(`https://api.sansekai.my.id/api/pinedrama/${next}?lang=id`); }} className="w-full rounded-xl border border-border bg-background px-3 py-3"><option value="trending">Trending</option><option value="foryou">For You</option></select></label>
            {mode === "api" ? (
              <label className="space-y-2 text-sm"><span className="font-medium">Endpoint API PineDrama</span><div className="flex gap-2"><Link2 className="mt-3 shrink-0 text-muted-foreground" size={18} /><input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-3 text-sm" /></div><span className="text-xs text-muted-foreground">Hanya domain API PineDrama yang diizinkan.</span></label>
            ) : (
              <div className="space-y-2 text-sm"><span className="font-medium">Unggah file JSON</span><label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-3 hover:border-primary"><Upload size={17} /> Pilih file .json<input type="file" accept=".json,application/json" className="hidden" onChange={(e) => readFile(e.target.files?.[0])} /></label></div>
            )}
          </div>
          {mode === "manual" && <label className="block space-y-2 text-sm"><span className="font-medium">Tempel JSON di sini</span><textarea value={jsonText} onChange={(e) => setJsonText(e.target.value)} rows={12} spellCheck={false} placeholder={'{\n  "has_more": true,\n  "cursor": "1",\n  "collections": [ ... ]\n}'} className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-xs leading-6 outline-none focus:border-primary" /><span className="text-xs text-muted-foreground">Mendukung format respons API dengan properti collections atau array drama langsung.</span></label>}
          {mode === "manual" && <div className="flex flex-wrap items-center gap-3 text-sm">{parsed.valid ? <span className="inline-flex items-center gap-2 text-emerald-400"><CheckCircle2 size={16} /> JSON terbaca: {parsed.count} drama</span> : <span className="inline-flex items-center gap-2 text-muted-foreground"><AlertCircle size={16} /> {parsed.error || "Masukkan JSON untuk melihat preview."}</span>}</div>}
          {message && <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
          {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          <div className="flex flex-wrap gap-3"><button onClick={importCatalog} disabled={busy || (mode === "manual" && !parsed.valid)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"><Upload size={17} /> {busy ? "Menyimpan..." : "Validasi & Simpan ke D1"}</button><button onClick={() => { setJsonText(""); setMessage(""); setError(""); }} className="rounded-xl border border-border px-5 py-3 text-sm hover:bg-muted">Bersihkan</button></div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Katalog tersimpan</h2><p className="text-sm text-muted-foreground">Data yang sudah disimpan dan dipublikasikan.</p></div><button onClick={() => loadCatalog().catch((e) => setError(e.message))} className="rounded-xl border border-border p-2 hover:bg-muted" aria-label="Muat ulang"><RefreshCw size={17} /></button></div>
          {items.length === 0 ? <p className="rounded-xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">Belum ada katalog. Impor JSON untuk mulai mengisi Drax.</p> : <div className="space-y-3">{items.map((item) => <div key={item.section + item.collection_id} className="flex items-center gap-3 rounded-2xl border border-border p-3"><img src={item.cover} alt="" className="h-16 w-12 rounded-lg object-cover bg-muted" /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{item.title}</p><p className="text-xs text-muted-foreground">{item.section === "trending" ? "Trending" : "For You"} · {item.total_episodes} episode · {item.source}</p></div><button disabled={busy} onClick={() => deleteItem(item)} className="rounded-lg p-2 text-red-400 hover:bg-red-500/10" aria-label={`Hapus ${item.title}`}><Trash2 size={17} /></button></div>)}</div>}
        </section>
      </div>
    </main>
  );
}
