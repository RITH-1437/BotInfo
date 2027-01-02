const API_BASE = "https://api.telegram.org";

function token(): string {
  const value = process.env.TELEGRAM_BOT_TOKEN;
  if (!value) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return value;
}

/** Call an arbitrary Bot API method. Throws on non-OK responses. */
export async function callApi<T = unknown>(
  method: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(8000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
    result?: T;
  };

  if (!res.ok || data.ok === false) {
    throw new Error(
      `Telegram ${method} failed (${res.status}): ${data.description ?? "unknown error"}`
    );
  }

  return data.result as T;
}

export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface TgChat {
  id: number;
  type: string;
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  is_forum?: boolean;
  description?: string;
  bio?: string;
  member_count?: number;
  slow_mode_delay?: number;
}

export interface TgMessage {
  message_id: number;
  message_thread_id?: number;
  is_topic_message?: boolean;
  chat: TgChat;
  from?: TgUser;
  date: number;
  text?: string;
  caption?: string;
  edit_date?: number;
  reply_to_message?: TgMessage;
}

export interface TgInlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
}

/** Update types the bot asks Telegram to deliver to the webhook. */
export const ALLOWED_UPDATES = [
  "message",
  "edited_message",
  "callback_query",
  "inline_query",
  "my_chat_member",
] as const;

export interface TgBotCommand {
  command: string;
  description: string;
}

export interface TgChatMember {
  user: TgUser;
  status: string;
  custom_title?: string;
  is_anonymous?: boolean;
}

export interface TgChatMemberUpdated {
  chat: TgChat;
  from: TgUser;
  date: number;
  old_chat_member: TgChatMember;
  new_chat_member: TgChatMember;
  invite_link?: string;
}

export interface TgInlineKeyboardMarkup {
  inline_keyboard: TgInlineKeyboardButton[][];
}

export interface TgCallbackQuery {
  id: string;
  from: TgUser;
  message?: TgMessage;
  data?: string;
}

export interface TgInlineQuery {
  id: string;
  from: TgUser;
  query: string;
  offset: string;
  chat_type?: string;
}

export interface TgInlineQueryResultArticle {
  type: "article";
  id: string;
  title: string;
  description?: string;
  input_message_content: {
    message_text: string;
    parse_mode?: "HTML";
    disable_web_page_preview?: boolean;
  };
}

export async function sendMessage(
  chatId: number | string,
  text: string,
  extra: {
    parse_mode?: "HTML" | "MarkdownV2";
    disable_web_page_preview?: boolean;
    reply_to_message_id?: number;
    message_thread_id?: number;
    reply_markup?: TgInlineKeyboardMarkup;
  } = {}
): Promise<TgMessage> {
  return callApi<TgMessage>("sendMessage", {
    chat_id: chatId,
    text,
    ...extra,
  });
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
  showAlert = false
): Promise<boolean> {
  return callApi<boolean>("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
    ...(showAlert ? { show_alert: true } : {}),
  });
}

export async function answerInlineQuery(
  inlineQueryId: string,
  results: TgInlineQueryResultArticle[],
  extra: { cache_time?: number; is_personal?: boolean } = {}
): Promise<boolean> {
  return callApi<boolean>("answerInlineQuery", {
    inline_query_id: inlineQueryId,
    results,
    ...extra,
  });
}

export async function getMe(): Promise<TgUser> {
  return callApi<TgUser>("getMe");
}

/** Fetch the full chat object; adds description, member count and slow-mode when available. */
export async function getChat(chatId: number | string): Promise<TgChat> {
  return callApi<TgChat>("getChat", { chat_id: chatId });
}

export async function setWebhook(url: string, secret?: string): Promise<boolean> {
  return callApi<boolean>("setWebhook", {
    url,
    allowed_updates: [...ALLOWED_UPDATES],
    ...(secret ? { secret_token: secret } : {}),
  });
}

/** Publish the bot's command menu shown in Telegram clients. */
export async function setMyCommands(commands: readonly TgBotCommand[]): Promise<boolean> {
  return callApi<boolean>("setMyCommands", { commands });
}

export async function deleteWebhook(): Promise<boolean> {
  return callApi<boolean>("deleteWebhook");
}

export async function getWebhookInfo(): Promise<{
  url: string;
  pending_update_count: number;
  last_error_message?: string;
  last_error_date?: number;
}> {
  return callApi<{
    url: string;
    pending_update_count: number;
    last_error_message?: string;
    last_error_date?: number;
  }>("getWebhookInfo");
}

/** Escape a value for use inside `parse_mode: "HTML"` replies. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escape a value for use inside `parse_mode: "MarkdownV2"` replies. */
export function escapeMarkdownV2(value: string): string {
  return value.replace(/[\\_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}
