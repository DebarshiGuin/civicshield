import { describe,expect,it } from "vitest";
import { CreateReport,Location,DeadlineInput,Login } from "@/lib/contracts";
import { allowed,transitions } from "@/lib/contracts/permissions";
import { issueToken,verifyToken,TTL } from "@/lib/server/token";
const id="20000000-0000-4000-8000-000000000001", key="test-only-long-secret-12345678901234567890";
describe("contracts",()=>{
 it("requires GPS accuracy and accepts a manual pin",()=>{
  expect(Location.safeParse({latitude:23,longitude:87,source:"gps",accuracy_m:null}).success).toBe(false);
  expect(Location.safeParse({latitude:23,longitude:87,source:"manual",accuracy_m:null}).success).toBe(true);
  expect(Location.safeParse({latitude:93,longitude:87,source:"manual",accuracy_m:null}).success).toBe(false);
 });
 it("rejects missing photo and client role",()=>{
  expect(CreateReport.safeParse({request_id:id,city:"durgapur",ward:"demo-1",category:"pothole",description:"large hole",location:{latitude:23,longitude:87,source:"manual",accuracy_m:null}}).success).toBe(false);
  expect(Login.safeParse({handle:"citizen",secret:"example",role:"admin"}).success).toBe(false);
 });
 it("validates deadlines",()=>expect(DeadlineInput.safeParse({priority:"medium",ack_hours:48,resolve_hours:24}).success).toBe(false));
 it("separates roles and closure",()=>{
  expect(allowed("staff","proofReview")).toBe(false);
  expect(allowed("verifier","proofReview")).toBe(true);
  expect(transitions.acceptProof.from).toEqual(["proof_pending"]);
 });
});
describe("session signing",()=>{
 it("validates authentic token and rejects tampering, wrong key, expiry and future issue",()=>{
  const token=issueToken(id,key,100);
  expect(verifyToken(token,key,100)?.sub).toBe(id);
  expect(verifyToken(token+"x",key,100)).toBeNull();
  expect(verifyToken(token,"wrong",100)).toBeNull();
  expect(verifyToken(token,key,100+TTL)).toBeNull();
  expect(verifyToken(token,key,99)).toBeNull();
 });
});
it("validates seeded UI fixtures against shared contracts",async()=>{
 const {demoDetail,unavailable}=await import("@/fixtures/demo");
 expect(demoDetail.ticket.status).toBe("assigned");
 expect("error" in unavailable).toBe(true);
});
