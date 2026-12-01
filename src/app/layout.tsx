import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "DraftLens — LoL Fearless Draft Command Center",
  description:
    "DraftLens — LoL Macro Scouting & Fearless Draft Command Center (Cloud9 x JetBrains 2026, Category 2)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
