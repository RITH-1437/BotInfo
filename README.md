# UserInfoBot

A Telegram bot that reports the details Telegram exposes about whoever messages it (name, username, user ID, language, chat info, and more). Deployed on Vercel as serverless functions using Telegram **webhooks** — there is no long-running polling process.

## How it works

- Vercel hosts a single serverless endpoint: `POST /api/webhook` (`app/api/webhook/route.ts`).
- When the user sends a message, Telegram POSTs an **update** JSON payload to that endpoint.
- The route validates the request and passes the update to `handleUpdate()` in `lib/bot.ts`, which routes it to the command handlers.
- Each handler replies by calling the Telegram Bot API (`lib/telegram.ts`) with `sendMessage`.
- The endpoint responds `200 { "ok": true }` as soon as the update is processed; a non-2xx response makes Telegram retry.

```
User (Telegram) ──message──▶ Bot API ──webhook POST──▶ Vercel /api/webhook
                                                        │ route.ts
                                                        ▼
                                                    lib/bot.ts
                                                        │ reply (sendMessage)
                                                        ▼
                                                Telegram Bot API
                                                        └──▶ User's chat
```

The project is a minimal Next.js (App Router) app. The only purpose of the web pages is to give Vercel a valid app structure; all real functionality lives in the API route.

## Commands

| Command   | Behavior                                        |
| --------- | ----------------------------------------------- |
| `/start`  | Welcome message                                 |
| `/me`     | Show your name, username, user ID, language, premium status, chat type, and chat ID. Adds inline buttons for JSON, chat info, and sharing your details inline. |
| `/id`     | Show the Telegram update ID, message ID, user ID, chat ID, topic/thread ID when present, and the replied message's ID, user ID, and username when replying to a message. |
| `/chat`   | Show chat type, ID, title, username, and forum status, plus live details fetched via `getChat` (description or bio, member count, slow mode) when available. |
| `/json`   | Show a safely escaped, pretty-printed JSON view of the update (truncated to fit Telegram). |
| `/help`   | List commands                                   |
| any text  | Echo your details back                          |
| inline    | Mention the bot in any chat followed by text to share your details as an inline article (also offers a JSON article). |

Edited messages are acknowledged with an "Edited message" header. Replies in forum topics are sent back into the topic they came from. Inline-button taps (`Show JSON`, `Chat info`, `Help`) are answered with `answerCallbackQuery` and a follow-up message. `Share info` opens Telegram's chat picker and starts inline mode with this bot; `Share here` opens inline mode in the current chat so you can post your details card directly into the conversation.

When the bot is added to a group or supergroup (`my_chat_member`), it greets the chat with a short command overview and the same inline keyboard. Removals, promotions and private-chat changes stay silent.

## Environment variables

All secrets live in environment variables. **Never commit them** — `.env` is already in `.gitignore`, and the sample file `.env.example` contains only placeholders.

| Variable               | Required | Description                                                        |
| ---------------------- | -------- | ------------------------------------------------------------------ |
| `TELEGRAM_BOT_TOKEN`   | Yes      | Bot token from [@BotFather](https://t.me/BotFather). Used for all Bot API calls. |
| `TELEGRAM_WEBHOOK_SECRET` | No    | Optional secret string. If set, Telegram sends it as the `X-Telegram-Bot-Api-Secret-Token` header on every webhook POST, and the endpoint rejects requests that don't carry it. Set it when registering the webhook. |
| `WEBHOOK_URL`          | No       | Public URL of the app (e.g. `https://your-project.vercel.app`). Only used by `npm run webhook set` to build the webhook URL. |

## Run locally

```bash
npm install
cp .env.example .env     # then fill in TELEGRAM_BOT_TOKEN
npm run dev
```

The endpoint is now listening at `http://localhost:3000/api/webhook`. Run the dependency-free unit tests with:

```bash
npm test
```

The tests cover HTML/MarkdownV2 escaping, update validation, webhook-secret verification, the inline keyboard/command menu, `/me` + inline-query handling, group-onboarding (`my_chat_member`) replies, forum-topic replies, `/id` replied-message details, `/chat` live `getChat` enrichment with error fallback, and callback queries against a mocked Bot API. You can verify the endpoint with:

```bash
curl -X POST http://localhost:3000/api/webhook \
  -H "Content-Type: application/json" \
  -d '{"update_id":1,"message":{"message_id":1,"chat":{"id":123,"type":"private"},"from":{"id":123,"first_name":"Test"},"date":1700000000,"text":"/start"}}'
```

Expect `200 {"ok":true}`. (Telegram cannot reach your localhost, so live replies only happen once deployed — this test only proves the endpoint processes updates.)

## Deploy to Vercel

1. Push this repository to GitHub.
2. On [Vercel](https://vercel.com), click **New Project** and import the repo.
3. Vercel detects Next.js automatically. No framework configuration needed.
4. Under **Project → Settings → Environment Variables**, add:
   - `TELEGRAM_BOT_TOKEN` (your bot token)
   - `TELEGRAM_WEBHOOK_SECRET` (optional, but recommended; generate a random string)
5. Deploy. Note your production URL, e.g. `https://your-project.vercel.app`.

## Configure the Telegram webhook

Once deployed, register the webhook. Telegram only accepts **HTTPS** URLs.

From this project's root, after deploying:

```bash
npm run webhook set https://your-project.vercel.app
```

This calls Telegram's `setWebhook` with `https://your-project.vercel.app/api/webhook` (requesting `message`, `edited_message`, `callback_query`, `inline_query` and `my_chat_member` updates), automatically sends `secret_token` when `TELEGRAM_WEBHOOK_SECRET` is set, and publishes the bot's command menu via `setMyCommands`.

To re-publish only the command menu (for example after editing command descriptions):

```bash
npm run webhook commands
```

Or do it directly:

```bash
curl "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook" \
  -d "url=https://your-project.vercel.app/api/webhook"
```

## Verify the webhook

```bash
npm run webhook info
```

Returns the webhook status from Telegram's `getWebhookInfo`. You want:

- `pending_update_count` = `0`
- empty `last_error_message`

If there is an error message (e.g. `502 Bad Gateway` or a TLS issue), fix the cause, then re-run `npm run webhook set` to re-register.

## Test /start

1. Open your bot's chat in the Telegram app (find it via its `@username`).
2. Press **Start** or send `/start`.
3. You should receive the welcome message and, on the next message, your details.

If nothing arrives, run `npm run webhook info` and check `last_error_message`, then confirm `TELEGRAM_BOT_TOKEN` is set correctly in Vercel's environment variables.