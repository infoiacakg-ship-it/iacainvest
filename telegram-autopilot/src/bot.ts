// Control bot: the channel owner changes schedule, volume and topics from Telegram.
import { FOCUS_LABEL, parseFocus, type Settings } from "./config";
import { approvePending, enqueueManualRequest, getOwners, rejectPending, setOwners, type Deps } from "./engine";
import { escapeHtml } from "./format";
import { resizeSlots } from "./scheduler";
import { loadSettings, saveSettings } from "./store";
import type { TgUpdate } from "./telegram";
import { formatHHMM, localTime, parseHHMM } from "./time";

export interface BotTelegram {
  sendMessage(chatId: string | number, html: string): Promise<unknown>;
  answerCallback(id: string, text: string): Promise<unknown>;
  editReplyMarkup(chatId: number, messageId: number): Promise<unknown>;
  getChatAdministrators(chatId: string): Promise<Array<{ status: string; user: { id: number; is_bot: boolean } }>>;
}

export const COMMANDS: Array<{ command: string; description: string }> = [
  { command: "status", description: "Состояние, график и публикации за сегодня" },
  { command: "schedule", description: "График: /schedule 10:00 18:00" },
  { command: "slot", description: "Тема слота: /slot 18:00 analysis" },
  { command: "count", description: "Минимум публикаций в сутки: /count 3" },
  { command: "topics", description: "Тематические направления" },
  { command: "topic_add", description: "Добавить тему: /topic_add analysis текст" },
  { command: "topic_off", description: "Выключить тему: /topic_off 3" },
  { command: "topic_on", description: "Включить тему: /topic_on 3" },
  { command: "urgent", description: "Срочные новости: /urgent on|off|interval 90|max 3" },
  { command: "quiet", description: "Тихие часы для срочных: /quiet 23 7" },
  { command: "lang", description: "Язык: /lang ky | ru | ky+ru" },
  { command: "images", description: "Картинки к постам: /images on|off" },
  { command: "guide", description: "Еженедельная памятка: /guide вс 12:00 | on | off | now" },
  { command: "now", description: "Опубликовать сейчас: /now analysis [указание]" },
  { command: "pending", description: "Материалы на согласовании" },
  { command: "pause", description: "Остановить автопубликацию" },
  { command: "resume", description: "Возобновить автопубликацию" },
  { command: "help", description: "Список команд" },
];

const HELP = `<b>Управление каналом</b>

<b>График</b>
/status — состояние и публикации за сегодня
/schedule 10:00 18:00 — время публикаций (по Бишкеку)
/slot 18:00 analysis — направление слота: practical (новости, миграция, полезное), analysis (общество, политика, экономика, аналитика), any
/count 3 — минимум публикаций в сутки (слоты добавятся автоматически)

<b>Темы</b>
/topics — список направлений
/topic_add analysis Энергетика и ГЭС Кыргызстана
/topic_off 3, /topic_on 3, /topic_del 3

<b>Срочные новости</b>
/urgent on | off — внеочередные публикации
/urgent interval 90 — как часто проверять (минуты)
/urgent max 3 — не больше N внеочередных в сутки
/quiet 23 7 — не публиковать срочные с 23:00 до 07:00

<b>Прочее</b>
/lang ky | ru | ky+ru — язык постов
/images on | off — карточки-картинки
/now analysis [указание] — подготовить и опубликовать материал вне графика
/guide вс 12:00 — еженедельная памятка для мигрантов (сначала приходит вам на согласование); /guide on | off | now
/pending — материалы с вашим мнением на согласовании
/pause, /resume — остановить или возобновить автопубликацию
/admin_add 123456789 — дать доступ к боту ещё одному человеку (по Telegram ID)`;

const DAY_NAMES = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const DAY_ALIASES: Record<string, number> = {
  вс: 0, пн: 1, вт: 2, ср: 3, чт: 4, пт: 5, сб: 6,
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
  "7": 0, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6,
};

