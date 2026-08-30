import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "UserInfoBot",
  description: "UserInfoBot — Telegram bot powered by Vercel webhooks",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}