import {
  answerCallbackQuery,
  answerInlineQuery,
  escapeHtml,
  getChat,
  sendMessage,
  type TgCallbackQuery,
  type TgChat,
  type TgChatMemberUpdated,
  type TgBotCommand,
  type TgInlineKeyboardMarkup,
  type TgInlineQuery,
  type TgInlineQueryResultArticle,
  type TgMessage,
  type TgUser,
} from "./telegram.ts";

export interface TelegramUpdate {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
  callback_query?: TgCallbackQuery;
  inline_query?: TgInlineQuery;
  my_chat_member?: TgChatMemberUpdated;
}

interface UserInfo {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  language: string;
  premium: boolean;
}

interface MessageContext {
  update: TelegramUpdate;
  message: TgMessage;
  edited: boolean;
}

/** Command menu registered with Telegram via `setMyCommands`. */
export const BOT_COMMANDS: readonly TgBotCommand[] = [
  { command: "start", description: "Welcome message" },
  { command: "me", description: "Show your Telegram details" },
  { command: "id", description: "Show update, message, user and chat IDs" },
  { command: "chat", description: "Show the current chat details" },
  { command: "json", description: "Show a safe JSON view of the update" },
  { command: "help", description: "List all commands" },
];

/** Inline keyboard attached to /me, /help and echo replies. */
export function buildMeKeyboard(): TgInlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: "Show JSON", callback_data: "json" },
        { text: "Chat info", callback_data: "chat" },
      ],
      [
        { text: "Share info", switch_inline_query: "" },
        { text: "Share here", switch_inline_query_current_chat: "" },
      ],
      [{ text: "Help", callback_data: "help" }],
    ],
  };
}

const ME_KEYBOARD: TgInlineKeyboardMarkup = buildMeKeyboard();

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
    ...chatInfoLines(chat),
  ].join("\n");
}

function chatInfoLines(chat: TgChat): string[] {
  const lines = [
    `<code>Chat type : ${escapeHtml(chat.type)}</code>`,
    `<code>Chat ID   : ${chat.id}</code>`,
  ];
  if (chat.title) lines.push(`<code>Chat title: ${escapeHtml(chat.title)}</code>`);
  if (chat.username) lines.push(`<code>Chat user : @${escapeHtml(chat.username)}</code>`);
  if (chat.is_forum !== undefined) {
    lines.push(`<code>Forum     : ${chat.is_forum ? "Yes" : "No"}</code>`);
  }
  if (chat.description) {
    lines.push(`<code>Description: ${escapeHtml(chat.description)}</code>`);
  }
  if (chat.bio) {
    lines.push(`<code>Bio        : ${escapeHtml(chat.bio)}</code>`);
  }
  if (typeof chat.member_count === "number") {
    lines.push(`<code>Members    : ${chat.member_count}</code>`);
  }
  if (typeof chat.slow_mode_delay === "number" && chat.slow_mode_delay > 0) {
    lines.push(`<code>Slow mode  : ${chat.slow_mode_delay}s</code>`);
  }
  return lines;
}

function chatInfoText(chat: TgChat): string {
  return ["<b>Chat details</b>", "", ...chatInfoLines(chat)].join("\n");
}

/** Enrich the update's chat payload with live getChat details; fall back to the update on error. */
async function fetchChatDetails(chat: TgChat): Promise<TgChat> {
  try {
    const full = await getChat(chat.id);
    if (full && typeof full === "object") {
      return { ...chat, ...full };
    }
  } catch (err) {
    console.error("getChat error:", err);
  }
  return chat;
}

/** Send forum replies back into the topic the update came from. */
export function topicThreadOptions(message?: TgMessage): { message_thread_id?: number } {
  if (message?.is_topic_message && message.message_thread_id !== undefined) {
    return { message_thread_id: message.message_thread_id };
  }
  return {};
}

function idInfoText(ctx: MessageContext): string {
  const { update, message } = ctx;
  const lines = [
    "<b>IDs</b>",
    "",
    `<code>Update ID : ${update.update_id}</code>`,
    `<code>Message ID: ${message.message_id}</code>`,
    `<code>User ID   : ${message.from?.id ?? "-"}</code>`,
    `<code>Chat ID   : ${message.chat.id}</code>`,
    ...(message.message_thread_id
      ? [`<code>Thread ID : ${message.message_thread_id}</code>`]
      : []),
  ];

  const replied = message.reply_to_message;
  if (replied) {
    lines.push(
      "",
      "<b>Replied message</b>",
      `<code>Message ID: ${replied.message_id}</code>`,
      `<code>User ID   : ${replied.from?.id ?? "-"}</code>`
    );
    if (replied.from?.username) {
      lines.push(`<code>Username  : @${escapeHtml(replied.from.username)}</code>`);
    }
  }

  return lines.join("\n");
}

