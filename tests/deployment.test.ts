import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { cookieOptions } from "@/lib/server/session";
import { config } from "@/lib/server/config";

vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("APP_ORIGIN", "https://demo.example");
  vi.stubEnv("SUPABASE_URL", "https://demo.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_" + randomUUID());
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY","sb_publishable_" + randomUUID());
  vi.stubEnv("PUBLIC_API_SECRET", "a".repeat(64));

});
afterEach(() => { vi.unstubAllEnvs(); });

it("enables secure cookies on the canonical production origin", () => {
  expect(config().secure).toBe(true);
  expect(cookieOptions()).toEqual({httpOnly:true, secure:true, sameSite:"lax", path:"/"});
});

it.each([
  ["SUPABASE_PUBLISHABLE_KEY", undefined], ["VERCEL_ENV", "preview"], ["VERCEL_ENV", undefined],
  ["APP_ORIGIN", "https://example.org/"], ["APP_ORIGIN", "http://localhost:3000"],
  ["APP_ORIGIN", "http://example.org"], ["SUPABASE_URL", "http://project.supabase.co"],
  ["SUPABASE_URL", "https://project.supabase.co.example.org"],
  ["SUPABASE_URL", "https://user@demo.supabase.co"], ["SUPABASE_URL", "https://demo.supabase.co/path"],
  ["SUPABASE_URL", "http://127.0.0.1:54321"], ["SUPABASE_SECRET_KEY", "sb_publishable_" + randomUUID()],
  ["PUBLIC_API_SECRET", "short"],
])("rejects invalid %s configuration without echoing values", (name, value) => {
  vi.stubEnv(name!, value);
  expect(config).toThrow(/^Configuration unavailable$/);
});

it("retains the loopback CLI workflow without allowing other protocols", () => {
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321/");
  expect(config().secure).toBe(false);
  vi.stubEnv("APP_ORIGIN", "ftp://localhost");
  expect(config).toThrow();
});
