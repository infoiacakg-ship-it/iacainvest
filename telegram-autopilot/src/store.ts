import { defaultSettings, type Settings } from "./config";

export interface Source {
  title: string;
  url: string;
  publisher: string;
  date: string;
}

export type PostKind = "slot" | "urgent" | "manual";
export type PostStatus = "published" | "pending" | "rejected" | "failed";

export interface PostRecord {
  id: string;
  kind: PostKind;
  slotKey: string | null;
  status: PostStatus;
  headline: string;
  summary: string;
  hashtag: string;
  sources: Source[];
  draft: unknown;
  messageId: number | null;
  localDate: string;
  createdAt: number;
  publishedAt: number | null;
}

export interface SlotState {
  status: "done" | "failed";
  attempts: number;
  note: string | null;
}

export interface Store {
  getKV(key: string): Promise<string | null>;
  setKV(key: string, value: string): Promise<void>;
  deleteKV(key: string): Promise<void>;
  /** Atomically take a lock that expires after ttlMs. Returns true if acquired. */
  tryLock(name: string, nowMs: number, ttlMs: number): Promise<boolean>;
  releaseLock(name: string): Promise<void>;

  getSlot(key: string): Promise<SlotState | null>;
  setSlot(key: string, state: SlotState, nowMs: number): Promise<void>;
  slotsForDate(date: string): Promise<Record<string, SlotState>>;

  savePost(p: PostRecord): Promise<void>;
  getPost(id: string): Promise<PostRecord | null>;
  recentPosts(sinceMs: number, limit: number): Promise<PostRecord[]>;
  postsByStatus(status: PostStatus, limit: number): Promise<PostRecord[]>;
  countPublished(date: string, kind?: PostKind): Promise<number>;
}

const SETTINGS_KEY = "settings";

export async function loadSettings(store: Store, channel: string, model: string): Promise<Settings> {
  const raw = await store.getKV(SETTINGS_KEY);
  const base = defaultSettings(channel, model);
  if (!raw) return base;
  const saved = JSON.parse(raw) as Partial<Settings>;
  return { ...base, ...saved, urgent: { ...base.urgent, ...(saved.urgent ?? {}) }, guide: { ...base.guide, ...(saved.guide ?? {}) } };
}

export async function saveSettings(store: Store, s: Settings): Promise<void> {
  await store.setKV(SETTINGS_KEY, JSON.stringify(s));
}

// ---------- D1 implementation ----------

interface PostRow {
  id: string;
  kind: PostKind;
  slot_key: string | null;
  status: PostStatus;
  headline: string;
  summary: string;
  hashtag: string;
  sources: string;
  draft: string;
  message_id: number | null;
  local_date: string;
  created_at: number;
  published_at: number | null;
}

function rowToPost(r: PostRow): PostRecord {
  return {
    id: r.id,
    kind: r.kind,
    slotKey: r.slot_key,
    status: r.status,
    headline: r.headline,
    summary: r.summary,
    hashtag: r.hashtag,
    sources: JSON.parse(r.sources) as Source[],
    draft: JSON.parse(r.draft),
    messageId: r.message_id,
    localDate: r.local_date,
    createdAt: r.created_at,
    publishedAt: r.published_at,
  };
}

export class D1Store implements Store {
  constructor(private db: D1Database) {}

