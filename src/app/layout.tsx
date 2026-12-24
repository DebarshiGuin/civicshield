import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CivicShield — Public Hazard Map & Reporting",
  description:
    "Map-first civic hazard reporting for Durgapur and Bardhaman, West Bengal. Academic demonstration with no municipal affiliation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
