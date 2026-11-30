import { escapeHtml, sendMessage, type TgChat, type TgUser } from "./telegram";

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: TgChat;
    from?: TgUser;
    date: number;
    text?: string;
  };
  edited_message?: {
    message_id: number;
    chat: TgChat;
    from?: TgUser;
    date: number;
    edit_date?: number;
    text?: string;
  };
}

interface UserInfo {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  language: string;
  premium: boolean;
}

function toUserInfo(from: TgUser): UserInfo {
  return {
    id: from.id,
    firstName: from.first_name ?? "",
    lastName: from.last_name ?? "",
    username: from.username ?? "",
    language: from.language_code ?? "",
    premium: from.is_premium ?? false,
  };
}

function userInfoText(u: UserInfo, chat: TgChat): string {
  return [
    "<b>Your details</b>",
    "",
    `<code>User ID   : ${u.id}</code>`,
    `<code>First name: ${escapeHtml(u.firstName || "-")}</code>`,
    `<code>Last name : ${escapeHtml(u.lastName || "-")}</code>`,
    `<code>Username  : @${escapeHtml(u.username || "-")}</code>`,
    `<code>Language  : ${escapeHtml(u.language || "-")}</code>`,
    `<code>Premium   : ${u.premium ? "Yes" : "No"}</code>`,
    "",
    `<code>Chat type : ${escapeHtml(chat.type)}</code>`,
    `<code>Chat ID   : ${chat.id}</code>`,
  ].join("\n");
}

async function handleMessage(
  chat: TgChat,
  from: TgUser | undefined,
  text: string | undefined
): Promise<void> {
  const user = from ? toUserInfo(from) : null;
  const cmd = (text ?? "").trim().split(/\s+/)[0] ?? "";
  const lower = cmd.split("@")[0].toLowerCase();

  let reply: string;

  switch (lower) {
    case "/start":
      reply = [
        "<b>Hello</b>",
        "",
        "I'm UserInfoBot. Send me any message to see the details Telegram exposes about you.",
        "",
        "Commands:",
        "<code>/me</code> — show your info",
        "<code>/help</code> — list commands",
      ].join("\n");
      break;

    case "/me":
      if (user) {
        reply = userInfoText(user, chat);
      } else {
        reply = "Could not determine a user for this message.";
      }
      break;

    case "/help":
      reply = [
        "<b>UserInfoBot</b>",
        "",
        "<code>/start</code> — welcome message",
        "<code>/me</code> — show your Telegram details",
        "<code>/help</code> — this list",
        "",
        "Or simply send any message and I'll echo your details back.",
      ].join("\n");
      break;

    default:
      if (user) {
        reply = [
          userInfoText(user, chat),
          "",
          "Send /help to see all commands.",
        ].join("\n");
      } else {
        reply = "Hello! Send /start to begin.";
      }
      break;
  }

  await sendMessage(chat.id, reply, { parse_mode: "HTML" });
}

/** Route one incoming Telegram update to the command/handler logic. */
export async function handleUpdate(update: TelegramUpdate): Promise<void> {
  const message = update.message ?? update.edited_message;
  if (!message || !message.chat) return;

  try {
    await handleMessage(message.chat, message.from, message.text);
  } catch (err) {
    // Never let a single failed reply crash the webhook request.
    console.error("handleUpdate error:", err);
  }
}

/** The full webhook URL used by `npm run webhook set`. */
export function webhookUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}/api/webhook`;
}