import { guardPage } from "@/lib/server/guard-page";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await guardPage("/authority/supervisor");
  return children;
}
