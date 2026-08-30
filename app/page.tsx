export default function Home() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "3rem", maxWidth: 640 }}>
      <h1>UserInfoBot</h1>
      <p>
        A Telegram bot running on Vercel. The webhook endpoint lives at{" "}
        <code>/api/webhook</code> and accepts POST requests from Telegram.
      </p>
      <p>
        Talk to your bot in Telegram: send it any message, or try{" "}
        <code>/start</code>, <code>/me</code>, or <code>/help</code>.
      </p>
    </main>
  );
}