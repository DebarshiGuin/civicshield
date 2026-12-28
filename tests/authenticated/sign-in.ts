import { expect, type Page } from "@playwright/test";
import type { Role } from "../../src/lib/contracts";
import { session } from "../integration/test-auth.mjs";

export async function signIn(page: Page, role: Role) {
  const auth = await session(role === "staff" ? "roads" : role);
  auth.simulateGoogle();
  await page.context().addCookies(auth.state.cookies.map(cookie => ({ ...cookie, sameSite:"Lax" as const })));
  const me = await page.request.get("/api/me");
  expect(me.status()).toBe(200);
  expect((await me.json()).data.role).toBe(role);
  return auth.uid;
}
