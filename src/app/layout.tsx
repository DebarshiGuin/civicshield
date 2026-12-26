import { Connectivity } from "@/components/shared/connectivity";
import type { Metadata, Viewport } from "next";
import { THEME_INIT_SCRIPT } from "@/lib/ui/theme";
import { ThemeProvider } from "@/components/shared/theme-provider";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: [
    {media: "(prefers-color-scheme: light)", color: "#ffffff"},
    {media: "(prefers-color-scheme: dark)", color: "#18181b"},
  ],
};

export const metadata: Metadata = {
  icons: { icon: "/icon.svg", apple: "/shield-180.png" },
  title: {
    default: "CivicShield",
    template: "%s — CivicShield",
  },
  description:
    "Map-first civic hazard reporting for Durgapur and Burdwan, West Bengal. Academic demonstration with no municipal affiliation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-background text-foreground">
        <ThemeProvider><Connectivity />{children}</ThemeProvider>
      </body>
    </html>
  );
}
