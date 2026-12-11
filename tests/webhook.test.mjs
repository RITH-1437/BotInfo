import test from "node:test";
import assert from "node:assert/strict";

import { buildInlineResults } from "../lib/bot.ts";
import { escapeHtml, escapeMarkdownV2 } from "../lib/telegram.ts";
import { parseUpdate, secretsMatch, verifySecret } from "../lib/webhook.ts";

test("escapeHtml escapes Telegram HTML control characters", () => {
  assert.equal(
    escapeHtml('<b>A & B</b> "quoted"'),
    "&lt;b&gt;A &amp; B&lt;/b&gt; &quot;quoted&quot;"
  );
});

test("escapeMarkdownV2 escapes reserved characters", () => {
  assert.equal(escapeMarkdownV2("a_b*c[d]"), "a\\_b\\*c\\[d\\]");
  assert.equal(escapeMarkdownV2("1.2!"), "1\\.2\\!");
});

test("parseUpdate accepts a Telegram update", () => {
  const result = parseUpdate({ update_id: 42, message: { message_id: 1 } });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.update.update_id, 42);
});

test("parseUpdate rejects non-objects and missing update_id", () => {
  for (const body of [null, "text", [], {}, { update_id: "42" }]) {
    const result = parseUpdate(body);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 400);
  }
});

test("secretsMatch compares safely", () => {
  assert.equal(secretsMatch("secret", "secret"), true);
  assert.equal(secretsMatch("secret", "other"), false);
  assert.equal(secretsMatch("short", "longer"), false);
  assert.equal(secretsMatch(null, "secret"), false);
});

test("verifySecret allows requests when no secret is configured", () => {
  assert.equal(verifySecret(new Headers(), undefined), true);
  assert.equal(verifySecret(new Headers(), ""), true);
});

test("verifySecret checks the Telegram secret header when configured", () => {
  const headers = new Headers({ "x-telegram-bot-api-secret-token": "s3cret" });
  assert.equal(verifySecret(headers, "s3cret"), true);
  assert.equal(verifySecret(headers, "wrong"), false);
  assert.equal(verifySecret(new Headers(), "s3cret"), false);
});

test("buildInlineResults returns personal details and escapes the query", () => {
  const results = buildInlineResults(
    {
      id: 42,
      first_name: "A <B>",
      last_name: "C & D",
      username: "a_b",
      language_code: "en",
      is_premium: true,
    },
    "hello <world>"
  );

  assert.equal(results.length, 2);
  assert.equal(results[0].type, "article");
  assert.equal(results[0].id, "telegram-details");
  assert.match(results[0].input_message_content.message_text, /A &lt;B&gt;/);
  assert.match(results[0].input_message_content.message_text, /C &amp; D/);
  assert.match(results[0].input_message_content.message_text, /hello &lt;world&gt;/);
  assert.match(results[0].input_message_content.message_text, /Premium   : Yes/);
  assert.equal(results[1].id, "telegram-json");
  assert.equal(results[1].input_message_content.parse_mode, "HTML");
});
