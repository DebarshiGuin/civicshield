import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Identity, Report, Ticket, Catalog, type Identity as Actor } from "@/lib/contracts";
import { config } from "./config";
import { ApiError } from "./http";
function db() { const c=config();return createClient(c.url,c.key,{auth:{persistSession:false,autoRefreshToken:false}}); }
const identityColumns="id,handle,name,role,department_id";
export async function findIdentity(value:string, by:"id"|"handle") {
  const {data,error}=await db().from("demo_identities").select(identityColumns).eq(by,value).eq("active",true).maybeSingle();
  if(error)throw new ApiError("UNAVAILABLE","Identity lookup failed");
  return data?Identity.parse(data):null;
}
const reportColumns="id,citizen_id,city,ward,category,description,latitude,longitude,source,accuracy_m,photo_id,status,review_reason,created_at";
const ticketColumns="id,hazard_id,department_id,priority,status,assigned_at,ack_due_at,resolve_due_at,acknowledged_at,closed_at,escalated,created_at";
export async function listReports(actor:Actor){
  if(!["citizen","verifier"].includes(actor.role))throw new ApiError("FORBIDDEN","Role cannot list reports");
  let query=db().from("reports").select(reportColumns);
  if(actor.role==="citizen") query=query.eq("citizen_id",actor.id);
  const {data,error}=await query.order("created_at",{ascending:false}).order("id").limit(100);
  if(error)throw new ApiError("UNAVAILABLE","Report lookup failed");
  return Report.array().parse(data);
}
export async function listTickets(actor:Actor){
  if(actor.role==="citizen") {
    const {data,error}=await db().from("tickets").select(ticketColumns+",hazards!inner(reports!inner(citizen_id))").eq("hazards.reports.citizen_id",actor.id).order("created_at",{ascending:false}).limit(100);
    if(error)throw new ApiError("UNAVAILABLE","Ticket lookup failed");
    return Ticket.array().parse(data);
  }
  let query=db().from("tickets").select(ticketColumns);
  if(actor.role==="staff"){
    if(!actor.department_id)throw new ApiError("FORBIDDEN","No department");
    query=query.eq("department_id",actor.department_id);
  }
  if(actor.role==="supervisor")query=query.eq("escalated",true);
  const {data,error}=await query.order("created_at",{ascending:false}).limit(100);
  if(error)throw new ApiError("UNAVAILABLE","Ticket lookup failed");
  return Ticket.array().parse(data);
}
export async function getCatalog(actor:Actor){
  const client=db();
  const departments=await client.from("departments").select("id,name,active").order("name");
  const rules=actor.role==="admin"?await client.from("routing_rules").select("id,city,ward,category,department_id"):{data:[],error:null};
  const deadlines=await client.from("deadline_rules").select("priority,ack_hours,resolve_hours");
  if(departments.error||rules.error||deadlines.error)throw new ApiError("UNAVAILABLE","Catalog lookup failed");
  return Catalog.parse({departments:departments.data,rules:rules.data,deadlines:deadlines.data});
}
