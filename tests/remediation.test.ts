import { expect, it, vi } from "vitest";
import { Reason } from "@/lib/contracts";
import { ApiError, guard } from "@/lib/server/http";
vi.mock("server-only",()=>({}));

it("accepts valid supplementary characters but rejects NUL and unpaired surrogates",()=>{
  expect(Reason.safeParse("Road 🚧").success).toBe(true);
  for(const text of ["a\0bc","xyz\ud800","abc\udc00"])
    expect(Reason.safeParse(text).success).toBe(false);
});

it("correlates server failures without logging request details or client errors",async()=>{
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try {
    for(const e of [new ApiError("BAD_REQUEST","invalid"),new ApiError("RATE_LIMITED","slow down",60)]) {
      const res=await guard("reports",async()=>{throw e;});
      expect(res.status).toBe(e.retryAfter ? 429 : 400);
    }
    expect(log).not.toHaveBeenCalled();
    for(const e of [new Error("private body"),new ApiError("UNAVAILABLE","Unavailable",undefined,"PGRST120")]) {
      const res=await guard("reports",async()=>{throw e;});
      expect(res.status).toBe(503);
      expect(JSON.parse(log.mock.lastCall![0])).toEqual({
        ref:res.headers.get("X-Request-Id"),route:"reports",elapsedMs:expect.any(Number),
        classification:e instanceof ApiError ? "UNAVAILABLE" : "Unexpected",
        ...(e instanceof ApiError ? {db:"PGRST120"} : {}),
      });
    }
  } finally { log.mockRestore(); }
});

it("rejects invalid UTF-8 before workflow validation",async()=>{
  const {json}=await import("@/lib/server/http");
  const request=new Request("https://example.invalid",{
    method:"POST",headers:{"content-type":"application/json"},body:new Uint8Array([34,255,34])
  });
  await expect(json(request)).rejects.toMatchObject({code:"BAD_REQUEST"});
});

it("keeps network details private and passes cancellation through to upstream requests",async()=>{
  const {safeApi}=await import("@/lib/ui/api");
  const {upstream}=await import("@/lib/server/transport");
  const ctrl=new AbortController();
  const stub=vi.fn(async (_url:unknown,init?:RequestInit)=>{
    expect(init?.cache).toBe("no-store");
    init?.signal?.throwIfAborted();
    throw new Error("sensitive provider details");
  });
  vi.stubGlobal("fetch",stub);
  try {
    const result=await safeApi("profile");
    expect(result).toMatchObject({error:{code:"UNAVAILABLE"}});
    expect(JSON.stringify(result)).not.toContain("sensitive");
    const before=stub.mock.calls[0][1]?.signal;
    expect(before).toBeInstanceOf(AbortSignal);
    ctrl.abort();
    await expect(upstream(ctrl.signal)("https://example.invalid")).rejects.toMatchObject({name:"AbortError"});
    await expect(safeApi("profile",{signal:ctrl.signal})).rejects.toMatchObject({name:"AbortError"});
  } finally { vi.unstubAllGlobals(); }
});
