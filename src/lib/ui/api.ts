import { api } from "@/lib/contracts/client";
import { z } from "zod";
import {
  Catalog, Deadline, Department, ErrorCode, Identity, MediaLink, Report,
  RoutingRule, SchedulerResult, Ticket, TicketDetail, UploadResult, type Result,
} from "@/lib/contracts";

export const sessionExpired = "civicshield:session-expired";

const successSchemas: Record<string, z.ZodType> = {
  me: Identity,
  session: Identity,
  reports: Report.array(),
  tickets: Ticket.array(),
  catalog: Catalog,
  media: UploadResult,
  "admin/departments": Department,
  "admin/rules": RoutingRule,
  "admin/deadlines": Deadline,
  "admin/scheduler": SchedulerResult,
};

function responseSchema(path: string, method: string) {
  if (path === "session" && method === "DELETE") return z.object({ signedOut: z.literal(true) });
  if (path === "reports" && method === "POST") return Report;
  if (path.startsWith("reports/")) return z.object({ report: Report, ticket: Ticket.nullable() });
  if (path.startsWith("media/")) return MediaLink;
  if (path.startsWith("tickets/")) {
    if (method === "GET") return TicketDetail;
    if (path.endsWith("/complaints") || path.endsWith("/reopen")) return UploadResult;
    return Ticket;
  }
  return successSchemas[path];
}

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
    const result = await api<unknown>(path, options);
    const schema = responseSchema(path, options.method ?? "GET");
    const parsed = z.union([
      z.strictObject({ data: schema }),
      z.strictObject({ error: z.object({ code: ErrorCode, message: z.string() }) }),
    ]).safeParse(result);
    if (parsed.success) {
      const envelope = parsed.data as Result<T>;
      if ("error" in envelope && envelope.error.code === "UNAUTHENTICATED" &&
          path !== "session" && path !== "me" && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(sessionExpired, { detail: envelope.error }));
      }
      return envelope;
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
