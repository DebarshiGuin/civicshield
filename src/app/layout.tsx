import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "CivicShield", description: "Academic hazard-reporting demonstration" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
