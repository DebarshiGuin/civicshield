import { afterEach, expect, it, vi } from "vitest";
import { postJson, safeApi, setActiveActor } from "@/lib/ui/api";
import { requestDeadline } from "@/lib/ui/deadline";

afterEach(()=>{
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setActiveActor(null);
});

it("settles a timeout without AbortSignal convenience methods and disposes listeners",async()=>{
  vi.useFakeTimers();
  vi.stubGlobal("AbortSignal",class {});
  vi.stubGlobal("fetch", (_url:string, {signal}:RequestInit)=>new Promise((_,reject)=>{
    signal?.addEventListener("abort",()=>reject(new Error("deadline")));
  }));
  const result=safeApi("me");
  await vi.advanceTimersByTimeAsync(25_000);
  expect(await result).toMatchObject({error:{code:"UNAVAILABLE",message:expect.stringContaining("timed out")}});
  const parent=new AbortController();
  const a=requestDeadline(500,parent.signal);
  const b=requestDeadline(500,parent.signal);
  b.dispose();
  parent.abort();
  expect(a.signal.aborted).toBe(true);
  expect(b.signal.aborted).toBe(false);
  a.dispose();
  expect(vi.getTimerCount()).toBe(0);
});

it("reconciles only matching account, action and input, without persisting complaint text",async()=>{
  const storage=new Map<string,string>();
  vi.stubGlobal("sessionStorage",{getItem:storage.get.bind(storage),setItem:storage.set.bind(storage),removeItem:storage.delete.bind(storage)});
  const ids:string[]=[];
  let succeed=false;
  vi.stubGlobal("fetch",async (_url:string,{body}:RequestInit)=>{
    ids.push(JSON.parse(String(body)).request_id);
    if(!succeed) throw Error("interrupted");
    return Response.json({data:{id:crypto.randomUUID()}});
  });
  const send=()=>postJson("tickets/item/complaints",{request_id:crypto.randomUUID(),reason:"private description"});
  setActiveActor("one");
  await send();
  expect([...storage.values()].join("")).not.toContain("private");
  setActiveActor("two");
  await send();
  expect(ids[0]).not.toEqual(ids[1]);
  setActiveActor("one");
  succeed=true;
  await send();
  await send();
  expect(ids[2]).toEqual(ids[0]);
  expect(ids[3]).not.toEqual(ids[0]);
});
