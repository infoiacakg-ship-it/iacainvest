// Settings, defaults and shared types. Everything here can be changed at runtime
// through the control bot; the values below are only the initial state.

export type Focus = "practical" | "analysis" | "any";

export interface Slot {
  /** Local Bishkek time, HH:MM */
  time: string;
  focus: Focus;
}

export interface Topic {
  id: string;
  title: string;
  /** Which slot focus this topic belongs to */
  focus: Exclude<Focus, "any">;
  enabled: boolean;
}

export interface Settings {
  channel: string;
  paused: boolean;
  /** Minimum number of posts per day. Slots are generated to satisfy it. */
  minPerDay: number;
  slots: Slot[];
  urgent: {
    enabled: boolean;
    /** Minutes between scans for breaking news */
    intervalMin: number;
    /** Maximum extra (out-of-schedule) posts per day */
    maxPerDay: number;
    /** No urgent posts between these local hours (start inclusive, end exclusive) */
    quietFrom: number;
    quietTo: number;
  };
  /** "ky" — Kyrgyz, "ru" — Russian, "ky+ru" — Kyrgyz with a short Russian summary */
  language: "ky" | "ru" | "ky+ru";
  topics: Topic[];
  model: string;
  /** Generate a branded image card for each post */
  images: boolean;
  /** Weekly practical guide for migrants; always sent to the owner for approval first */
  guide: { enabled: boolean; weekday: number; time: string };
}

export const TIMEZONE_OFFSET_MIN = 6 * 60; // Asia/Bishkek, UTC+6, no DST

export const DEFAULT_TOPICS: Topic[] = [
  { id: "mig-law", title: "Новые законы и правила России о миграции (федеральные законы, законопроекты Госдумы, постановления правительства, приказы МВД, региональные запреты профессий для мигрантов, цены патентов, сроки пребывания, регистрация, дактилоскопия, депортация, реестр контролируемых лиц) и что они меняют для граждан Кыргызстана; также правила других стран для мигрантов", focus: "practical", enabled: true },
  { id: "mig-rights", title: "Права граждан Кыргызстана за рубежом, консульская помощь, практические инструкции для трудовых мигрантов", focus: "practical", enabled: true },
  { id: "mig-news", title: "Новости, касающиеся трудовых мигрантов: переводы, работа, документы, ЕАЭС", focus: "practical", enabled: true },
  { id: "useful", title: "Полезная информация для граждан: госуслуги, документы, налоги, социальные выплаты, образование", focus: "practical", enabled: true },
  { id: "kg-politics", title: "Внутренняя политика Кыргызстана: Жогорку Кенеш, законопроекты, решения правительства и госорганов", focus: "analysis", enabled: true },
  { id: "intl", title: "Международные отношения и геополитика Центральной Азии, отношения Кыргызстана с Россией, Китаем, Казахстаном, Узбекистаном, ЕС, США", focus: "analysis", enabled: true },
  { id: "economy", title: "Экономика Кыргызстана: инвестиции, крупные проекты, реформы, международные финансовые институты, предпринимательство", focus: "analysis", enabled: true },
  { id: "society", title: "Общество: регионы Кыргызстана, образование, занятость, социальные проблемы, общественные инициативы", focus: "analysis", enabled: true },
];

export function defaultSettings(channel: string, model: string): Settings {
  return {
    channel,
    paused: false,
    minPerDay: 2,
    slots: [
      { time: "10:00", focus: "practical" },
      { time: "18:00", focus: "analysis" },
    ],
    urgent: { enabled: true, intervalMin: 120, maxPerDay: 3, quietFrom: 23, quietTo: 7 },
    language: "ky",
    topics: DEFAULT_TOPICS.map((t) => ({ ...t })),
    model,
    images: true,
    guide: { enabled: true, weekday: 0, time: "12:00" },
  };
}

export const FOCUS_LABEL: Record<Focus, string> = {
  practical: "новости, миграция, полезная информация",
  analysis: "общество, политика, экономика, аналитика",
  any: "любая тема",
};

export function parseFocus(s: string): Focus | null {
  const v = s.trim().toLowerCase();
  if (["practical", "практика", "миграция", "новости", "утро"].includes(v)) return "practical";
  if (["analysis", "аналитика", "политика", "экономика", "вечер"].includes(v)) return "analysis";
  if (["any", "любая", "любой"].includes(v)) return "any";
  return null;
}
