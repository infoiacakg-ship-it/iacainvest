import { FOCUS_LABEL, type Focus, type Settings } from "./config";
import type { Verdict, WriteResult, WriteTask } from "./claude";
import {
  CAPTION_LIMIT,
  MESSAGE_LIMIT,
  duplicateReason,
  escapeHtml,
  renderPostHtml,
  validateDraft,
  visibleLength,
  type Draft,
} from "./format";
import { dueSlots, shouldScanUrgent } from "./scheduler";
import { loadSettings, type PostKind, type PostRecord, type Store } from "./store";
import type { InlineButton, TgMessage } from "./telegram";
import { localTime, parseHHMM, type LocalTime } from "./time";
import { buildCardHtml } from "./card";

export interface TelegramLike {
  sendMessage(chatId: string | number, html: string, buttons?: InlineButton[][], disablePreview?: boolean): Promise<TgMessage>;
  sendPhoto(chatId: string | number, png: Uint8Array, captionHtml: string, buttons?: InlineButton[][]): Promise<TgMessage>;
}

export interface Deps {
  store: Store;
  tg: TelegramLike;
  write: (task: WriteTask) => Promise<WriteResult>;
  check: (draft: Draft, nowLabel: string) => Promise<{ verdict: Verdict }>;
  /** Renders card HTML to PNG; undefined disables images */
  render?: (html: string) => Promise<Uint8Array>;
  /** Finds a freely licensed photo for the card; optional */
  findPhoto?: (queries: string[]) => Promise<{ url: string; credit: string } | null>;
  /** Returns true if the URL exists (not 404/410, resolves) */
  urlExists: (url: string) => Promise<boolean>;
  now: () => Date;
  channel: string;
  model: string;
  log: (msg: string) => void;
}

const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MAX_SLOT_ATTEMPTS = 3;
const OWNERS_KEY = "owners";

export async function getOwners(store: Store): Promise<number[]> {
  const raw = await store.getKV(OWNERS_KEY);
  return raw ? (JSON.parse(raw) as number[]) : [];
}

export async function setOwners(store: Store, ids: number[]): Promise<void> {
  await store.setKV(OWNERS_KEY, JSON.stringify([...new Set(ids)]));
}

export async function notifyOwners(deps: Deps, html: string, buttons?: InlineButton[][]): Promise<void> {
  for (const id of await getOwners(deps.store)) {
    try {
      await deps.tg.sendMessage(id, html, buttons);
    } catch (e) {
      deps.log(`notify ${id} failed: ${String(e)}`);
    }
  }
}

function topicsFor(settings: Settings, focus: Focus): string[] {
  const enabled = settings.topics.filter((t) => t.enabled);
  const list = focus === "any" ? enabled : enabled.filter((t) => t.focus === focus);
  return (list.length ? list : enabled).map((t) => t.title);
}

