import { requestDeadline } from "./deadline";
import { attemptKey, finishAttempt, lookupAttempt, rememberAttempt } from "./attempts";
import { z } from "zod";
import {
  Catalog, Profile, PublicDetail,
  Deadline,
  Department,
  ErrorCode,
  Identity,
  MediaLink,
  Report,
  RoutingRule,
  SchedulerResult,
  Ticket,
  TicketDetail,
  UploadResult,
  type Result,
} from "@/lib/contracts";
import {
  PublicHazardsPage,
  ServiceArea,
  type PublicHazardsPage as PublicHazardsPageType,
  type ServiceArea as ServiceAreaType,
} from "@/lib/contracts";

// An optimistic precondition only. Authentication always comes from the server.
let activeActor: string | null = null;
export function setActiveActor(id: string | null) { activeActor = id; }

export function actorHeaders(): Record<string, string> {
  return activeActor ? {"X-Civic-Actor":activeActor} : {};
}

export const sessionExpired = "civicshield:session-expired";

const successSchemas: Record<string, z.ZodType> = {
  me: Identity, profile: Profile,
  reports: Report.array(),
  tickets: Ticket.array(),
  catalog: Catalog,
  media: UploadResult,
  "admin/departments": Department,
  "admin/rules": RoutingRule,
  "admin/deadlines": Deadline,
  "admin/scheduler": SchedulerResult,
  "public/service-areas": ServiceArea.array(),
};

function responseSchema(path: string, method: string): z.ZodType | undefined {
  const cleanPath = path.split("?")[0];
  if (cleanPath === "session" && method === "DELETE") {
    return z.object({ signedOut: z.literal(true) });
  }
  if (cleanPath.startsWith("public/hazards/")) return PublicDetail;
  if (cleanPath === "public/hazards") return PublicHazardsPage;
  if (cleanPath === "public/service-areas") return ServiceArea.array();
  if (cleanPath === "reports" && method === "POST") return Report;
  if (cleanPath.startsWith("reports/")) {
    return z.object({ report: Report, ticket: Ticket.nullable() });
  }
  if (cleanPath.startsWith("media/")) return MediaLink;
  if (cleanPath.startsWith("tickets/")) {
    if (method === "GET") return TicketDetail;
    if (cleanPath.endsWith("/complaints") || cleanPath.endsWith("/reopen")) {
      return UploadResult;
    }
    return Ticket;
  }
  return successSchemas[cleanPath];
}

export interface ApiMeta {
  code?: ErrorCode;
  message?: string;
  isAuthError?: boolean;
  isUnavailable?: boolean;
}

export function extractError(result: Result<unknown>): ApiMeta | null {
  if (!("error" in result)) return null;
  const { code, message } = result.error;
  return {
    code,
    message,
    isAuthError: code === "UNAUTHENTICATED" || code === "FORBIDDEN",
    isUnavailable: code === "UNAVAILABLE",
  };
}

