import "server-only";
import { NextResponse } from "next/server";
import type { ErrorCode } from "@/lib/contracts";
import { config } from "./config";
const statuses:Record<ErrorCode,number>={BAD_REQUEST:400,UNAUTHENTICATED:401,FORBIDDEN:403,NOT_FOUND:404,CONFLICT:409,RATE_LIMITED:429,TOO_LARGE:413,UNSUPPORTED_MEDIA:415,NOT_IMPLEMENTED:501,UNAVAILABLE:503,INTERNAL:500};
export class ApiError extends Error { constructor(public code:ErrorCode,message:string,public retryAfter?:number,public dbCode?:string){super(message);} }
const headers={"Cache-Control":"no-store"};
export function ok<T>(data:T,status=200){return NextResponse.json({data},{status,headers});}
export function fail(code:ErrorCode,message:string){return NextResponse.json({error:{code,message}},{status:statuses[code],headers});}
// Route labels are static operation names, never a URL, path parameter or payload.
export function diagnostic(route: string, error: unknown, elapsedMs?:number) {
  const ref = crypto.randomUUID();
  const db = error instanceof ApiError ? error.dbCode : undefined;
  const classification = error instanceof ApiError ? error.code
    : error instanceof TypeError ? "TypeError" : "Unexpected";
  console.error(JSON.stringify({route,ref,classification,elapsedMs,
    db: db && /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(db) ? db : undefined}));
  return ref;
}

export async function guard(route:string, handler:()=>Promise<Response>) {
  const started = performance.now();
  try { return await handler(); }
  catch (error) {
    const e = error instanceof ApiError ? error : new ApiError("UNAVAILABLE","Service unavailable");
    const response = fail(e.code,e.message);
    if (response.status >= 500)
      response.headers.set("X-Request-Id",diagnostic(route,error,Math.round(performance.now()-started)));
    if (e.retryAfter) response.headers.set("Retry-After",String(e.retryAfter));
    return response;
  }
}
export function requireOrigin(req:Request){if(req.headers.get("origin")!==config().origin) throw new ApiError("FORBIDDEN","Origin rejected");}
export async function bounded(req: Request, limit: number) {
  const sizeError = new ApiError("TOO_LARGE", "Request body too large");
  if (Number(req.headers.get("content-length")) > limit) throw sizeError;
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError("BAD_REQUEST", "Missing request body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw sizeError;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export async function json(req:Request){
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new ApiError("BAD_REQUEST","Expected JSON");
  const bytes=await bounded(req,16384);
  try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)) as unknown;}catch{throw new ApiError("BAD_REQUEST","Invalid JSON");}
}
