export default function Home() {
  return (
    <main className="page">
      <section className="card" aria-labelledby="page-title">
        <p className="eyebrow">
          <span aria-hidden="true" className="eyebrow-dot" />
          Telegram bot · Vercel webhooks
        </p>
        <h1 id="page-title">
          UserInfo<span className="gradient-text">Bot</span>
        </h1>
        <p className="lead">
          A Telegram bot running on Vercel. The webhook endpoint lives at{" "}
          <code className="code-inline">/api/webhook</code> and accepts POST
          requests from Telegram.
        </p>
        <p className="lead hero-lead">
          Talk to your bot in Telegram: send it any message, or try{" "}
          <code className="code-inline">/start</code>,{" "}
          <code className="code-inline">/me</code>,{" "}
          <code className="code-inline">/id</code>,{" "}
          <code className="code-inline">/chat</code>,{" "}
          <code className="code-inline">/json</code>, or{" "}
          <code className="code-inline">/help</code>. You can also use the bot
          inline: mention it in any chat followed by some text.
        </p>
      </section>

      <div className="grid">
        <section className="card detail" aria-labelledby="endpoint-title">
          <h2 id="endpoint-title">Webhook endpoint</h2>
          <p>
            Telegram sends updates here as POST requests, handled by a Vercel
            serverless function.
          </p>
          <div className="chips">
            <code className="chip">POST /api/webhook</code>
          </div>
        </section>

        <section className="card detail" aria-labelledby="commands-title">
          <h2 id="commands-title">Commands</h2>
          <p>Send any message to the bot, or use one of these commands:</p>
          <div className="chips">
            <code className="chip">/start</code>
            <code className="chip">/me</code>
            <code className="chip">/id</code>
            <code className="chip">/chat</code>
            <code className="chip">/json</code>
            <code className="chip">/help</code>
          </div>
        </section>
      </div>

      <footer className="footnote">
        UserInfoBot — Telegram bot powered by Vercel webhooks.
      </footer>
    </main>
  );
}