function helpText(): string {
  return [
    "<b>UserInfoBot</b>",
    "",
    "<code>/start</code> — welcome message",
    "<code>/me</code> — show your Telegram details",
    "<code>/id</code> — show update, message, user and chat IDs",
    "<code>/chat</code> — show the current chat details",
    "<code>/json</code> — show a safe JSON view of the update",
    "<code>/help</code> — this list",
    "",
    "Or simply send any message and I'll echo your details back.",
    "",
    "Use Share info or Share here on this keyboard to post your details as an inline card.",
    "Inline mode: mention the bot followed by any text in a chat to share your details.",
  ].join("\n");
}

function truncate(value: string, max = 3500): string {
  return value.length > max ? `${value.slice(0, max)}\n… (truncated)` : value;
}

function safePayload(value: unknown, max = 3500): string {
  const json = truncate(JSON.stringify(value, null, 2), max);
  return `<pre>${escapeHtml(json)}</pre>`;
}

function updateJson(update: TelegramUpdate): string {
  const message = update.message ?? update.edited_message;
  return safePayload({
    update_id: update.update_id,
    message: message
      ? {
          message_id: message.message_id,
          message_thread_id: message.message_thread_id,
          date: message.date,
          edit_date: message.edit_date,
          from: message.from,
          chat: message.chat,
          text: message.text,
        }
      : undefined,
    callback_query: update.callback_query
      ? {
          id: update.callback_query.id,
          data: update.callback_query.data,
          from: update.callback_query.from,
          message: update.callback_query.message
            ? {
                message_id: update.callback_query.message.message_id,
                chat: update.callback_query.message.chat,
                text: update.callback_query.message.text,
              }
            : undefined,
        }
      : undefined,
  });
}

/** Build the article results shown for Telegram inline queries. */
export function buildInlineResults(
  from: TgUser,
  query: string
): TgInlineQueryResultArticle[] {
  const user = toUserInfo(from);
  const details = [
    "<b>Telegram details</b>",
    "",
    `<code>User ID   : ${user.id}</code>`,
    `<code>First name: ${escapeHtml(user.firstName || "-")}</code>`,
    `<code>Last name : ${escapeHtml(user.lastName || "-")}</code>`,
    `<code>Username  : @${escapeHtml(user.username || "-")}</code>`,
    `<code>Language  : ${escapeHtml(user.language || "-")}</code>`,
    `<code>Premium   : ${user.premium ? "Yes" : "No"}</code>`,
    ...(query.trim()
      ? ["", `<b>Query</b>`, `<code>${escapeHtml(query.trim())}</code>`]
      : []),
  ].join("\n");

  const json = safePayload({
    from,
    query,
  });

  return [
    {
      type: "article",
      id: "telegram-details",
      title: "My Telegram details",
      description: `User ID ${user.id}${user.username ? ` · @${user.username}` : ""}`,
      input_message_content: {
        message_text: details,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      },
    },
    {
      type: "article",
      id: "telegram-json",
      title: "My Telegram details (JSON)",
      description: "Share a safely escaped JSON view of your Telegram profile.",
      input_message_content: {
        message_text: json,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      },
    },
  ];
}

async function handleInlineQuery(query: TgInlineQuery): Promise<void> {
  await answerInlineQuery(query.id, buildInlineResults(query.from, query.query), {
    cache_time: 0,
    is_personal: true,
  });
}

/** True only when the bot itself was newly added to a group or supergroup. */
export function shouldGreetGroup(member: TgChatMemberUpdated): boolean {
  const chatType = member.chat?.type;
  if (chatType !== "group" && chatType !== "supergroup") return false;

  const previous = member.old_chat_member?.status;
  const next = member.new_chat_member?.status;
  const wasOut = previous === "left" || previous === "kicked";
  const nowIn = next === "member" || next === "administrator";
  return wasOut && nowIn;
}

