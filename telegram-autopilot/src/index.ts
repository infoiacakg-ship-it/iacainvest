import { factCheck, writePost } from "./claude";
import { renderCard } from "./card";
import { findPhoto } from "./photo";
import { COMMANDS, handleUpdate } from "./bot";
import { tick, type Deps } from "./engine";
import { D1Store, loadSettings } from "./store";
import { Telegram, webhookSecret, type TgUpdate } from "./telegram";
import { localTime } from "./time";

export interface Env {
  DB: D1Database;
  BROWSER?: Fetcher;
  /** Channel username (with @) or numeric id */
  CHANNEL: string;
  /** Default Claude model; can be changed later with /model */
  MODEL: string;
  TELEGRAM_BOT_TOKEN: string;
  ANTHROPIC_API_KEY: string;
}

async function urlExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; channel-factcheck/1.0)" },
      signal: AbortSignal.timeout(10_000),
    });
    res.body?.cancel();
    // 403/429/5xx often mean bot protection on a real page; only "not found" counts as missing.
    return res.status !== 404 && res.status !== 410;
  } catch {
    return false;
  }
}

async function makeDeps(env: Env): Promise<{ deps: Deps; tg: Telegram }> {
  const store = new D1Store(env.DB);
  const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);
  const settings = await loadSettings(store, env.CHANNEL, env.MODEL);
  const claude = { apiKey: env.ANTHROPIC_API_KEY, model: settings.model };
  const deps: Deps = {
    store,
    tg,
    write: (task) => writePost(claude, task),
    check: (draft, now) => factCheck(claude, draft, now),
    render: env.BROWSER ? (html) => renderCard(env.BROWSER!, html) : undefined,
    urlExists,
    findPhoto: (q) => findPhoto(q),
    now: () => new Date(),
    channel: env.CHANNEL,
    model: env.MODEL,
    log: (m) => console.log(m),
  };
  return { deps, tg };
}

function missingSecrets(env: Env): string[] {
  return (["TELEGRAM_BOT_TOKEN", "ANTHROPIC_API_KEY"] as const).filter((k) => !env[k]);
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === "/telegram" && req.method === "POST") {
      if (!env.TELEGRAM_BOT_TOKEN) return new Response("not configured", { status: 503 });
      const expected = await webhookSecret(env.TELEGRAM_BOT_TOKEN);
      if (req.headers.get("x-telegram-bot-api-secret-token") !== expected) return new Response("forbidden", { status: 403 });
      const update = (await req.json()) as TgUpdate;
      const { deps, tg } = await makeDeps(env);
      ctx.waitUntil(handleUpdate(deps, tg, update).catch((e) => console.error("update failed", e)));
      return new Response("ok");
    }

    if (url.pathname === "/setup") {
      const missing = missingSecrets(env);
      if (missing.length) return Response.json({ ok: false, missing_secrets: missing }, { status: 503 });
      const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);
      let me: { id: number; username: string };
      try {
        me = await tg.getMe();
      } catch (e) {
        // Diagnostics without revealing the secret part: the bot id before ":" is public.
        const t = env.TELEGRAM_BOT_TOKEN.replace(/\s+/g, "").replace(/^bot/, "");
        const m = /^(\d+):([A-Za-z0-9_-]+)$/.exec(t);
        return Response.json(
          {
            ok: false,
            token_check: {
              length: t.length,
              format_ok: !!m && m[2].length === 35,
              bot_id: m ? m[1] : null,
              secret_part_length: m ? m[2].length : null,
            },
            error: "Telegram не принял токен бота (TELEGRAM_BOT_TOKEN). Проверьте, что вставлен новый токен от @BotFather целиком, в формате 123456789:AAAA...",
            details: String(e),
          },
          { status: 400 },
        );
      }
      await tg.setWebhook(`${url.origin}/telegram`, await webhookSecret(env.TELEGRAM_BOT_TOKEN));
      await tg.setMyCommands(COMMANDS);
      let botIsAdmin = false;
      try {
        const admins = await tg.getChatAdministrators(env.CHANNEL);
        botIsAdmin = admins.some((a) => a.user.id === me.id);
      } catch {
        botIsAdmin = false;
      }
      return Response.json({
        ok: true,
        bot: `@${me.username}`,
        webhook: `${url.origin}/telegram`,
        channel: env.CHANNEL,
        bot_is_channel_admin: botIsAdmin,
        next_step: botIsAdmin
          ? `Напишите боту @${me.username} команду /start с аккаунта владельца канала.`
          : `Добавьте @${me.username} администратором канала ${env.CHANNEL} с правом публикации сообщений и откройте /setup ещё раз.`,
      });
    }

    if (url.pathname === "/health") {
      const store = new D1Store(env.DB);
      const settings = await loadSettings(store, env.CHANNEL, env.MODEL);
      const lt = localTime(new Date());
      return Response.json({
        ok: true,
        now_bishkek: lt.label,
        missing_secrets: missingSecrets(env),
        paused: settings.paused,
        slots: settings.slots,
        published_today: await store.countPublished(lt.date),
        last_tick: await store.getKV("last_tick"),
      });
    }

    return new Response("Siraj Adilov channel autopilot", { status: 200 });
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (missingSecrets(env).length) {
      console.log("secrets are not configured yet");
      return;
    }
    const run = async () => {
      const { deps } = await makeDeps(env);
      let result: string;
      try {
        result = await tick(deps);
      } catch (e) {
        result = `error: ${e instanceof Error ? e.message : String(e)}`;
        console.error(e);
      }
      await deps.store.setKV("last_tick", JSON.stringify({ at: localTime(new Date()).label, result }));
    };
    ctx.waitUntil(run());
  },
} satisfies ExportedHandler<Env>;
