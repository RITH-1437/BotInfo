#!/usr/bin/env node
/**
 * Manage the Telegram webhook for UserInfoBot.
 *
 * Usage:
 *   npm run webhook set [baseUrl]    Register https://<baseUrl>/api/webhook (defaults to WEBHOOK_URL)
 *                                    and publish the bot command menu
 *   npm run webhook commands         Publish the bot command menu to Telegram
 *   npm run webhook info             Show current webhook status
 *   npm run webhook delete           Remove the webhook
 *
 * Reads TELEGRAM_BOT_TOKEN from the environment, or from a local .env file
 * (parsed manually — no extra dependencies). Run from the project root.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BOT_COMMANDS } from "../lib/bot.ts";
import { ALLOWED_UPDATES } from "../lib/telegram.ts";

// Minimal .env loader: KEY=VALUE, ignores comments and blanks.
const envPath = resolve(process.cwd(), ".env");
if (process.env.TELEGRAM_BOT_TOKEN === undefined) {
  try {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match) {
        const raw = match[2].trim();
        const value =
          raw.length >= 2 &&
          ((raw.startsWith('"') && raw.endsWith('"')) ||
            (raw.startsWith("'") && raw.endsWith("'")))
            ? raw.slice(1, -1)
            : raw;
        process.env[match[1]] = value;
      }
    }
  } catch {
    // No .env file — rely on whatever environment variables exist.
  }
}
const API_BASE = "https://api.telegram.org";

function token() {
  const value = process.env.TELEGRAM_BOT_TOKEN;
  if (!value) {
    console.error(
      "ERROR: TELEGRAM_BOT_TOKEN is not set.\nCreate a .env file (see .env.example), then run again."
    );
    process.exit(1);
  }
  return value;
}

async function call(method, params) {
  const res = await fetch(`${API_BASE}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (data.ok !== true) {
    console.error(`Telegram ${method} failed (${res.status}): ${data.description ?? "unknown error"}`);
    process.exit(1);
  }
  return data.result;
}

const [, , action, arg] = process.argv;

async function main() {
  switch (action) {
    case "set": {
      const baseUrl = arg ?? process.env.WEBHOOK_URL;
      if (!baseUrl) {
        console.error("ERROR: provide a base URL, e.g. `npm run webhook set https://yourapp.vercel.app`");
        process.exit(1);
      }
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET || undefined;
      const url = `${baseUrl.replace(/\/+$/, "")}/api/webhook`;
      await call("setWebhook", {
        url,
        allowed_updates: [...ALLOWED_UPDATES],
        ...(secret ? { secret_token: secret } : {}),
      });
      console.log(`Webhook registered -> ${url}`);
      console.log("Secret token:", secret ? "enabled" : "not set");
      await call("setMyCommands", { commands: BOT_COMMANDS });
      console.log(`Commands registered: ${BOT_COMMANDS.length}`);
      break;
    }

    case "commands": {
      await call("setMyCommands", { commands: BOT_COMMANDS });
      console.log(`Registered ${BOT_COMMANDS.length} commands:`);
      for (const command of BOT_COMMANDS) {
        console.log(`  /${command.command} - ${command.description}`);
      }
      break;
    }

    case "info": {
      const info = await call("getWebhookInfo", {});
      console.log(JSON.stringify(info, null, 2));
      break;
    }

    case "delete": {
      await call("deleteWebhook", {});
      console.log("Webhook deleted.");
      break;
    }

    default:
      console.log("Usage: npm run webhook <set|commands|info|delete> [baseUrl]");
      process.exit(1);
  }
}

main().catch((err) => {
  console.error("ERROR:", err.message);
  process.exit(1);
});