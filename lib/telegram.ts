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
}

export interface TgMessage {
  message_id: number;
  chat: TgChat;
  from?: TgUser;
  date: number;
  text?: string;
  reply_to_message?: TgMessage;
}

export async function sendMessage(
  chatId: number | string,
  text: string,
  extra: {
    parse_mode?: "HTML" | "MarkdownV2";
    disable_web_page_preview?: boolean;
    reply_to_message_id?: number;
  } = {}
): Promise<TgMessage> {
  return callApi<TgMessage>("sendMessage", {
    chat_id: chatId,
    text,
    ...extra,
  });
}

export async function getMe(): Promise<TgUser> {
  return callApi<TgUser>("getMe");
}

export async function setWebhook(url: string, secret?: string): Promise<boolean> {
  return callApi<boolean>("setWebhook", {
    url,
    allowed_updates: ["message", "edited_message"],
    ...(secret ? { secret_token: secret } : {}),
  });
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