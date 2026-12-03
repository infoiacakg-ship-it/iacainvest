import type { Source } from "./store";

export interface Draft {
  /** Headline, one sentence, no clickbait */
  headline: string;
  /** Post body as plain-text paragraphs separated by blank lines. No markup. */
  body: string;
  /** Optional short Russian summary for "ky+ru" mode */
  summary_ru: string;
  /** One rubric hashtag, e.g. "#Миграция" */
  hashtag: string;
  /** One-line neutral summary used for de-duplication (Russian) */
  summary: string;
  /** Short label for the image card (2–4 words) */
  card_label: string;
  sources: Source[];
  /** True if the text contains the author's personal assessments or political statements */
  contains_author_opinion: boolean;
  /** Wikimedia Commons search queries for the card photo, most specific first */
  image_queries: string[];
  /** "news" — a fresh event; "explainer" — evergreen useful material */
  kind: "news" | "explainer";
}

export const ALLOWED_HASHTAGS = [
  "#Миграция",
  "#Түшүндүрмө",
  "#Саясат",
  "#Экономика",
  "#Коом",
  "#Талдоо",
  "#Пикир",
  "#Жума_жыйынтыгы",
] as const;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function safeUrl(u: string): string | null {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}


/** Build the Telegram HTML for a post. Everything from the model is escaped; only our own tags are used. */
export function renderPostHtml(d: Draft, language: string, channelHandle: string): string {
  const parts: string[] = [];
  parts.push(escapeHtml(d.hashtag));
  parts.push(`<b>⚡️ ${escapeHtml(d.headline.trim().replace(/^⚡️?\s*/u, ""))}</b>`);
  parts.push(escapeHtml(d.body.trim()));
  if (language === "ky+ru" && d.summary_ru.trim()) parts.push(`<i>${escapeHtml(d.summary_ru.trim())}</i>`);
  // Sources are verified and stored, but not shown in the post (owner's choice).
  const signature = "Сираж Адилов | Мигрант • Саясат • Экономика";
  const username = channelHandle.startsWith("@") ? channelHandle.slice(1) : "";
  parts.push(
    "━".repeat(24) + "\n" +
      (/^[A-Za-z0-9_]{4,}$/.test(username)
        ? `<a href="https://t.me/${username}">${escapeHtml(signature)}</a>`
        : escapeHtml(signature)),
  );
  return parts.join("\n\n");
}

/** Visible length of Telegram HTML (tags removed, entities decoded) — Telegram limits count this. */
export function visibleLength(html: string): number {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot);/g, "x").length;
}

export const CAPTION_LIMIT = 1024;
export const MESSAGE_LIMIT = 4096;

// ---------- de-duplication ----------

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(s: string): Set<string> {
  const n = ` ${normalize(s)} `;
  const out = new Set<string>();
  for (let i = 0; i < n.length - 2; i++) out.add(n.slice(i, i + 3));
  return out;
}

export function similarity(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export function canonicalUrl(u: string): string {
  try {
    const url = new URL(u);
    url.hash = "";
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|si$|fbclid|gclid)/.test(k)) url.searchParams.delete(k);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch {
    return u;
  }
}

export interface PreviousPost {
  headline: string;
  summary: string;
  sources: Source[];
}

/** Returns a reason string if the draft repeats an earlier post, otherwise null. */
export function duplicateReason(d: Draft, previous: PreviousPost[]): string | null {
  const urls = new Set(d.sources.map((s) => canonicalUrl(s.url)));
  for (const p of previous) {
    if (d.kind === "news" && p.sources.some((s) => urls.has(canonicalUrl(s.url))) && similarity(d.summary, p.summary) > 0.35)
      return `тот же источник и тема, что и «${p.headline}»`;
    if (similarity(d.headline, p.headline) > 0.6) return `заголовок почти совпадает с «${p.headline}»`;
    if (similarity(d.summary, p.summary) > 0.6) return `содержание почти совпадает с «${p.headline}»`;
  }
  return null;
}

/** Structural checks on the model's draft before fact-checking. */
export function validateDraft(d: Draft): string[] {
  const problems: string[] = [];
  if (!d.headline || d.headline.length < 10) problems.push("слишком короткий заголовок");
  if (d.headline.length > 160) problems.push("слишком длинный заголовок");
  if (!d.body || d.body.length < 150) problems.push("слишком короткий текст");
  if (!(ALLOWED_HASHTAGS as readonly string[]).includes(d.hashtag)) problems.push(`недопустимый хештег ${d.hashtag}`);
  if (!d.sources.length) problems.push("нет источников");
  if (d.sources.some((s) => !safeUrl(s.url))) problems.push("некорректная ссылка на источник");
  if (/СРОЧНО|ШОК|❗️❗️|!!!/u.test(d.headline)) problems.push("кликбейт в заголовке");
  // ✅ (steps) and 📌 (meaning) are part of the layout; other emoji are limited.
  const other = (d.body.replace(/[✅📌]/gu, "").match(/\p{Extended_Pictographic}/gu) ?? []).length;
  if (other > 2) problems.push("слишком много эмодзи");
  if ((d.body.match(/✅/gu) ?? []).length > 7) problems.push("слишком много пунктов ✅");
  return problems;
}
