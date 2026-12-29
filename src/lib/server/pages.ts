import { CATEGORY_LABELS } from "@/lib/categories";
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import {
  City, Category, Id, Timestamp, ReportStatus, TicketStatus, PublicHazard, ServiceArea, Report, Ticket,
} from "@/lib/contracts";
import { config } from "./config";
import { rpc } from "./db";
import { ApiError, fail, guard, ok } from "./http";
import { requestActor } from "./session";

const paging = {
  limit: z.string().regex(/^([1-9]\d?|100)$/).optional().transform(v => Number(v ?? 100)),
  cursor: z.string().max(256).optional(),
};
const coordinate = z.string().regex(/^-?\d+(\.\d+)?$/).transform(Number);
const bbox = z.string().transform(v => v.split(",")).pipe(z.array(coordinate).length(4))
  .refine(([w,s,e,n]) => w >= -180 && s >= -90 && e <= 180 && n <= 90 &&
    w < e && s < n && e-w <= 1 && n-s <= 1);
export const mapQuery = z.strictObject({
  city: City, bbox, category: Category.optional(), status: TicketStatus.optional(), ...paging,
});

function invalid(): never { throw new ApiError("BAD_REQUEST", "Invalid query or cursor"); }

function query<T>(request: Request, schema: z.ZodType<T>): T {
  const params = new URL(request.url).searchParams;
  if (request.url.length > 2048 || new Set(params.keys()).size !== params.size) invalid();
  const parsed = schema.safeParse(Object.fromEntries(params));
  if (!parsed.success) invalid();
  return parsed.data;
}

function sign(scope: string, value: string) {
  return createHmac("sha256", config().secret).update(scope + ":" + value).digest("hex");
}


export function page(scope: unknown[], cursor: string | undefined, limit: number, ranked=false) {
  const position=z.tuple([ranked ? z.string().regex(/^-?\d+(\.\d+)?$/) : Timestamp, Id]);
  const key = JSON.stringify(scope);
  function read() {
    if (cursor === undefined) return [null, null] as const;
    const [value, mac] = cursor.split(".");
    if (!/^[\w-]+\.[a-f0-9]{64}$/.test(cursor) ||
        !timingSafeEqual(Buffer.from(mac), Buffer.from(sign(key,value)))) invalid();
    try { return position.parse(JSON.parse(Buffer.from(value,"base64url").toString())); }
    catch { invalid(); }
  }
  const [before_time, before_id] = read();
  return {
    args: {before_time, before_id, page_size: limit},
    result<T extends {created_at:string; id:string}>(rows:T[]) {
      const items = rows.slice(0,limit);
      if (rows.length <= limit) return {items, next_cursor:null};
      const last = items[limit-1];
      // Preserve the database's microseconds across page boundaries.
      const value = Buffer.from(JSON.stringify([last.created_at,last.id])).toString("base64url");
      return {items, next_cursor:value + "." + sign(key,value)};
    },
  };
}

export function queue(resource: "reports" | "tickets") {
  return (request: Request) => guard(resource, async () => {
    const user = await requestActor(request);
    const states = resource === "reports" ? ReportStatus : TicketStatus.or(z.literal("reopen_pending"));
    const {limit,cursor,status,...filters} = query(request,z.strictObject({
      ...paging, status:states.optional(), q:z.string().trim().min(1).max(100).regex(/^[^\p{Cc}\p{Cs}]+$/u).optional(),
      day:z.iso.date().optional(), category:Category.optional(), stage:TicketStatus.or(ReportStatus).optional(),
      view:z.enum(["escalated","reassignable","overdue"]).optional(),
      sort:z.enum(["oldest","latest","status","updated"]).optional(),
    }));
    const matches=filters.q ? Category.options.filter(k=>CATEGORY_LABELS[k].toLowerCase().includes(filters.q!.toLowerCase())) : [];
    const p=page([resource,user.id,user.role,user.department_id,status,filters],cursor,limit,true);
    const rows = await rpc("civic_search", {subject_id:user.id,resource,state_filter:status ?? null,
      before_key:p.args.before_time,before_id:p.args.before_id,page_size:limit,filters:{...filters,matches}},request.signal);
    const items=z.array(z.object({sort_key:z.string(),item:resource==="reports"?Report:Ticket})).parse(rows);
    const result=p.result(items.map(({sort_key,item})=>({id:item.id,created_at:sort_key,item})));
    const response = ok(result.items.map(({item})=>{
      if(user.role!=="citizen" && "citizen_id" in item) delete item.citizen_id;
      return item;
    }));
    if (result.next_cursor) response.headers.set("X-Next-Cursor",result.next_cursor);
    return response;
  });
}

export function publicRead(resource: "areas" | "hazards") {
  return (request:Request) => guard(resource, async () => {
    const limited=await publicLimit(request,resource);
    if(limited) return limited;
    if (resource === "areas") {
      query(request,z.strictObject({}));
      return ok(ServiceArea.array().length(2).parse(await rpc("civic_areas",{})));
    }
    const {city,bbox,category,status,cursor,limit} = query(request,mapQuery);
    const p = page(["map",city,bbox,category,status],cursor,limit);
    const rows = await rpc("civic_map",{
      area:city,bbox,kind:category ?? null,state_filter:status ?? null,...p.args,
    },request.signal);
    return ok(p.result(PublicHazard.array().parse(rows)));
  });
}

export async function publicLimit(request:Request,resource:"areas"|"hazards"|"photo"|"preview",actorId?:string) {
    const forwarded = config().hosted && request.headers.get("x-forwarded-for");
    const address = forwarded && isIP(forwarded) ? forwarded : "shared";
    const client_key = sign("ip-" + Math.floor(Date.now()/86400000),actorId ?? address);
    const permitted = resource === "photo" || resource === "preview"
      ? await rpc("civic_render_allow",{client_key,preview:resource==="preview"})
      : await rpc(resource === "areas" ? "civic_area_allow" : "civic_map_allow",{client_key});
    if (permitted !== true) {
      const response = fail("RATE_LIMITED","Request limit reached. Retry in a minute.");
      response.headers.set("Retry-After","60");
      return response;
    }
}
