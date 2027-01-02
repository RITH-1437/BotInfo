import test from "node:test";
import assert from "node:assert/strict";

import {
  BOT_COMMANDS,
  buildInlineResults,
  buildMeKeyboard,
  handleUpdate,
  shouldGreetGroup,
  topicThreadOptions,
} from "../lib/bot.ts";
import { ALLOWED_UPDATES, escapeHtml, escapeMarkdownV2 } from "../lib/telegram.ts";
import { parseUpdate, secretsMatch, verifySecret } from "../lib/webhook.ts";

async function withMockFetch(run, respond) {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.TELEGRAM_BOT_TOKEN;
  const calls = [];
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const target = String(url);
    calls.push({ url: target, body });
    const reply = respond ? respond(target, body) : undefined;
    if (reply instanceof Response) return reply;
    return new Response(JSON.stringify({ ok: true, result: reply ?? true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = originalToken;
  }
}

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

test("buildMeKeyboard offers callback buttons and inline sharing", () => {
  const buttons = buildMeKeyboard().inline_keyboard.flat();
  assert.ok(buttons.some((b) => b.callback_data === "json"));
  assert.ok(buttons.some((b) => b.callback_data === "chat"));
  assert.ok(buttons.some((b) => b.callback_data === "help"));
  assert.ok(buttons.some((b) => b.switch_inline_query === ""));
  assert.ok(buttons.some((b) => b.switch_inline_query_current_chat === ""));
});

test("ALLOWED_UPDATES includes every handled update type", () => {
  assert.deepEqual([...ALLOWED_UPDATES].sort(), [
    "callback_query",
    "edited_message",
    "inline_query",
    "message",
    "my_chat_member",
  ]);
});

test("BOT_COMMANDS exposes the documented command menu", () => {
  assert.deepEqual(
    BOT_COMMANDS.map((command) => command.command),
    ["start", "me", "id", "chat", "json", "help"]
  );
  for (const command of BOT_COMMANDS) {
    assert.match(command.command, /^[a-z0-9_]{1,32}$/);
    assert.ok(command.description.length >= 3 && command.description.length <= 256);
  }
});

test("handleUpdate answers /me with escaped details and share buttons", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate({
      update_id: 7,
      message: {
        message_id: 10,
        date: 1700000000,
        chat: { id: 123, type: "private" },
        from: { id: 123, first_name: "A <B>", username: "a_b" },
        text: "/me",
      },
    });

    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/sendMessage$/);
    assert.equal(calls[0].body.chat_id, 123);
    assert.match(calls[0].body.text, /A &lt;B&gt;/);
    const buttons = calls[0].body.reply_markup.inline_keyboard.flat();
    assert.ok(buttons.some((b) => b.callback_data === "json"));
    assert.ok(buttons.some((b) => b.switch_inline_query === ""));
    assert.ok(buttons.some((b) => b.switch_inline_query_current_chat === ""));
  });
});

test("handleUpdate answers inline queries with personal results", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate({
      update_id: 8,
      inline_query: {
        id: "inline-1",
        from: { id: 42, first_name: "Lyna", username: "lyna" },
        query: "card",
        offset: "",
      },
    });

    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/answerInlineQuery$/);
    assert.equal(calls[0].body.inline_query_id, "inline-1");
    assert.equal(calls[0].body.results.length, 2);
    assert.equal(calls[0].body.is_personal, true);
  });
});

function chatMemberUpdate(chat, oldStatus, newStatus) {
  const bot = { id: 999, is_bot: true, first_name: "UserInfoBot", username: "info_bot" };
  return {
    update_id: 9,
    my_chat_member: {
      chat,
      from: { id: 7, first_name: "Admin" },
      date: 1700000000,
      old_chat_member: { user: bot, status: oldStatus },
      new_chat_member: { user: bot, status: newStatus },
    },
  };
}

