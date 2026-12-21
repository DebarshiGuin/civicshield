import { api } from "@/lib/contracts/client";
import type { ErrorCode, Result } from "@/lib/contracts";

export interface ApiMeta {
  code?: ErrorCode;
  message?: string;
  isPending?: boolean;
  isAuthError?: boolean;
  isUnavailable?: boolean;
}

export function extractError(result: Result<unknown>): ApiMeta | null {
  if (!("error" in result)) return null;
  const { code, message } = result.error;
  return {
    code,
    message,
    isPending: code === "NOT_IMPLEMENTED",
    isAuthError: code === "UNAUTHENTICATED" || code === "FORBIDDEN",
    isUnavailable: code === "UNAVAILABLE",
  };
}

/**
 * Wraps the canonical src/lib/contracts/client.ts api() helper to catch
 * network failures and non-JSON parse exceptions so UI never crashes silently.
 */
export async function safeApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<Result<T>> {
  try {
    const result = await api<T>(path, options);
    if (
      result &&
      typeof result === "object" &&
      ("data" in result || "error" in result)
    ) {
      return result;
    }
    return {
      error: {
        code: "INTERNAL",
        message: "Received an unexpected response format from the server.",
      },
    };
  } catch (err) {
    const detail =
      err instanceof Error && err.message
        ? err.message
        : "Network or server parse error.";
    return {
      error: {
        code: "UNAVAILABLE",
        message: `Request failed (${detail}). Verify the server is running and reachable.`,
      },
    };
  }
}

export async function postJson<T>(
  path: string,
  body: unknown
): Promise<Result<T>> {
  return safeApi<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function postForm<T>(
  path: string,
  formData: FormData
): Promise<Result<T>> {
  return safeApi<T>(path, {
    method: "POST",
    body: formData,
  });
}
