import type { WriteResult, WriteTask, Verdict } from "../src/claude";
import type { Deps } from "../src/engine";
import type { Draft } from "../src/format";
import { MemoryStore } from "../src/store";
import type { InlineButton, TgMessage } from "../src/telegram";

export function draft(over: Partial<Draft> = {}): Draft {
  return {
    headline: "Орусияда мигранттар үчүн каттоо эрежелери өзгөрдү",
    body: "Орусиянын ИИМи чет өлкөлүктөрдү каттоо тартибине өзгөртүү киргизди. Жаңы эреже 1-январдан баштап күчүнө кирет.\n\nБул Кыргызстандын жарандарына да тиешелүү. Каттоонун мөөнөтүн өткөрүп жибербеңиз жана документтериңизди алдын ала даярдаңыз.",
    summary_ru: "",
    hashtag: "#Миграция",
    summary: "МВД России изменило порядок регистрации иностранцев с 1 января",
    card_label: "Миграция",
    image_queries: ["Flag of Russia"],
    sources: [{ title: "Новость", url: "https://24.kg/article/test-1", publisher: "24.kg", date: "2026-12-01" }],
    contains_author_opinion: false,
    kind: "news",
    ...over,
  };
}

export interface Sent {
  chat: string | number;
  html: string;
  photo: boolean;
  buttons?: InlineButton[][];
}

export function makeDeps(opts: {
  now: Date;
  drafts?: Array<WriteResult | Draft>;
  verdicts?: Verdict[];
  store?: MemoryStore;
}) {
  const store = opts.store ?? new MemoryStore();
  const sent: Sent[] = [];
  const tasks: WriteTask[] = [];
  const drafts = [...(opts.drafts ?? [])];
  const verdicts = [...(opts.verdicts ?? [])];
  let msgId = 100;
  const clock = { now: opts.now };
  const deps: Deps = {
    store,
    tg: {
      async sendMessage(chat, html, buttons) {
        sent.push({ chat, html, photo: false, buttons });
        return { message_id: ++msgId, chat: { id: 1, type: "channel" } } as TgMessage;
      },
      async sendPhoto(chat, _png, html, buttons) {
        sent.push({ chat, html, photo: true, buttons });
        return { message_id: ++msgId, chat: { id: 1, type: "channel" } } as TgMessage;
      },
    },
    async write(task) {
      tasks.push(task);
      const next = drafts.shift();
      if (!next) throw new Error("no more drafts");
      const usage = { input: 0, output: 0, searches: 0 };
      return "type" in next && (next.type === "draft" || next.type === "none")
        ? (next as WriteResult)
        : { type: "draft", draft: structuredClone(next as Draft), usage };
    },
    async check() {
      return { verdict: verdicts.shift() ?? { verdict: "approve", problems: [], headline: "", body: "" } };
    },
    render: async () => new Uint8Array([1, 2, 3]),
    findPhoto: async (q: string[]) => (q.length ? { url: "https://upload.wikimedia.org/x.jpg", credit: "Сүрөт: A" } : null),
    urlExists: async (u) => !u.includes("missing"),
    now: () => clock.now,
    channel: "@testchannel",
    model: "claude-opus-5-5",
    log: () => undefined,
  };
  return { deps, store, sent, tasks, clock };
}

/** Date for a Bishkek local time (UTC+6) */
export function bishkek(date: string, hhmm: string): Date {
  return new Date(`${date}T${hhmm}:00+06:00`);
}