test("shouldGreetGroup only triggers when the bot joins a group", () => {
  const group = { id: -1001, type: "group", title: "Devs" };
  assert.equal(shouldGreetGroup(chatMemberUpdate(group, "left", "member").my_chat_member), true);
  assert.equal(
    shouldGreetGroup(chatMemberUpdate({ id: -1002, type: "supergroup" }, "kicked", "administrator").my_chat_member),
    true
  );
  assert.equal(shouldGreetGroup(chatMemberUpdate(group, "member", "left").my_chat_member), false);
  assert.equal(shouldGreetGroup(chatMemberUpdate(group, "member", "administrator").my_chat_member), false);
  assert.equal(shouldGreetGroup(chatMemberUpdate(group, "administrator", "restricted").my_chat_member), false);
  assert.equal(
    shouldGreetGroup(chatMemberUpdate({ id: 123, type: "private" }, "left", "member").my_chat_member),
    false
  );
});

test("handleUpdate greets a group with an escaped title and keyboard", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate(
      chatMemberUpdate(
        { id: -1001, type: "supergroup", title: "Devs <&> Friends" },
        "left",
        "member"
      )
    );

    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/sendMessage$/);
    assert.equal(calls[0].body.chat_id, -1001);
    assert.equal(calls[0].body.parse_mode, "HTML");
    assert.match(calls[0].body.text, /Devs &lt;&amp;&gt; Friends/);
    assert.match(calls[0].body.text, /\/me/);
    const buttons = calls[0].body.reply_markup.inline_keyboard.flat();
    assert.ok(buttons.some((b) => b.callback_data === "help"));
  });
});

test("handleUpdate stays silent when the bot leaves or is added privately", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate(chatMemberUpdate({ id: -1001, type: "group", title: "Devs" }, "member", "left"));
    await handleUpdate(chatMemberUpdate({ id: 123, type: "private" }, "left", "member"));

    assert.equal(calls.length, 0);
  });
});

test("topicThreadOptions only targets real forum topics", () => {
  const base = { message_id: 1, date: 1700000000, chat: { id: -1001, type: "supergroup" } };
  assert.deepEqual(
    topicThreadOptions({ ...base, is_topic_message: true, message_thread_id: 77 }),
    { message_thread_id: 77 }
  );
  assert.deepEqual(topicThreadOptions({ ...base, message_thread_id: 77 }), {});
  assert.deepEqual(topicThreadOptions({ ...base, is_topic_message: true }), {});
  assert.deepEqual(topicThreadOptions(undefined), {});
});

test("handleUpdate keeps forum replies in the originating topic", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate({
      update_id: 20,
      message: {
        message_id: 30,
        date: 1700000000,
        message_thread_id: 77,
        is_topic_message: true,
        chat: { id: -1001, type: "supergroup", title: "Forum" },
        from: { id: 55, first_name: "Dara", username: "dara" },
        text: "/me",
      },
    });
    await handleUpdate({
      update_id: 21,
      message: {
        message_id: 31,
        date: 1700000000,
        chat: { id: 55, type: "private" },
        from: { id: 55, first_name: "Dara", username: "dara" },
        text: "/me",
      },
    });

    assert.equal(calls.length, 2);
    assert.equal(calls[0].body.message_thread_id, 77);
    assert.equal(calls[1].body.message_thread_id, undefined);
  });
});

test("handleUpdate answers callback queries inside the originating topic", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate({
      update_id: 22,
      callback_query: {
        id: "cb-1",
        from: { id: 55, first_name: "Dara" },
        data: "help",
        message: {
          message_id: 32,
          date: 1700000000,
          message_thread_id: 88,
          is_topic_message: true,
          chat: { id: -1001, type: "supergroup", title: "Forum" },
          text: "Your details",
        },
      },
    });

    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /\/answerCallbackQuery$/);
    assert.match(calls[1].url, /\/sendMessage$/);
    assert.equal(calls[1].body.chat_id, -1001);
    assert.equal(calls[1].body.message_thread_id, 88);
    assert.match(calls[1].body.text, /UserInfoBot/);
  });
});

