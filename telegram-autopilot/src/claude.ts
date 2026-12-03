import Anthropic from "@anthropic-ai/sdk";
import { EDITORIAL_SYSTEM, FACTCHECK_SYSTEM } from "./prompts";
import { ALLOWED_HASHTAGS, type Draft } from "./format";

type BetaParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaTool = Anthropic.Beta.Messages.BetaTool;

const MAX_CONTINUATIONS = 6;

const SOURCE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "url", "publisher", "date"],
  properties: {
    title: { type: "string", description: "Заголовок страницы источника" },
    url: { type: "string", description: "Точный URL, открытый или найденный в этой сессии" },
    publisher: { type: "string", description: "Издание или ведомство, например «24.kg» или «МИД КР»" },
    date: { type: "string", description: "Дата публикации YYYY-MM-DD, если известна, иначе пустая строка" },
  },
} as const;

const SUBMIT_POST: BetaTool = {
  name: "submit_post",
  description: "Отправить готовый проверенный материал для публикации в канал. Вызывается один раз в конце работы.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["headline", "body", "summary_ru", "hashtag", "summary", "card_label", "image_queries", "sources", "contains_author_opinion", "kind"],
    properties: {
      headline: { type: "string" },
      body: { type: "string", description: "Текст поста: абзацы через пустую строку, без разметки и без заголовка, без строки с источниками" },
      summary_ru: { type: "string", description: "Краткое изложение по-русски в 1–2 предложения (используется в режиме ky+ru), иначе пустая строка" },
      hashtag: { type: "string", enum: [...ALLOWED_HASHTAGS] },
      summary: { type: "string", description: "Одна нейтральная фраза по-русски о сути материала" },
      card_label: { type: "string", description: "Рубрика для картинки, 1–3 слова на языке поста, например «Миграция»" },
      image_queries: {
        type: "array",
        items: { type: "string" },
        description: "2–3 поисковых запроса для фото на Wikimedia Commons, на английском, от точного к общему",
      },
      sources: { type: "array", items: SOURCE_SCHEMA },
      contains_author_opinion: { type: "boolean" },
      kind: { type: "string", enum: ["news", "explainer"] },
    },
  },
};

const NO_URGENT: BetaTool = {
  name: "no_urgent_news",
  description: "Сообщить, что важных срочных новостей, требующих внеочередной публикации, сейчас нет.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["reason"],
    properties: { reason: { type: "string" } },
  },
};

const SUBMIT_VERDICT: BetaTool = {
  name: "submit_verdict",
  description: "Вынести решение по материалу.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["verdict", "problems", "headline", "body"],
    properties: {
      verdict: { type: "string", enum: ["approve", "fix", "reject"] },
      problems: { type: "array", items: { type: "string" } },
      headline: { type: "string", description: "Исправленный заголовок при verdict=fix, иначе пустая строка" },
      body: { type: "string", description: "Исправленный текст при verdict=fix, иначе пустая строка" },
    },
  },
};

export interface ClaudeConfig {
  apiKey: string;
  model: string;
  fetchImpl?: typeof fetch;
}

export interface Usage {
  input: number;
  output: number;
  searches: number;
}

export class ClaudeError extends Error {}

function client(cfg: ClaudeConfig) {
  return new Anthropic({ apiKey: cfg.apiKey, maxRetries: 3, timeout: 10 * 60_000, ...(cfg.fetchImpl ? { fetch: cfg.fetchImpl } : {}) });
}

/**
 * Runs a request with server-side web tools until the model calls one of `finishTools`.
 * Server tools (web_search/web_fetch) run on Anthropic's side; we only resume `pause_turn`.
 */
