import "server-only";
import { NextResponse } from "next/server";
import type { ErrorCode } from "@/lib/contracts";
import { config } from "./config";
const statuses:Record<ErrorCode,number>={BAD_REQUEST:400,UNAUTHENTICATED:401,FORBIDDEN:403,NOT_FOUND:404,CONFLICT:409,RATE_LIMITED:429,TOO_LARGE:413,UNSUPPORTED_MEDIA:415,NOT_IMPLEMENTED:501,UNAVAILABLE:503,INTERNAL:500};
export class ApiError extends Error { constructor(public code:ErrorCode,message:string){super(message);} }
const headers={"Cache-Control":"no-store"};
export function ok<T>(data:T,status=200){return NextResponse.json({data},{status,headers});}
export function fail(code:ErrorCode,message:string){return NextResponse.json({error:{code,message}},{status:statuses[code],headers});}
export function guard(handler:()=>Promise<Response>) { return handler().catch(e=>e instanceof ApiError?fail(e.code,e.message):fail("UNAVAILABLE","Service unavailable")); }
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
  const raw=(await bounded(req,16384)).toString("utf8");
  try{return JSON.parse(raw) as unknown;}catch{throw new ApiError("BAD_REQUEST","Invalid JSON");}
}
