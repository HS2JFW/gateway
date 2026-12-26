import type { Metadata, Viewport } from "next";
import { getPublicSiteConfig } from "@/data/config-store";
import { SiteFooter } from "@/components/nav/SiteFooter";
import "./globals.css";

export const metadata: Metadata = {
  title: "GatewayMap — แผนที่สถานีเชื่อมโยงโครงข่ายวิทยุสมัครเล่น",
  description:
    "แผนที่และฐานข้อมูลสถานีเชื่อมโยงโครงข่ายอื่นในกิจการวิทยุสมัครเล่นประเทศไทย (EchoLink, AllStarLink, DMR, YSF, D-STAR, APRS)",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const defaultColorTheme = getPublicSiteConfig().site.defaultColorTheme;

  // Hydrate saved user theme & dark mode before first paint to prevent flicker
  const themeInitScript = `
    (function(){
      try {
        var root = document.documentElement;
        var savedColor = localStorage.getItem('gatewaymap-color-theme');
        if (savedColor) root.setAttribute('data-color-theme', savedColor);
        var savedMode = localStorage.getItem('gatewaymap-theme');
        var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        var dark = savedMode ? savedMode === 'dark' : prefersDark;
        if (dark) root.classList.add('dark');
        else root.classList.remove('dark');
      } catch (e) {}
    })();
  `;

  return (
    <html
      lang="th"
      data-color-theme={defaultColorTheme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="font-sans antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