export async function safeApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<Result<T> & { nextCursor?: string }> {
  const method = (options.method ?? "GET").toUpperCase();
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  let deadline: ReturnType<typeof requestDeadline> | undefined;
  try {
    deadline = requestDeadline(isFormData ? 45_000 : 25_000, options.signal);
    const {signal} = deadline;
    if (signal.aborted) throw new DOMException("Cancelled","AbortError");
    const res = await fetch("/api/" + path, {
      ...options, signal,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        ...(path === "me" || path === "session" || path.startsWith("public/") ? {} : actorHeaders()),
        ...options.headers,
      },
    });
    const raw: unknown = await res.json().catch(() => null);
    if (signal.aborted) throw new DOMException("Cancelled","AbortError");
    const authFailure = res.status === 401 || res.status === 403;
    const cleanPath = path.split("?")[0];
    const schema = responseSchema(cleanPath, method);
    if (!schema) {
      return {
        error: {
          code: "INTERNAL",
          message: "Unsupported API response contract.",
        },
      };
    }
    const parsed = z
      .union([
        z.strictObject({ data: schema }),
        z.strictObject({
          error: z.object({ code: ErrorCode, message: z.string() }),
        }),
      ])
      .safeParse(raw);
    if (authFailure) {
      const code = res.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN";
      const error = parsed.success && "error" in parsed.data && parsed.data.error.code === code
        ? parsed.data.error
        : { code: code as ErrorCode, message: res.status === 401 ? "Sign in required" : "Access denied" };
      if (cleanPath !== "me" && !cleanPath.startsWith("public/") && typeof window !== "undefined")
        window.dispatchEvent(new CustomEvent(sessionExpired, { detail: error }));
      return { error };
    }
    if (parsed.success && "error" in parsed.data) return parsed.data;
    if (parsed.success && res.ok) {
      const nextCursor = res.headers.get("X-Next-Cursor");
      return { ...parsed.data as Result<T>, ...(nextCursor ? { nextCursor } : {}) };
    }
    return {
      error: {
        code: "INTERNAL",
        message: "Received an unexpected response format from the server.",
      },
    };
  } catch (err) {
    if (options.signal?.aborted) throw err;
    return {
      error: {
        code: "UNAVAILABLE",
        message: deadline?.signal.aborted
          ? "The request timed out. Check the result before retrying the same action."
          : "Request failed. Check your connection and try again.",
      },
    };
  } finally {
    deadline?.dispose();
  }
}

function accountChanged() {
  return {error:{code:"FORBIDDEN" as const, message:"Account changed. Reload before continuing."}};
}

export async function postJson<T>(path: string, body: unknown): Promise<Result<T>> {
  const actor = activeActor;
  if (!actor || !body || typeof body !== "object" || !("request_id" in body) ||
      typeof body.request_id !== "string") {
    return safeApi<T>(path, {method:"POST",body:JSON.stringify(body)});
  }
  const {request_id, ...fields} = body;
  const key = await attemptKey(actor, path, fields);
  if (actor !== activeActor) return accountChanged();
  const id = lookupAttempt(key) ?? request_id;
  rememberAttempt(key, id);
  // Reconciliation uses the server's locked actor + request_id receipt lookup.
  const result = await safeApi<T>(path, {
    method:"POST",body:JSON.stringify({...fields,request_id:id}),
  });
  if ("data" in result) finishAttempt(id, "photo_id" in fields ? fields.photo_id : null);
  return result;
}

export async function postForm(
  path: "media", formData: FormData
): Promise<Result<{id:string}>> {
  const actor = activeActor;
  const file = formData.get("file");
  const key = actor && file instanceof Blob
    ? await attemptKey(actor,path,[formData.get("purpose"),formData.get("ticket_id")],file)
    : null;
  if (actor !== activeActor) return accountChanged();
  const uploaded = lookupAttempt(key);
  if (uploaded) return {data:{id:uploaded}};
  const result = await safeApi<{id:string}>(path, {method:"POST",body:formData});
  if (actor !== activeActor) return accountChanged();
  if ("data" in result) rememberAttempt(key,result.data.id);
  return result;
}

export function fetchServiceAreas(
  signal?: AbortSignal
): Promise<Result<ServiceAreaType[]>> {
  return safeApi<ServiceAreaType[]>("public/service-areas", { signal });
}

export interface PublicHazardsQuery {
  city: "durgapur" | "bardhaman";
  bbox: [number, number, number, number];
  category?: string;
  status?: string;
  cursor?: string | null;
  limit?: number;
}

export function fetchPublicHazards(
  query: PublicHazardsQuery,
  signal?: AbortSignal
): Promise<Result<PublicHazardsPageType>> {
  const params = new URLSearchParams();
  params.set("city", query.city);
  params.set("bbox", query.bbox.map((n) => n.toFixed(5)).join(","));
  params.set("limit", String(query.limit ?? 100));
  if (query.category) params.set("category", query.category);
  if (query.status) params.set("status", query.status);
  if (query.cursor) params.set("cursor", query.cursor);
  return safeApi<PublicHazardsPageType>(`public/hazards?${params.toString()}`, {
    signal,
  });
}