test("handleUpdate /id shows thread and replied-message identity", async () => {
  await withMockFetch(async (calls) => {
    await handleUpdate({
      update_id: 23,
      message: {
        message_id: 40,
        date: 1700000000,
        message_thread_id: 42,
        is_topic_message: true,
        chat: { id: -1001, type: "supergroup", title: "Forum" },
        from: { id: 55, first_name: "Dara" },
        text: "/id",
        reply_to_message: {
          message_id: 39,
          date: 1700000000,
          chat: { id: -1001, type: "supergroup", title: "Forum" },
          from: { id: 777, first_name: "Sokha", username: "sokha_77" },
          text: "hello",
        },
      },
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.message_thread_id, 42);
    const text = calls[0].body.text;
    assert.match(text, /Thread ID : 42/);
    assert.match(text, /Replied message/);
    assert.match(text, /Message ID: 39/);
    assert.match(text, /User ID   : 777/);
    assert.match(text, /@sokha_77/);
  });
});

test("handleUpdate /chat includes live getChat details and escapes them", async () => {
  const chatDetails = {
    id: -1001,
    type: "supergroup",
    title: "Devs <&> Friends",
    username: "devs_chat",
    is_forum: true,
    description: "Rules & <guides>",
    member_count: 42,
    slow_mode_delay: 15,
  };
  await withMockFetch(
    async (calls) => {
      await handleUpdate({
        update_id: 30,
        message: {
          message_id: 50,
          date: 1700000000,
          chat: { id: -1001, type: "supergroup", title: "Devs <&> Friends" },
          from: { id: 55, first_name: "Dara" },
          text: "/chat",
        },
      });

      assert.equal(calls.length, 2);
      assert.match(calls[0].url, /\/getChat$/);
      assert.equal(calls[0].body.chat_id, -1001);
      assert.match(calls[1].url, /\/sendMessage$/);
      const text = calls[1].body.text;
      assert.match(text, /Devs &lt;&amp;&gt; Friends/);
      assert.match(text, /@devs_chat/);
      assert.match(text, /Forum     : Yes/);
      assert.match(text, /Rules &amp; &lt;guides&gt;/);
      assert.match(text, /Members    : 42/);
      assert.match(text, /Slow mode  : 15s/);
    },
    (url) => (/\/getChat$/.test(url) ? chatDetails : undefined)
  );
});

test("handleUpdate /chat falls back to update data when getChat fails", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    await withMockFetch(
      async (calls) => {
        await handleUpdate({
          update_id: 31,
          message: {
            message_id: 51,
            date: 1700000000,
            chat: { id: 123, type: "private", first_name: "Dara", username: "dara" },
            from: { id: 123, first_name: "Dara", username: "dara" },
            text: "/chat@info_bot",
          },
        });

        assert.equal(calls.length, 2);
        assert.match(calls[0].url, /\/getChat$/);
        assert.match(calls[1].url, /\/sendMessage$/);
        const text = calls[1].body.text;
        assert.match(text, /Chat type : private/);
        assert.match(text, /Chat user : @dara/);
        assert.doesNotMatch(text, /Members/);
      },
      (url) =>
        /\/getChat$/.test(url)
          ? new Response(
              JSON.stringify({ ok: false, description: "Bad Request: chat not found" }),
              { status: 400, headers: { "Content-Type": "application/json" } }
            )
          : undefined
    );
  } finally {
    console.error = originalError;
  }
});

test("handleUpdate answers the chat callback with live getChat details", async () => {
  const chatDetails = { id: -1001, type: "supergroup", title: "Forum", member_count: 9 };
  await withMockFetch(
    async (calls) => {
      await handleUpdate({
        update_id: 32,
        callback_query: {
          id: "cb-chat",
          from: { id: 55, first_name: "Dara" },
          data: "chat",
          message: {
            message_id: 33,
            date: 1700000000,
            message_thread_id: 88,
            is_topic_message: true,
            chat: { id: -1001, type: "supergroup", title: "Forum" },
            text: "Your details",
          },
        },
      });

      assert.equal(calls.length, 3);
      assert.match(calls[0].url, /\/answerCallbackQuery$/);
      assert.match(calls[1].url, /\/getChat$/);
      assert.match(calls[2].url, /\/sendMessage$/);
      assert.equal(calls[2].body.message_thread_id, 88);
      assert.match(calls[2].body.text, /Members    : 9/);
    },
    (url) => (/\/getChat$/.test(url) ? chatDetails : undefined)
  );
});