async function runUntilTool(
  cfg: ClaudeConfig,
  system: string,
  userText: string,
  clientTools: BetaTool[],
  opts: { effort: "low" | "medium" | "high"; searches: number; fetches: number },
): Promise<{ name: string; input: unknown; usage: Usage }> {
  const api = client(cfg);
  const messages: BetaMessageParam[] = [{ role: "user", content: userText }];
  const usage: Usage = { input: 0, output: 0, searches: 0 };
  let nudged = false;

  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    const params: BetaParams = {
      model: cfg.model,
      max_tokens: 16000,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      output_config: { effort: opts.effort },
      tools: [
        { type: "web_search_20260209", name: "web_search", max_uses: opts.searches },
        { type: "web_fetch_20260209", name: "web_fetch", max_uses: opts.fetches },
        ...clientTools,
      ],
      messages,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    };
    const res: BetaMessage = await api.beta.messages.create(params);
    usage.input += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
    usage.output += res.usage.output_tokens;
    usage.searches += res.usage.server_tool_use?.web_search_requests ?? 0;

    if (res.stop_reason === "refusal") throw new ClaudeError(`модель отказалась: ${res.stop_details?.category ?? "без категории"}`);

    const call = res.content.find(
      (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use" && clientTools.some((t) => t.name === b.name),
    );
    if (call) return { name: call.name, input: call.input, usage };

    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    if (res.stop_reason === "max_tokens") throw new ClaudeError("ответ модели обрезан по max_tokens");

    // end_turn without calling a finishing tool: ask once more.
    if (nudged) throw new ClaudeError("модель не вызвала инструмент результата");
    nudged = true;
    messages.push({ role: "assistant", content: res.content });
    messages.push({
      role: "user",
      content: `Заверши работу вызовом одного из инструментов: ${clientTools.map((t) => t.name).join(", ")}.`,
    });
  }
  throw new ClaudeError("слишком много продолжений");
}

export interface WriteTask {
  mode: "slot" | "urgent" | "manual" | "fallback" | "guide";
  focusLabel: string;
  topics: string[];
  language: "ky" | "ru" | "ky+ru";
  nowLabel: string;
  weekday: string;
  recent: Array<{ date: string; headline: string; summary: string }>;
  extraInstruction?: string;
  previousRejection?: string;
}

function languageRule(lang: WriteTask["language"]) {
  if (lang === "ru") return "Язык поста: русский.";
  if (lang === "ky+ru") return "Язык поста: кыргызский; в summary_ru дай краткое изложение по-русски (1–2 предложения).";
  return "Язык поста: кыргызский. summary_ru оставь пустой строкой.";
}

