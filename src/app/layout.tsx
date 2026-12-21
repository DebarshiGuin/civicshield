import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CivicShield — Academic Hazard Reporting Demo",
  description:
    "Academic geospatial hazard-reporting demonstration using synthetic data for Durgapur and Bardhaman. No municipal affiliation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased">{children}</body>
    </html>
  );
}
