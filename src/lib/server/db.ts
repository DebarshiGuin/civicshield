import { upstream } from "@/lib/server/transport";
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Catalog, type Identity as Actor } from "@/lib/contracts";
import { config } from "./config";
import { ApiError } from "./http";
export function db(signal?:AbortSignal) { const c=config();return createClient(c.url,c.key,{global:{fetch:upstream(signal)},auth:{persistSession:false,autoRefreshToken:false}}); }
const messages = {
  UNAUTHENTICATED: "Sign in required",
  FORBIDDEN: "Role cannot perform this action",
  NOT_FOUND: "Record or evidence not found",
  CONFLICT: "Conflicting operation or ticket state. Refresh before retrying.",
  BAD_REQUEST: "Invalid workflow input",
} as const;

export async function rpc(name: string, args: Record<string, unknown>, signal?:AbortSignal): Promise<unknown> {
  const { data, error } = await db(signal).rpc(name, args);
  if (!error) return data;
  if (error.code === "P0001" && error.message === "WRITE_LIMIT")
    throw new ApiError("RATE_LIMITED","Hourly account limit reached. Retry in an hour.",3600);
  if (error.code === "P0001" && error.message === "RESERVATION_LIMIT")
    throw new ApiError("RATE_LIMITED","Too many unused photos. Finish an existing submission or retry after 24 hours.",86400);
  if (error.code === "P0001" && error.message === "UNKNOWN_WARD")
    throw new ApiError("BAD_REQUEST","Choose a configured ward for this city.");
  if (error.code === "P0001" && error.message === "OUTSIDE_AREA")
    throw new ApiError("BAD_REQUEST", "Location outside an enabled service area");
  if (error.code === "P0001" && error.message === "DEPARTMENT_HAS_WORK")
    throw new ApiError("CONFLICT", "Department still has open tickets. Resolve or transfer eligible work first.");
  if (error.code === "P0001" && Object.hasOwn(messages, error.message)) {
    const code = error.message as keyof typeof messages;
    throw new ApiError(code, messages[code]);
  }
  if (["23505", "40001", "40P01"].includes(error.code)) throw new ApiError("CONFLICT", messages.CONFLICT);
  if (["23514", "22P02", "23502"].includes(error.code)) throw new ApiError("BAD_REQUEST", messages.BAD_REQUEST);
  throw new ApiError("UNAVAILABLE", "Database operation unavailable",undefined,error.code);
}

export async function getCatalog(actor:Actor){
  return Catalog.parse(await rpc("civic_catalog", {subject_id: actor.id}));
}
