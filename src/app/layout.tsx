import type { Metadata } from "next";
import { THEME_INIT_SCRIPT } from "@/lib/ui/theme";
import { ThemeProvider } from "@/components/shared/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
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
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