function groupWelcomeText(chat: TgChat): string {
  const title = chat.title ? `<b>${escapeHtml(chat.title)}</b>` : "this chat";
  return [
    `Thanks for adding me to ${title}!`,
    "",
    "I can show anyone the Telegram details available to a bot: user ID, username, language, chat info and a safe JSON view.",
    "",
    "<code>/me</code> - show your details",
    "<code>/id</code> - show update and chat IDs",
    "<code>/chat</code> - show chat details",
    "<code>/json</code> - show a JSON view",
    "<code>/help</code> - list commands",
    "",
    "You can also use me inline in any chat.",
  ].join("\n");
}

async function handleMyChatMember(member: TgChatMemberUpdated): Promise<void> {
  if (!shouldGreetGroup(member)) return;

  await sendMessage(member.chat.id, groupWelcomeText(member.chat), {
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: ME_KEYBOARD,
  });
}

async function handleMessage(ctx: MessageContext): Promise<void> {
  const { update, message } = ctx;
  const user = message.from ? toUserInfo(message.from) : null;
  const text = message.text ?? message.caption;
  const cmd = (text ?? "").trim().split(/\s+/)[0] ?? "";
  const lower = cmd.split("@")[0].toLowerCase();
  const prefix = ctx.edited ? "✏️ <b>Edited message</b>\n\n" : "";

  let reply: string;
  let keyboard: TgInlineKeyboardMarkup | undefined;

  switch (lower) {
    case "/start":
      reply = [
        "<b>Hello</b>",
        "",
        "I'm UserInfoBot. Send me any message to see the details Telegram exposes about you.",
        "",
        "Commands:",
        "<code>/me</code> — show your info",
        "<code>/id</code> — show update and chat IDs",
        "<code>/chat</code> — show chat details",
        "<code>/json</code> — show a JSON view",
        "<code>/help</code> — list commands",
      ].join("\n");
      break;

    case "/me":
      if (user) {
        reply = userInfoText(user, message.chat);
        keyboard = ME_KEYBOARD;
      } else {
        reply = "Could not determine a user for this message.";
      }
      break;

    case "/id":
      reply = idInfoText(ctx);
      break;

    case "/chat":
      reply = chatInfoText(await fetchChatDetails(message.chat));
      break;

    case "/json":
      reply = updateJson(update);
      break;

    case "/help":
      reply = helpText();
      keyboard = ME_KEYBOARD;
      break;

    default:
      if (user) {
        reply = [
          userInfoText(user, message.chat),
          "",
          "Send /help to see all commands.",
        ].join("\n");
        keyboard = ME_KEYBOARD;
      } else if (message.chat.type === "channel" || message.chat.type === "supergroup") {
        reply = [
          "I received a message without a sender (likely a channel post).",
          "",
          chatInfoText(message.chat),
        ].join("\n");
      } else {
        reply = "Hello! Send /start to begin.";
      }
      break;
  }

  await sendMessage(message.chat.id, prefix + reply, {
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...topicThreadOptions(message),
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

async function handleCallbackQuery(query: TgCallbackQuery): Promise<void> {
  try {
    await answerCallbackQuery(query.id);
  } catch (err) {
    // Answering is best-effort; the reply below is the useful part.
    console.error("answerCallbackQuery error:", err);
  }

  const chat = query.message?.chat;
  if (!chat) return;

  let reply: string;
  switch (query.data) {
    case "json":
      reply = safePayload({
        callback_query_id: query.id,
        data: query.data,
        from: query.from,
        message: query.message
          ? {
              message_id: query.message.message_id,
              chat: query.message.chat,
              text: query.message.text,
            }
          : undefined,
      });
      break;
    case "chat":
      reply = chatInfoText(await fetchChatDetails(chat));
      break;
    case "help":
      reply = helpText();
      break;
    default:
      reply = "Unknown action. Send /help to see the available commands.";
      break;
  }

  await sendMessage(chat.id, reply, {
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...topicThreadOptions(query.message),
  });
}

/** Route one incoming Telegram update to the command/handler logic. */
export async function handleUpdate(update: TelegramUpdate): Promise<void> {
  try {
    if (update.inline_query) {
      await handleInlineQuery(update.inline_query);
      return;
    }

    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query);
      return;
    }

    if (update.my_chat_member) {
      await handleMyChatMember(update.my_chat_member);
      return;
    }

    const message = update.message ?? update.edited_message;
    if (!message || !message.chat) return;

    await handleMessage({
      update,
      message,
      edited: Boolean(update.edited_message),
    });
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
