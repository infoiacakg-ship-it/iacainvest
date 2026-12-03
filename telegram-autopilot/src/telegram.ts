// Minimal Telegram Bot API client. Only the methods the system needs.

export interface InlineButton {
  text: string;
  callback_data: string;
}

export interface TgMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: { id: number; username?: string; first_name?: string };
  text?: string;
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: {
    id: string;
    from: { id: number };
    message?: TgMessage;
    data?: string;
  };
}

export class TelegramError extends Error {
  constructor(
    public method: string,
    public code: number,
    public description: string,
  ) {
    super(`Telegram ${method} failed (${code}): ${description}`);
  }
}

export class Telegram {
  private token: string;
  constructor(
    token: string,
    private fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {
    // Tokens pasted into the dashboard often carry spaces or line breaks.
    this.token = token.replace(/\s+/g, "").replace(/^bot/, "");
  }

  private async call<T>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
    const init: RequestInit =
      body instanceof FormData
        ? { method: "POST", body }
        : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    const res = await this.fetchImpl(`https://api.telegram.org/bot${this.token}/${method}`, init);
    const data = (await res.json()) as { ok: boolean; result: T; error_code?: number; description?: string };
    if (!data.ok) throw new TelegramError(method, data.error_code ?? res.status, data.description ?? "unknown error");
    return data.result;
  }

  sendMessage(chatId: string | number, html: string, buttons?: InlineButton[][], disablePreview = true) {
    return this.call<TgMessage>("sendMessage", {
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: disablePreview },
      ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
  }

  sendPhoto(chatId: string | number, png: Uint8Array, captionHtml: string, buttons?: InlineButton[][]) {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", captionHtml);
    form.append("parse_mode", "HTML");
    if (buttons) form.append("reply_markup", JSON.stringify({ inline_keyboard: buttons }));
    form.append("photo", new Blob([png], { type: "image/png" }), "card.png");
    return this.call<TgMessage>("sendPhoto", form);
  }

  answerCallback(id: string, text: string) {
    return this.call<boolean>("answerCallbackQuery", { callback_query_id: id, text });
  }

  editReplyMarkup(chatId: number, messageId: number) {
    return this.call<unknown>("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } });
  }

  getChatAdministrators(chatId: string) {
    return this.call<Array<{ status: string; user: { id: number; is_bot: boolean } }>>("getChatAdministrators", { chat_id: chatId });
  }

  getMe() {
    return this.call<{ id: number; username: string }>("getMe", {});
  }

  setWebhook(url: string, secret: string) {
    return this.call<boolean>("setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false,
    });
  }

  setMyCommands(commands: Array<{ command: string; description: string }>) {
    return this.call<boolean>("setMyCommands", { commands });
  }
}

/** Derive the webhook secret from the bot token so no extra secret has to be configured. */
export async function webhookSecret(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`webhook:${token}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}
