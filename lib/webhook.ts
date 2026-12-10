import { timingSafeEqual } from "node:crypto";

/** A minimal Telegram update shape after validation. */
export interface ParsedUpdate {
  update_id: number;
  [key: string]: unknown;
}

export type ParseResult =
  | { ok: true; update: ParsedUpdate }
  | { ok: false; status: number; error: string };

/** Constant-time comparison for the Telegram webhook secret header. */
export function secretsMatch(incoming: string | null, expected: string): boolean {
  if (!incoming) return false;
  const a = Buffer.from(incoming, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Returns true when the request is allowed.
 * If no secret is configured, every request is allowed.
 */
export function verifySecret(
  headers: Headers,
  expectedSecret: string | undefined
): boolean {
  if (!expectedSecret) return true;
  return secretsMatch(
    headers.get("x-telegram-bot-api-secret-token"),
    expectedSecret
  );
}

/** Validate that a JSON body looks like a Telegram update. */
export function parseUpdate(body: unknown): ParseResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, error: "Not a Telegram update" };
  }

  const update = body as Record<string, unknown>;
  if (typeof update.update_id !== "number" || !Number.isFinite(update.update_id)) {
    return { ok: false, status: 400, error: "Not a Telegram update" };
  }

  return { ok: true, update: update as ParsedUpdate };
}