export function buildWriteMessage(t: WriteTask): string {
  const recent = t.recent.length
    ? t.recent.map((p) => `- ${p.date}: ${p.headline} — ${p.summary}`).join("\n")
    : "- (пока нет)";
  const modeText: Record<WriteTask["mode"], string> = {
    slot: `Подготовь плановую публикацию. Направление этого слота: ${t.focusLabel}. Найди самое важное и свежее (за последние 24–48 часов) событие по темам ниже, которое ещё не освещалось в канале. Если достойных свежих новостей нет, подготовь полезный разъясняющий материал (kind = "explainer") на основе действующего законодательства, официальных источников или проверенных данных — тоже без повторов.`,
    urgent: `Проверь, есть ли за последние 3 часа важная срочная новость по темам ниже, которая напрямую затрагивает граждан Кыргызстана (особенно мигрантов) и требует внеочередной публикации: вступление в силу или принятие важного закона, массовые изменения правил въезда/пребывания/работы, крупное происшествие с гражданами КР, подтверждённое официально, важное решение власти. Обычные новости, анонсы и мелкие события — НЕ срочные. Если такой новости нет или она уже есть в списке опубликованного — вызови no_urgent_news. Если есть — подготовь пост и вызови submit_post.`,
    manual: `Подготовь публикацию по запросу владельца канала. Направление: ${t.focusLabel}.`,
    guide: `Подготовь ЕЖЕНЕДЕЛЬНУЮ ПАМЯТКУ для трудового мигранта из Кыргызстана (kind = "explainer", хештег #Түшүндүрмө). Это не новость: тема может быть давно известной, но правила обязаны быть ДЕЙСТВУЮЩИМИ на сегодня — проверь по официальным источникам (мвд.рф, gosuslugi.ru, consultant.ru/pravo.gov.ru, mlsp.gov.kg, сайт посольства КР в РФ), что порядок не изменился.
Примеры тем (выбери одну, которой нет среди опубликованного): как встать на миграционный учёт (регистрация) и в какой срок; какие документы нужны для работы в России гражданину Кыргызстана; трудовой договор и уведомление о его заключении; медосвидетельствование и дактилоскопия; как продлить срок пребывания; как получить ИНН и СНИЛС; как проверить запрет на въезд; как оформить полис ОМС/ДМС; как отправить ребёнка в школу в России; что делать при утере паспорта; как получить РВП и ВНЖ; что делать при задержании полицией; как получить зарплату, если работодатель не платит; пенсионный стаж в ЕАЭС.
Важно: Кыргызстан — член ЕАЭС, поэтому его граждане работают в России БЕЗ патента и без экзамена на знание русского языка для работы; не путай их с правилами для граждан других стран.
Формат: самым простым языком, как объясняешь земляку без юридического образования. Короткое вступление, затем пошаговая инструкция: каждый шаг с новой строки, начинается с «✅ » (3–6 шагов, в шаге — что сделать, куда пойти, какие документы, сколько стоит и какой срок, если это есть в источнике). Объём body — до 900 знаков. Абзац «📌 …» — кому это нужно и чем грозит, если не сделать (штраф и т. п. — только из источника).`,
    fallback: `Свежие новости не прошли проверку. Подготовь полезный разъясняющий материал (kind = "explainer") по направлению «${t.focusLabel}» на основе действующего законодательства и официальных источников. Тема не должна повторять уже опубликованное.`,
  };
  return [
    `Сейчас: ${t.nowLabel} (время Бишкека), ${t.weekday}.`,
    modeText[t.mode],
    t.extraInstruction ? `Дополнительное указание владельца: ${t.extraInstruction}` : "",
    `Тематические направления:\n${t.topics.map((x) => `- ${x}`).join("\n")}`,
    languageRule(t.language),
    `Уже опубликовано или ждёт публикации (не повторять):\n${recent}`,
    t.previousRejection ? `Предыдущий вариант был отклонён проверкой: ${t.previousRejection}. Выбери другую тему или исправь проблему.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export type WriteResult = { type: "draft"; draft: Draft; usage: Usage } | { type: "none"; reason: string; usage: Usage };

export async function writePost(cfg: ClaudeConfig, task: WriteTask): Promise<WriteResult> {
  const tools = task.mode === "urgent" ? [SUBMIT_POST, NO_URGENT] : [SUBMIT_POST];
  const r = await runUntilTool(cfg, EDITORIAL_SYSTEM, buildWriteMessage(task), tools, {
    effort: task.mode === "urgent" ? "medium" : "high",
    searches: task.mode === "urgent" ? 5 : 8,
    fetches: 6,
  });
  if (r.name === "no_urgent_news") return { type: "none", reason: (r.input as { reason: string }).reason, usage: r.usage };
  return { type: "draft", draft: r.input as Draft, usage: r.usage };
}

export interface Verdict {
  verdict: "approve" | "fix" | "reject";
  problems: string[];
  headline: string;
  body: string;
}

export async function factCheck(cfg: ClaudeConfig, draft: Draft, nowLabel: string): Promise<{ verdict: Verdict; usage: Usage }> {
  const msg = [
    `Сейчас: ${nowLabel} (время Бишкека).`,
    `Тип материала: ${draft.kind === "news" ? "новость" : "разъясняющий материал"}.`,
    `Заголовок: ${draft.headline}`,
    `Текст:\n${draft.body}`,
    draft.summary_ru ? `Русское резюме: ${draft.summary_ru}` : "",
    `Источники:\n${draft.sources.map((s) => `- ${s.publisher}, ${s.date || "дата не указана"}: ${s.title} — ${s.url}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const r = await runUntilTool(cfg, FACTCHECK_SYSTEM, msg, [SUBMIT_VERDICT], { effort: "medium", searches: 3, fetches: 6 });
  return { verdict: r.input as Verdict, usage: r.usage };
}
