import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Full Week",
  description:
    "A weekly hybrid training planner for running, strength, and mobility.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
