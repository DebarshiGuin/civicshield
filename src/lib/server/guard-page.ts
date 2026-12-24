import "server-only";
import { redirect, notFound } from "next/navigation";
import { cache } from "react";
import { actor, authClient } from "./session";
import { matchesRole } from "@/lib/contracts/destination";
import { ApiError } from "./http";

const current = cache(async () => actor(await authClient(false)));
export async function guardPage(path: string) {
  const user = await current().catch((error: unknown) => {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED")
      redirect("/login?next=" + encodeURIComponent(path));
    if (error instanceof ApiError && error.code === "FORBIDDEN") notFound();
    throw error;
  });
  if (!matchesRole(user.role, path)) notFound();
}
