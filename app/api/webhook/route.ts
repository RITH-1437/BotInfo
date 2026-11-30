import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { handleUpdate, type TelegramUpdate } from "@/lib/bot";

export const dynamic = "force-dynamic";

function secretsMatch(incoming: string | null, expected: string): boolean {
  if (!incoming) return false;
  const a = Buffer.from(incoming, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/webhook
 * Receives updates from Telegram (via the bot webhook) and routes them
 * to the command/handler logic in lib/bot.ts. Returns 200 as soon as the
 * update is processed; Telegram resends on non-2xx responses.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (expectedSecret) {
    const incoming = request.headers.get("x-telegram-bot-api-secret-token");
    if (!secretsMatch(incoming, expectedSecret)) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!update || typeof update.update_id !== "number") {
    return NextResponse.json({ ok: false, error: "Not a Telegram update" }, { status: 400 });
  }

  await handleUpdate(update);

  return NextResponse.json({ ok: true }, { status: 200 });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { ok: false, error: "Use POST for Telegram webhook updates" },
    { status: 405 }
  );
}

export async function PUT(): Promise<NextResponse> {
  return NextResponse.json(
    { ok: false, error: "Use POST for Telegram webhook updates" },
    { status: 405 }
  );
}