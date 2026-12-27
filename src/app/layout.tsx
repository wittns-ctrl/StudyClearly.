import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { IdleLogOut } from "@/components/idle-log-out";
import { Sidebar } from "@/components/sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeScript, ThemeSync } from "@/components/theme";
import { DEFAULT_THEME } from "@/lib/themes";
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
  // The cream at the top of every page. ThemeSync changes it with the theme.
  themeColor: "#e9f0da",
};

export const metadata: Metadata = {
  title: { default: "Sage", template: "%s | Sage" },
  description: "Clear study answers that fit your level and learning style.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      // ThemeScript may have changed data-theme.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full">
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <SiteHeader />
          {children}
        </div>
        <Suspense fallback={null}>
          <IdleLogOut />
        </Suspense>
        <ThemeScript />
        <ThemeSync />
      </body>
    </html>
  );
}
