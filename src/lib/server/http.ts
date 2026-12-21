import "server-only";
import { NextResponse } from "next/server";
import type { ErrorCode } from "@/lib/contracts";
import { config } from "./config";
const statuses:Record<ErrorCode,number>={BAD_REQUEST:400,UNAUTHENTICATED:401,FORBIDDEN:403,NOT_FOUND:404,CONFLICT:409,TOO_LARGE:413,UNSUPPORTED_MEDIA:415,NOT_IMPLEMENTED:501,UNAVAILABLE:503,INTERNAL:500};
export class ApiError extends Error { constructor(public code:ErrorCode,message:string){super(message);} }
const headers={"Cache-Control":"no-store"};
export function ok<T>(data:T,status=200){return NextResponse.json({data},{status,headers});}
export function fail(code:ErrorCode,message:string){return NextResponse.json({error:{code,message}},{status:statuses[code],headers});}
export function guard(handler:()=>Promise<Response>) { return handler().catch(e=>e instanceof ApiError?fail(e.code,e.message):fail("UNAVAILABLE","Service unavailable")); }
export function requireOrigin(req:Request){if(req.headers.get("origin")!==config().origin) throw new ApiError("FORBIDDEN","Origin rejected");}
export async function json(req:Request){
  if(!req.headers.get("content-type")?.startsWith("application/json")) throw new ApiError("BAD_REQUEST","Expected JSON");
  const raw=await req.text(); if(Buffer.byteLength(raw)>16384) throw new ApiError("TOO_LARGE","JSON too large");
  try{return JSON.parse(raw) as unknown;}catch{throw new ApiError("BAD_REQUEST","Invalid JSON");}
}
