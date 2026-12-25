import { describe,expect,it } from "vitest";
import { CreateReport,Location,DeadlineInput } from "@/lib/contracts";
import { allowed,transitions } from "@/lib/contracts/permissions";
import { safeNext,matchesRole } from "@/lib/contracts/destination";
const id="20000000-0000-4000-8000-000000000001";
describe("contracts",()=>{
 it("requires GPS accuracy and accepts a manual pin",()=>{
  expect(Location.safeParse({latitude:23,longitude:87,source:"gps",accuracy_m:null}).success).toBe(false);
  expect(Location.safeParse({latitude:23,longitude:87,source:"manual",accuracy_m:null}).success).toBe(true);
  expect(Location.safeParse({latitude:93,longitude:87,source:"manual",accuracy_m:null}).success).toBe(false);
 });
 it("rejects missing photo and client role",()=>{
  expect(CreateReport.safeParse({request_id:id,city:"durgapur",ward:"demo-1",category:"pothole",description:"large hole",location:{latitude:23,longitude:87,source:"manual",accuracy_m:null}}).success).toBe(false);
  expect(CreateReport.safeParse({request_id:id,photo_id:id,city:"durgapur",ward:"unmapped",category:"drain",description:"Clogged",location:{latitude:23,longitude:87,source:"manual",accuracy_m:null},role:"admin"}).success).toBe(false);
 });
 it("validates deadlines",()=>expect(DeadlineInput.safeParse({priority:"medium",ack_hours:48,resolve_hours:24}).success).toBe(false));
 it("separates roles and closure",()=>{
  expect(allowed("staff","proofReview")).toBe(false);
  expect(allowed("verifier","proofReview")).toBe(true);
  expect(transitions.acceptProof.from).toEqual(["proof_pending"]);
 });
});
it.each(["//example.org","https://example.org","/citizen/../admin","/authority/admin?next=/","/citizen%2freport","/login","/citizen/report#x","/citizen/\\x","/citizen/","/authority/admin\n"])("rejects unsafe destination %s", path=>{
 expect(safeNext(path)).toBe(false);
});
it("scopes destinations by current role",()=>{
 expect(safeNext("/citizen/report")).toBe(true);
 expect(matchesRole("citizen","/authority")).toBe(false);
 expect(matchesRole("staff","/authority/staff")).toBe(true);
 expect(matchesRole("staff","/authority/admin")).toBe(false);
});