function newId(now: Date): string {
  return `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export type ProduceOutcome =
  | { status: "published"; post: PostRecord }
  | { status: "none"; reason: string }
  | { status: "pending"; post: PostRecord }
  | { status: "failed"; reason: string };

/** Turns a draft into a Telegram post and publishes it to the channel. */
export async function publishDraft(deps: Deps, settings: Settings, draft: Draft): Promise<number> {
  const handle = settings.channel.startsWith("@") ? settings.channel : "";
  const html = renderPostHtml(draft, settings.language, handle);
  const len = visibleLength(html);
  if (len > MESSAGE_LIMIT) throw new Error(`текст слишком длинный (${len} знаков)`);

  // A picture is added only when a suitable good-quality photo was found; otherwise the post goes out as text.
  const photo =
    settings.images && deps.render && deps.findPhoto && len <= CAPTION_LIMIT
      ? await deps.findPhoto(draft.image_queries ?? []).catch(() => null)
      : null;
  deps.log(`photo for ${JSON.stringify(draft.image_queries ?? [])}: ${photo ? photo.url : "none"}`);
  if (photo && deps.render) {
    try {
      const lt = localTime(deps.now());
      const png = await deps.render(
        buildCardHtml({
          hashtag: draft.hashtag,
          label: draft.card_label || draft.hashtag.replace("#", ""),
          headline: draft.headline,
          date: lt.date.split("-").reverse().join("."),
          handle: handle || settings.channel,
          source: "",
          photo,
        }),
      );
      const msg = await deps.tg.sendPhoto(settings.channel, png, html);
      return msg.message_id;
    } catch (e) {
      deps.log(`card failed, sending text only: ${String(e)}`);
    }
  }
  const msg = await deps.tg.sendMessage(settings.channel, html);
  return msg.message_id;
}

async function sendForApproval(deps: Deps, post: PostRecord, settings: Settings, intro?: string): Promise<void> {
  const draft = post.draft as Draft;
  const preview = renderPostHtml(draft, settings.language, "");
  await notifyOwners(
    deps,
    `${intro ?? "📝 <b>Нужно ваше согласование</b>\nВ материале есть оценки или мнение от вашего имени. Без вашего решения он не будет опубликован."}\n\n${preview}`,
    [
      [
        { text: "✅ Опубликовать", callback_data: `approve:${post.id}` },
        { text: "❌ Отклонить", callback_data: `reject:${post.id}` },
      ],
    ],
  );
}

/**
 * Full pipeline for one publication: write → structural checks → de-dup → source URLs → fact-check → publish.
 * Materials with the author's opinion are routed to the owner and another neutral material is prepared instead.
 */
export async function produce(
  deps: Deps,
  opts: { kind: PostKind; focus: Focus; slotKey: string | null; extraInstruction?: string; mode?: WriteTask["mode"]; requireApproval?: boolean },
): Promise<ProduceOutcome> {
  const settings = await loadSettings(deps.store, deps.channel, deps.model);
  const now = deps.now();
  const lt = localTime(now);
  const recent = await deps.store.recentPosts(now.getTime() - 45 * 86_400_000, 80);
  const recentBrief = recent.map((p) => ({ date: p.localDate, headline: p.headline, summary: p.summary }));

  let rejection: string | undefined;
  let mode: WriteTask["mode"] = opts.mode ?? (opts.kind === "urgent" ? "urgent" : opts.kind === "manual" ? "manual" : "slot");
  let opinionRouted = false;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt === 2 && opts.kind !== "urgent" && mode !== "guide") mode = "fallback";
    const result = await deps.write({
      mode,
      focusLabel: FOCUS_LABEL[opts.focus],
      topics: topicsFor(settings, opts.focus),
      language: settings.language,
      nowLabel: lt.label,
      weekday: WEEKDAYS[lt.weekday],
      recent: recentBrief,
      extraInstruction: opts.extraInstruction,
      previousRejection: rejection,
    });
    if (result.type === "none") return { status: "none", reason: result.reason };
    const draft = result.draft;

    const problems = validateDraft(draft);
    if (problems.length) {
      rejection = problems.join("; ");
      deps.log(`draft rejected (structure): ${rejection}`);
      continue;
    }
    const dup = duplicateReason(draft, recent);
    if (dup) {
      rejection = `повтор: ${dup}`;
      deps.log(`draft rejected (duplicate): ${dup}`);
      if (opts.kind === "urgent") return { status: "none", reason: rejection };
      continue;
    }
    const alive = await Promise.all(draft.sources.map((s) => deps.urlExists(s.url)));
    draft.sources = draft.sources.filter((_, i) => alive[i]);
    if (!draft.sources.length) {
      rejection = "ни одна ссылка на источник не открывается";
      deps.log(`draft rejected (sources): ${rejection}`);
      continue;
    }

    const { verdict } = await deps.check(draft, lt.label);
    if (verdict.verdict === "reject") {
      rejection = `фактчекинг: ${verdict.problems.join("; ")}`;
      deps.log(`draft rejected (fact-check): ${rejection}`);
      continue;
    }
    if (verdict.verdict === "fix") {
      if (verdict.headline.trim()) draft.headline = verdict.headline.trim();
      if (verdict.body.trim()) draft.body = verdict.body.trim();
    }

    const post: PostRecord = {
      id: newId(now),
      kind: opts.kind,
      slotKey: opts.slotKey,
      status: "pending",
      headline: draft.headline,
      summary: draft.summary,
      hashtag: draft.hashtag,
      sources: draft.sources,
      draft,
      messageId: null,
      localDate: lt.date,
      createdAt: now.getTime(),
      publishedAt: null,
    };

    if (opts.requireApproval) {
      await deps.store.savePost(post);
      await sendForApproval(
        deps,
        post,
        settings,
        "📘 <b>Еженедельная памятка для мигрантов — нужно ваше согласование</b>\nБез вашего решения она не будет опубликована. Проверьте, что всё понятно и верно.",
      );
      return { status: "pending", post };
    }

    if (draft.contains_author_opinion || draft.hashtag === "#Пикир") {
      await deps.store.savePost(post);
      if (!opinionRouted) await sendForApproval(deps, post, settings);
      opinionRouted = true;
      recent.unshift(post);
      recentBrief.unshift({ date: post.localDate, headline: post.headline, summary: post.summary });
      rejection = "материал содержал мнение автора и отправлен на согласование; нужен нейтральный информационный материал";
      if (opts.kind === "manual") return { status: "none", reason: "отправлено вам на согласование" };
      continue;
    }

    post.messageId = await publishDraft(deps, settings, draft);
    post.status = "published";
    post.publishedAt = deps.now().getTime();
    await deps.store.savePost(post);
    return { status: "published", post };
  }
  return { status: "failed", reason: rejection ?? "неизвестная причина" };
}

/** Publishes a pending (owner-approved) post. */
export async function approvePending(deps: Deps, id: string): Promise<string> {
  const post = await deps.store.getPost(id);
  if (!post) return "Материал не найден.";
  if (post.status !== "pending") return `Материал уже в статусе «${post.status}».`;
  const settings = await loadSettings(deps.store, deps.channel, deps.model);
  post.messageId = await publishDraft(deps, settings, post.draft as Draft);
  post.status = "published";
  post.publishedAt = deps.now().getTime();
  post.localDate = localTime(deps.now()).date;
  post.kind = "manual";
  await deps.store.savePost(post);
  return "Опубликовано.";
}

export async function rejectPending(deps: Deps, id: string): Promise<string> {
  const post = await deps.store.getPost(id);
  if (!post) return "Материал не найден.";
  if (post.status !== "pending") return `Материал уже в статусе «${post.status}».`;
  post.status = "rejected";
  await deps.store.savePost(post);
  return "Отклонено, публиковаться не будет.";
}

const LAST_URGENT_SCAN = "last_urgent_scan";
const MANUAL_QUEUE = "manual_queue";

export interface ManualRequest {
  focus: Focus;
  instruction?: string;
  /** Prepare the weekly migrant guide and send it to the owner for approval */
  guide?: boolean;
}

export async function enqueueManualRequest(store: Store, req: ManualRequest): Promise<number> {
  const raw = await store.getKV(MANUAL_QUEUE);
  const list = raw ? (JSON.parse(raw) as ManualRequest[]) : [];
  list.push(req);
  await store.setKV(MANUAL_QUEUE, JSON.stringify(list.slice(-5)));
  return list.length;
}

async function takeManualRequest(store: Store): Promise<ManualRequest | null> {
  const raw = await store.getKV(MANUAL_QUEUE);
  const list = raw ? (JSON.parse(raw) as ManualRequest[]) : [];
  if (!list.length) return null;
  const [first, ...rest] = list;
  await store.setKV(MANUAL_QUEUE, JSON.stringify(rest));
  return first;
}

/** One scheduler tick (runs every 10 minutes from cron). Does at most one publication per tick. */
export async function tick(deps: Deps): Promise<string> {
  const nowDate = deps.now();
  const nowMs = nowDate.getTime();
  if (!(await deps.store.tryLock("tick", nowMs, 14 * 60_000))) return "busy";
  try {
    const settings = await loadSettings(deps.store, deps.channel, deps.model);
    if (settings.paused) return "paused";
    const lt = localTime(nowDate);

    // 0. Requests from the owner (/now) — processed here because a webhook cannot run for minutes.
    const queue = await takeManualRequest(deps.store);
    if (queue?.guide) {
      const out = await produce(deps, { kind: "manual", focus: "practical", slotKey: null, mode: "guide", requireApproval: true, extraInstruction: queue.instruction });
      if (out.status !== "pending") await notifyOwners(deps, `ℹ️ Памятку подготовить не удалось: ${escapeHtml(out.status === "published" ? "" : out.reason)}`);
      return `guide ${out.status}`;
    }
    if (queue) {
      const out = await produce(deps, { kind: "manual", focus: queue.focus, slotKey: null, extraInstruction: queue.instruction });
      await notifyOwners(
        deps,
        out.status === "published"
          ? `✅ Опубликовано по запросу: <b>${escapeHtml(out.post.headline)}</b>`
          : `ℹ️ Запрос /now: ${escapeHtml(out.status === "pending" ? "отправлено на согласование" : out.reason)}`,
      );
      return `manual ${out.status}`;
    }

    // 1. Scheduled slots.
    const states = await deps.store.slotsForDate(lt.date);
    const due = dueSlots(settings, lt, (k) => states[k]?.status === "done" || (states[k]?.attempts ?? 0) >= MAX_SLOT_ATTEMPTS);
    if (due.length) {
      const job = due[0];
      return await runSlot(deps, job.key, job.slot.focus, states[job.key]?.attempts ?? 0);
    }

    // 2. Daily minimum guarantee (covers failed slots and slots changed during the day).
    const published = await deps.store.countPublished(lt.date);
    if (lt.hour >= 20 && published < settings.minPerDay) {
      const key = `${lt.date}@min-${published + 1}`;
      const st = await deps.store.getSlot(key);
      if (!st || (st.status !== "done" && st.attempts < MAX_SLOT_ATTEMPTS)) {
        return await runSlot(deps, key, published % 2 === 0 ? "practical" : "analysis", st?.attempts ?? 0);
      }
    }

    // 3. Weekly guide for migrants (goes to the owner for approval).
    if (settings.guide.enabled && lt.weekday === settings.guide.weekday) {
      const at = parseHHMM(settings.guide.time);
      const key = `${lt.date}@guide`;
      const st = states[key];
      if (at !== null && lt.minutes >= at && lt.hour < 22 && (!st || (st.status !== "done" && st.attempts < MAX_SLOT_ATTEMPTS))) {
        return await runGuide(deps, key, st?.attempts ?? 0);
      }
    }

    // 4. Breaking news.
    const last = await deps.store.getKV(LAST_URGENT_SCAN);
    const urgentToday = await deps.store.countPublished(lt.date, "urgent");
    if (shouldScanUrgent(settings, lt, nowMs, last ? Number(last) : null, urgentToday)) {
      await deps.store.setKV(LAST_URGENT_SCAN, String(nowMs));
      const out = await produce(deps, { kind: "urgent", focus: "any", slotKey: null });
      if (out.status === "published") {
        await notifyOwners(deps, `⚡ Внеочередная публикация: <b>${escapeHtml(out.post.headline)}</b>`);
        return "urgent published";
      }
      return `urgent: ${out.status === "pending" ? "pending" : out.reason}`;
    }
    return "idle";
  } finally {
    await deps.store.releaseLock("tick");
  }
}

async function runSlot(deps: Deps, key: string, focus: Focus, attempts: number): Promise<string> {
  const nowMs = deps.now().getTime();
  try {
    const out = await produce(deps, { kind: "slot", focus, slotKey: key });
    if (out.status === "published") {
      await deps.store.setSlot(key, { status: "done", attempts: attempts + 1, note: out.post.id }, nowMs);
      return `published ${key}`;
    }
    throw new Error(out.status === "pending" ? "отправлено на согласование" : out.reason);
  } catch (e) {
    const n = attempts + 1;
    const reason = e instanceof Error ? e.message : String(e);
    await deps.store.setSlot(key, { status: "failed", attempts: n, note: reason.slice(0, 500) }, nowMs);
    deps.log(`slot ${key} attempt ${n} failed: ${reason}`);
    if (n >= MAX_SLOT_ATTEMPTS) {
      await notifyOwners(
        deps,
        `⚠️ Публикация ${escapeHtml(key)} не вышла после ${n} попыток.\nПричина: ${escapeHtml(reason.slice(0, 600))}\n\nСистема продолжит работу по графику. Опубликовать вручную: /now`,
      );
    }
    return `failed ${key}: ${reason}`;
  }
}

async function runGuide(deps: Deps, key: string, attempts: number): Promise<string> {
  const nowMs = deps.now().getTime();
  try {
    const out = await produce(deps, { kind: "manual", focus: "practical", slotKey: key, mode: "guide", requireApproval: true });
    if (out.status === "pending") {
      await deps.store.setSlot(key, { status: "done", attempts: attempts + 1, note: out.post.id }, nowMs);
      return `guide sent for approval ${key}`;
    }
    throw new Error(out.status === "published" ? "unexpected publish" : out.reason);
  } catch (e) {
    const n = attempts + 1;
    const reason = e instanceof Error ? e.message : String(e);
    await deps.store.setSlot(key, { status: "failed", attempts: n, note: reason.slice(0, 500) }, nowMs);
    if (n >= MAX_SLOT_ATTEMPTS) {
      await notifyOwners(deps, `⚠️ Еженедельную памятку подготовить не удалось.\nПричина: ${escapeHtml(reason.slice(0, 600))}\n\nМожно попросить вручную: /guide now`);
    }
    return `guide failed ${key}: ${reason}`;
  }
}

export function describeLocal(lt: LocalTime): string {
  return `${lt.label} (${WEEKDAYS[lt.weekday]})`;
}