  async getKV(key: string) {
    const r = await this.db.prepare("SELECT value FROM kv WHERE key = ?").bind(key).first<{ value: string }>();
    return r?.value ?? null;
  }
  async setKV(key: string, value: string) {
    await this.db
      .prepare("INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(key, value)
      .run();
  }
  async deleteKV(key: string) {
    await this.db.prepare("DELETE FROM kv WHERE key = ?").bind(key).run();
  }
  async tryLock(name: string, nowMs: number, ttlMs: number) {
    const key = `lock:${name}`;
    // Take the lock if it is absent or expired; the WHERE clause makes this atomic.
    const res = await this.db
      .prepare(
        "INSERT INTO kv(key, value) VALUES(?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE CAST(kv.value AS INTEGER) < ?3",
      )
      .bind(key, String(nowMs + ttlMs), nowMs)
      .run();
    return (res.meta.changes ?? 0) > 0;
  }
  async releaseLock(name: string) {
    await this.deleteKV(`lock:${name}`);
  }

  async getSlot(key: string) {
    const r = await this.db
      .prepare("SELECT status, attempts, note FROM slots WHERE key = ?")
      .bind(key)
      .first<{ status: "done" | "failed"; attempts: number; note: string | null }>();
    return r ?? null;
  }
  async setSlot(key: string, s: SlotState, nowMs: number) {
    await this.db
      .prepare(
        "INSERT INTO slots(key, status, attempts, updated_at, note) VALUES(?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET status = excluded.status, attempts = excluded.attempts, updated_at = excluded.updated_at, note = excluded.note",
      )
      .bind(key, s.status, s.attempts, nowMs, s.note)
      .run();
  }
  async slotsForDate(date: string) {
    const { results } = await this.db
      .prepare("SELECT key, status, attempts, note FROM slots WHERE key LIKE ?")
      .bind(`${date}@%`)
      .all<{ key: string; status: "done" | "failed"; attempts: number; note: string | null }>();
    const out: Record<string, SlotState> = {};
    for (const r of results) out[r.key] = { status: r.status, attempts: r.attempts, note: r.note };
    return out;
  }

  async savePost(p: PostRecord) {
    await this.db
      .prepare(
        `INSERT INTO posts(id, kind, slot_key, status, headline, summary, hashtag, sources, draft, message_id, local_date, created_at, published_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, headline = excluded.headline, summary = excluded.summary,
           hashtag = excluded.hashtag, sources = excluded.sources, draft = excluded.draft, message_id = excluded.message_id,
           published_at = excluded.published_at`,
      )
      .bind(
        p.id,
        p.kind,
        p.slotKey,
        p.status,
        p.headline,
        p.summary,
        p.hashtag,
        JSON.stringify(p.sources),
        JSON.stringify(p.draft),
        p.messageId,
        p.localDate,
        p.createdAt,
        p.publishedAt,
      )
      .run();
  }
  async getPost(id: string) {
    const r = await this.db.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first<PostRow>();
    return r ? rowToPost(r) : null;
  }
  async recentPosts(sinceMs: number, limit: number) {
    const { results } = await this.db
      .prepare("SELECT * FROM posts WHERE created_at >= ? AND status IN ('published','pending') ORDER BY created_at DESC LIMIT ?")
      .bind(sinceMs, limit)
      .all<PostRow>();
    return results.map(rowToPost);
  }
  async postsByStatus(status: PostStatus, limit: number) {
    const { results } = await this.db
      .prepare("SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC LIMIT ?")
      .bind(status, limit)
      .all<PostRow>();
    return results.map(rowToPost);
  }
  async countPublished(date: string, kind?: PostKind) {
    const q = kind
      ? this.db.prepare("SELECT COUNT(*) AS n FROM posts WHERE local_date = ? AND status = 'published' AND kind = ?").bind(date, kind)
      : this.db.prepare("SELECT COUNT(*) AS n FROM posts WHERE local_date = ? AND status = 'published'").bind(date);
    const r = await q.first<{ n: number }>();
    return r?.n ?? 0;
  }
}

// ---------- In-memory implementation (tests) ----------

export class MemoryStore implements Store {
  kv = new Map<string, string>();
  slots = new Map<string, SlotState>();
  posts = new Map<string, PostRecord>();

  async getKV(key: string) {
    return this.kv.get(key) ?? null;
  }
  async setKV(key: string, value: string) {
    this.kv.set(key, value);
  }
  async deleteKV(key: string) {
    this.kv.delete(key);
  }
  async tryLock(name: string, nowMs: number, ttlMs: number) {
    const cur = this.kv.get(`lock:${name}`);
    if (cur && Number(cur) >= nowMs) return false;
    this.kv.set(`lock:${name}`, String(nowMs + ttlMs));
    return true;
  }
  async releaseLock(name: string) {
    this.kv.delete(`lock:${name}`);
  }
  async getSlot(key: string) {
    return this.slots.get(key) ?? null;
  }
  async setSlot(key: string, s: SlotState, _nowMs?: number) {
    this.slots.set(key, { ...s });
  }
  async slotsForDate(date: string) {
    const out: Record<string, SlotState> = {};
    for (const [k, v] of this.slots) if (k.startsWith(`${date}@`)) out[k] = v;
    return out;
  }
  async savePost(p: PostRecord) {
    this.posts.set(p.id, structuredClone(p));
  }
  async getPost(id: string) {
    const p = this.posts.get(id);
    return p ? structuredClone(p) : null;
  }
  async recentPosts(sinceMs: number, limit: number) {
    return [...this.posts.values()]
      .filter((p) => p.createdAt >= sinceMs && (p.status === "published" || p.status === "pending"))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }
  async postsByStatus(status: PostStatus, limit: number) {
    return [...this.posts.values()]
      .filter((p) => p.status === status)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }
  async countPublished(date: string, kind?: PostKind) {
    return [...this.posts.values()].filter((p) => p.localDate === date && p.status === "published" && (!kind || p.kind === kind)).length;
  }
}
