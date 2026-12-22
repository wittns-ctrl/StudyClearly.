import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { HistoryPanel } from "@/components/history-panel";
import { OnChatPages } from "@/components/nav-link";
import { Sidebar } from "@/components/sidebar";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#171311" },
  ],
};

export const metadata: Metadata = {
  title: { default: "Sage AI", template: "%s | Sage AI" },
  description: "Clear study answers that fit your level and learning style.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <SiteHeader />
          {children}
        </div>
        <Suspense fallback={null}>
          <OnChatPages>
            <HistoryPanel />
          </OnChatPages>
        </Suspense>
      </body>
    </html>
  );
}
