import { NextResponse } from "next/server";
import { handleUpdate, type TelegramUpdate } from "@/lib/bot";
import { parseUpdate, verifySecret } from "@/lib/webhook";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhook
 * Receives updates from Telegram (via the bot webhook) and routes them
 * to the command/handler logic in lib/bot.ts. Returns 200 as soon as the
 * update is processed; Telegram resends on non-2xx responses.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!verifySecret(request.headers, expectedSecret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseUpdate(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: parsed.status }
    );
  }

  await handleUpdate(parsed.update as TelegramUpdate);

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
