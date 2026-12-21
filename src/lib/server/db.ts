import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Identity, Report, Ticket, Catalog, type Identity as Actor } from "@/lib/contracts";
import { config } from "./config";
import { ApiError } from "./http";
export function db() { const c=config();return createClient(c.url,c.key,{auth:{persistSession:false,autoRefreshToken:false}}); }
const identityColumns="id,handle,name,role,department_id";
export async function findIdentity(value:string, by:"id"|"handle") {
  const {data,error}=await db().from("demo_identities").select(identityColumns).eq(by,value).eq("active",true).maybeSingle();
  if(error)throw new ApiError("UNAVAILABLE","Identity lookup failed");
  return data?Identity.parse(data):null;
}
const reportColumns="id,citizen_id,city,ward,category,description,latitude,longitude,source,accuracy_m,photo_id,status,review_reason,created_at";
export async function listReports(actor:Actor){
  if(!["citizen","verifier"].includes(actor.role))throw new ApiError("FORBIDDEN","Role cannot list reports");
  let query=db().from("reports").select(reportColumns);
  if(actor.role==="citizen") query=query.eq("citizen_id",actor.id);
  const {data,error}=await query.order("created_at",{ascending:false}).order("id").limit(100);
  if(error)throw new ApiError("UNAVAILABLE","Report lookup failed");
  return Report.array().parse(data);
}
const messages = {
  UNAUTHENTICATED: "Sign in required",
  FORBIDDEN: "Role cannot perform this action",
  NOT_FOUND: "Record or evidence not found",
  CONFLICT: "Conflicting operation or ticket state. Refresh before retrying.",
  BAD_REQUEST: "Invalid workflow input",
} as const;

export async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db().rpc(name, args);
  if (!error) return data;
  if (error.code === "P0001" && Object.hasOwn(messages, error.message)) {
    const code = error.message as keyof typeof messages;
    throw new ApiError(code, messages[code]);
  }
  if (["23505", "40001", "40P01"].includes(error.code)) throw new ApiError("CONFLICT", messages.CONFLICT);
  if (["23514", "22P02", "23502"].includes(error.code)) throw new ApiError("BAD_REQUEST", messages.BAD_REQUEST);
  throw new ApiError("UNAVAILABLE", "Database operation unavailable");
}

export async function listTickets(actor: Actor) {
  return Ticket.array().parse(await rpc("civic_tickets", { subject_id: actor.id, target: null }));
}

export async function getCatalog(actor:Actor){
  const client=db();
  const departments=await client.from("departments").select("id,name,active").order("name");
  const rules=actor.role==="admin"?await client.from("routing_rules").select("id,city,ward,category,department_id"):{data:[],error:null};
  const deadlines=await client.from("deadline_rules").select("priority,ack_hours,resolve_hours");
  if(departments.error||rules.error||deadlines.error)throw new ApiError("UNAVAILABLE","Catalog lookup failed");
  return Catalog.parse({departments:departments.data,rules:rules.data,deadlines:deadlines.data});
}
