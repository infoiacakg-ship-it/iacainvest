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

const SOURCE_LABEL: Record<string, string> = { ky: "Булак", ru: "Источник", "ky+ru": "Булак" };

/** Build the Telegram HTML for a post. Everything from the model is escaped; only our own tags are used. */
export function renderPostHtml(d: Draft, language: string, channelHandle: string): string {
  const parts: string[] = [];
  parts.push(escapeHtml(d.hashtag));
  parts.push(`<b>${escapeHtml(d.headline.trim())}</b>`);
  parts.push(escapeHtml(d.body.trim()));
  if (language === "ky+ru" && d.summary_ru.trim()) parts.push(`<i>${escapeHtml(d.summary_ru.trim())}</i>`);
  const links = d.sources
    .map((s) => {
      const u = safeUrl(s.url);
      return u ? `<a href="${escapeHtml(u)}">${escapeHtml(s.publisher || new URL(u).hostname)}</a>` : null;
    })
    .filter(Boolean)
    .slice(0, 3);
  if (links.length) parts.push(`📎 ${SOURCE_LABEL[language] ?? "Булак"}: ${links.join(", ")}`);
  if (channelHandle) parts.push(escapeHtml(channelHandle));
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
  const emoji = (d.body.match(/\p{Extended_Pictographic}/gu) ?? []).length;
  if (emoji > 3) problems.push("слишком много эмодзи");
  return problems;
}