function formatSettings(s: Settings): string {
  const slots = s.slots.map((x) => `• ${x.time} — ${FOCUS_LABEL[x.focus]}`).join("\n");
  const u = s.urgent;
  return [
    `Канал: ${escapeHtml(s.channel)}`,
    `Автопубликация: ${s.paused ? "⏸ на паузе" : "▶️ работает"}`,
    `Минимум в сутки: ${s.minPerDay}`,
    `График (Бишкек):\n${slots}`,
    `Срочные: ${u.enabled ? `вкл, проверка каждые ${u.intervalMin} мин, до ${u.maxPerDay} в сутки, тихие часы ${u.quietFrom}:00–${u.quietTo}:00` : "выкл"}`,
    `Памятка для мигрантов: ${s.guide.enabled ? `раз в неделю, ${DAY_NAMES[s.guide.weekday]} ${s.guide.time}, через ваше согласование` : "выкл"}`,
    `Язык: ${s.language} · Картинки: ${s.images ? "да" : "нет"} · Модель: ${escapeHtml(s.model)}`,
  ].join("\n");
}

function formatTopics(s: Settings): string {
  return s.topics
    .map((t, i) => `${i + 1}. ${t.enabled ? "✅" : "⛔"} [${t.focus}] ${escapeHtml(t.title)}`)
    .join("\n");
}

async function isAuthorized(deps: Deps, tg: BotTelegram, userId: number): Promise<boolean> {
  const owners = await getOwners(deps.store);
  if (owners.includes(userId)) return true;
  if (owners.length) return false;
  // First contact: only the channel's creator or an administrator can claim the bot.
  try {
    const admins = await tg.getChatAdministrators(deps.channel);
    const me = admins.find((a) => a.user.id === userId && !a.user.is_bot);
    if (me && (me.status === "creator" || me.status === "administrator")) {
      await setOwners(deps.store, [userId]);
      return true;
    }
  } catch (e) {
    deps.log(`getChatAdministrators failed: ${String(e)}`);
  }
  return false;
}

export async function handleUpdate(deps: Deps, tg: BotTelegram, update: TgUpdate): Promise<void> {
  if (update.callback_query) {
    const cq = update.callback_query;
    if (!(await isAuthorized(deps, tg, cq.from.id))) {
      await tg.answerCallback(cq.id, "Нет доступа");
      return;
    }
    const [action, id] = (cq.data ?? "").split(":");
    let text = "Неизвестное действие";
    if (action === "approve") text = await approvePending(deps, id);
    if (action === "reject") text = await rejectPending(deps, id);
    await tg.answerCallback(cq.id, text);
    if (cq.message) {
      await tg.editReplyMarkup(cq.message.chat.id, cq.message.message_id).catch(() => undefined);
      await tg.sendMessage(cq.message.chat.id, escapeHtml(text));
    }
    return;
  }

  const msg = update.message;
  if (!msg?.text || !msg.from || msg.chat.type !== "private") return;
  const chatId = msg.chat.id;
  if (!(await isAuthorized(deps, tg, msg.from.id))) {
    await tg.sendMessage(
      chatId,
      "Это служебный бот канала. Доступ есть только у владельца канала.\nВаш Telegram ID: <code>" + msg.from.id + "</code>",
    );
    return;
  }
  const reply = await runCommand(deps, msg.text.trim(), msg.from.id);
  await tg.sendMessage(chatId, reply);
}

