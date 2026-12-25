import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mapQuery, page } from "@/lib/server/pages";
import { Review, ProofReview, ReopenReview, PublicHazard } from "@/lib/contracts";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/config", () => ({config:()=>({secret:"12345678".repeat(8)})}));
afterEach(() => vi.restoreAllMocks());

it("requires an explicit publication decision only for report review", () => {
  const item = {request_id:randomUUID(),decision:"approve",reason:"Checked evidence"};
  expect(Review.safeParse(item).success).toBe(false);
  expect(Review.safeParse({...item,publish_public:true}).success).toBe(true);
  expect(Review.safeParse({...item,decision:"reject",publish_public:true}).success).toBe(false);
  expect(ProofReview.safeParse({...item,proof_id:randomUUID()}).success).toBe(true);
  expect(ReopenReview.safeParse({...item,reopen_id:randomUUID(),publish_public:false}).success).toBe(false);
});
const valid = {city:"durgapur",bbox:"87.1,23.4,87.4,23.6"};
it.each([{city:"unknown"},{bbox:"87,23,,24"},{bbox:"87,23,89,24"},{bbox:"87,23,87,24"},
  {bbox:"87,91,88,92"},{bbox:"87,23,88,NaN"},{limit:"0"},{limit:"101"},{limit:"1.5"},
  {category:"city"},{status:"rejected"},{extra:"1"}])("rejects invalid map parameters %j",fields=>{
  expect(mapQuery.safeParse({...valid,...fields}).success).toBe(false);
});
it("binds exact timestamp and ID to the query",()=>{
  expect(mapQuery.parse(valid).limit).toBe(100);
  const first = {created_at:"2026-12-24T01:02:03.123456+00:00",id:randomUUID()};
  const {next_cursor,items}=page(["scope"],undefined,1).result([first,first]);
  expect(items).toEqual([first]);
  expect(page(["scope"],next_cursor!,1).args).toEqual({before_time:first.created_at,before_id:first.id,page_size:1});
  expect(()=>page(["other"],next_cursor!,1)).toThrow();
  expect(()=>page(["scope"],"x"+next_cursor,1)).toThrow();
});
it("rejects accidental fields in the public response",()=>{
  const hazard={city:"bardhaman",id:randomUUID(),created_at:new Date().toISOString(),category:"drain",status:"closed",latitude:23,longitude:87};
  expect(PublicHazard.parse(hazard)).toEqual(hazard);
  expect(PublicHazard.safeParse({...hazard,description:"private"}).success).toBe(false);
});