export async function runCommand(deps: Deps, text: string, userId: number): Promise<string> {
  const [rawCmd, ...args] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().replace(/@.*$/, "");
  const rest = text.slice(rawCmd.length).trim();
  const s = await loadSettings(deps.store, deps.channel, deps.model);
  const save = async (msg: string) => {
    await saveSettings(deps.store, s);
    return `${msg}\n\n${formatSettings(s)}`;
  };

  switch (cmd) {
    case "/start":
    case "/help":
      return HELP;

    case "/status": {
      const lt = localTime(deps.now());
      const states = await deps.store.slotsForDate(lt.date);
      const today = (await deps.store.recentPosts(deps.now().getTime() - 86_400_000, 20)).filter((p) => p.localDate === lt.date);
      const lines = today.map((p) => `• ${p.status === "published" ? "✅" : "📝"} ${escapeHtml(p.headline)}`);
      const failed = Object.entries(states)
        .filter(([, v]) => v.status === "failed")
        .map(([k, v]) => `• ⚠️ ${escapeHtml(k)}: попыток ${v.attempts}, ${escapeHtml((v.note ?? "").slice(0, 200))}`);
      return [
        formatSettings(s),
        `\n<b>Сегодня (${lt.label})</b>`,
        lines.length ? lines.join("\n") : "Публикаций пока нет.",
        failed.length ? `\n<b>Неудачные попытки</b>\n${failed.join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    }

    case "/schedule": {
      const times = args.map(parseHHMM);
      if (!args.length || times.some((t) => t === null)) return "Укажите время через пробел, например: /schedule 10:00 18:00";
      const uniq = [...new Set(times as number[])].sort((a, b) => a - b);
      const old = s.slots;
      s.slots = uniq.map((t, i) => ({
        time: formatHHMM(t),
        focus: old.find((o) => parseHHMM(o.time) === t)?.focus ?? old[i]?.focus ?? (i % 2 === 0 ? "practical" : "analysis"),
      }));
      s.minPerDay = Math.max(s.minPerDay, s.slots.length);
      if (s.slots.length < s.minPerDay) s.slots = resizeSlots(s.slots, s.minPerDay);
      return save("График обновлён.");
    }

    case "/slot": {
      const t = args[0] ? parseHHMM(args[0]) : null;
      const focus = args[1] ? parseFocus(args[1]) : null;
      if (t === null || !focus) return "Формат: /slot 18:00 analysis (practical | analysis | any)";
      const slot = s.slots.find((x) => parseHHMM(x.time) === t);
      if (!slot) return `Слота ${formatHHMM(t)} нет в графике. Сначала добавьте его через /schedule.`;
      slot.focus = focus;
      return save(`Слот ${slot.time}: ${FOCUS_LABEL[focus]}.`);
    }

    case "/count": {
      const n = Number(args[0]);
      if (!Number.isInteger(n) || n < 1 || n > 12) return "Укажите число от 1 до 12, например: /count 3";
      s.minPerDay = n;
      if (s.slots.length !== n) s.slots = resizeSlots(s.slots, n);
      return save(`Минимум публикаций в сутки: ${n}.`);
    }

    case "/topics":
      return `<b>Тематические направления</b>\n${formatTopics(s)}\n\npractical — для слотов «новости, миграция, полезное», analysis — для «общество, политика, экономика».`;

    case "/topic_add": {
      const focus = args[0] ? parseFocus(args[0]) : null;
      const title = rest.slice(args[0]?.length ?? 0).trim();
      if (!focus || focus === "any" || title.length < 5) return "Формат: /topic_add analysis Энергетика и ГЭС Кыргызстана";
      s.topics.push({ id: `t${Date.now().toString(36)}`, title, focus, enabled: true });
      await saveSettings(deps.store, s);
      return `Тема добавлена.\n\n${formatTopics(s)}`;
    }

    case "/topic_on":
    case "/topic_off":
    case "/topic_del": {
      const i = Number(args[0]) - 1;
      if (!s.topics[i]) return "Укажите номер темы из /topics";
      if (cmd === "/topic_del") s.topics.splice(i, 1);
      else s.topics[i].enabled = cmd === "/topic_on";
      if (!s.topics.some((t) => t.enabled)) return "Должна остаться хотя бы одна включённая тема.";
      await saveSettings(deps.store, s);
      return `Готово.\n\n${formatTopics(s)}`;
    }

    case "/urgent": {
      const sub = (args[0] ?? "").toLowerCase();
      const n = Number(args[1]);
      if (sub === "on" || sub === "off") s.urgent.enabled = sub === "on";
      else if (sub === "interval" && Number.isInteger(n) && n >= 30 && n <= 1440) s.urgent.intervalMin = n;
      else if (sub === "max" && Number.isInteger(n) && n >= 0 && n <= 10) s.urgent.maxPerDay = n;
      else return "Формат: /urgent on | off | interval 90 (от 30 минут) | max 3";
      return save("Настройки срочных публикаций обновлены.");
    }

    case "/quiet": {
      const a = Number(args[0]);
      const b = Number(args[1]);
      if (![a, b].every((x) => Number.isInteger(x) && x >= 0 && x <= 23)) return "Формат: /quiet 23 7";
      s.urgent.quietFrom = a;
      s.urgent.quietTo = b;
      return save("Тихие часы обновлены.");
    }

    case "/lang": {
      const l = (args[0] ?? "").toLowerCase();
      if (l !== "ky" && l !== "ru" && l !== "ky+ru") return "Формат: /lang ky | ru | ky+ru";
      s.language = l;
      return save("Язык обновлён.");
    }

    case "/images": {
      const v = (args[0] ?? "").toLowerCase();
      if (v !== "on" && v !== "off") return "Формат: /images on | off";
      s.images = v === "on";
      return save("Готово.");
    }

    case "/model": {
      if (!args[0] || !/^claude-[a-z0-9-]+$/.test(args[0])) return "Формат: /model claude-opus-5-5";
      s.model = args[0];
      return save("Модель обновлена.");
    }

    case "/pause":
      s.paused = true;
      return save("Автопубликация остановлена. Возобновить: /resume");

    case "/resume":
      s.paused = false;
      return save("Автопубликация возобновлена.");

    case "/now": {
      const focus = args[0] ? parseFocus(args[0]) : null;
      const instruction = (focus ? rest.slice(args[0].length) : rest).trim();
      const n = await enqueueManualRequest(deps.store, { focus: focus ?? "any", instruction: instruction || undefined });
      return `Принято (в очереди: ${n}). Материал будет подготовлен, проверен и опубликован в течение ~10–15 минут; я пришлю уведомление.`;
    }

    case "/guide": {
      const sub = (args[0] ?? "").toLowerCase();
      if (sub === "on" || sub === "off") {
        s.guide.enabled = sub === "on";
        return save(sub === "on" ? "Еженедельная памятка включена." : "Еженедельная памятка выключена.");
      }
      if (sub === "now") {
        const n = await enqueueManualRequest(deps.store, { focus: "practical", guide: true, instruction: rest.slice(3).trim() || undefined });
        return `Принято (в очереди: ${n}). Памятка будет подготовлена и проверена за ~10–15 минут и придёт вам на согласование.`;
      }
      const day = DAY_ALIASES[sub.slice(0, 3)] ?? DAY_ALIASES[sub.slice(0, 2)];
      const t = args[1] ? parseHHMM(args[1]) : null;
      if (day === undefined || t === null) return "Формат: /guide вс 12:00 (день: пн вт ср чт пт сб вс) | /guide on | /guide off | /guide now [тема]";
      s.guide = { enabled: true, weekday: day, time: formatHHMM(t) };
      return save(`Памятка: каждую неделю, ${DAY_NAMES[day]} ${s.guide.time}. Сначала придёт вам на согласование.`);
    }

    case "/pending": {
      const list = await deps.store.postsByStatus("pending", 10);
      if (!list.length) return "Нет материалов на согласовании.";
      return list.map((p) => `• ${escapeHtml(p.headline)}\n  /approve_${p.id}  /reject_${p.id}`).join("\n\n");
    }

    case "/admin_add": {
      const id = Number(args[0]);
      if (!Number.isInteger(id) || id <= 0) return "Формат: /admin_add 123456789 (Telegram ID; человек узнает его, написав боту)";
      const owners = await getOwners(deps.store);
      await setOwners(deps.store, [...owners, id]);
      return `Доступ выдан пользователю ${id}.`;
    }

    default: {
      const m = /^\/(approve|reject)_([a-z0-9]+)$/.exec(cmd);
      if (m) return m[1] === "approve" ? approvePending(deps, m[2]) : rejectPending(deps, m[2]);
      void userId;
      return "Неизвестная команда. /help — список команд.";
    }
  }
}
