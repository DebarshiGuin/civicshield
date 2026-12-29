// Only runs against the disposable, seeded local Supabase stack. No hosted keys.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { checkCron } from "./cron.mjs";
import sharp from "sharp";
import { prepare, session, database, local, sql } from "./test-auth.mjs";
import { request } from "@playwright/test";

if (process.argv[2] === "--prepare") {
  await prepare();
  process.exit(0);
}
const origin = "http://localhost:3122";

const cronSecret = randomUUID();
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3122"], {
  stdio: "inherit",
  env: { ...process.env, CRON_SECRET: cronSecret, APP_ORIGIN: origin, PUBLIC_API_SECRET: (randomUUID()+randomUUID()).replaceAll("-",""),
    SUPABASE_PUBLISHABLE_KEY: local.ANON_KEY, SUPABASE_URL: local.API_URL, SUPABASE_SECRET_KEY: local.SERVICE_ROLE_KEY },
});
const clients = [];
let checks = 0;
async function client(storageState) {
  const ctx = await request.newContext({ baseURL: origin, storageState, extraHTTPHeaders: { origin } });
  clients.push(ctx);
  const call = async (path, status = 200, options = {}) => {
    const response = await ctx.fetch("/api/" + path, options);
    call.error = undefined;
    call.cursor = response.headers()["x-next-cursor"];
    const body = await response.json();
    assert.equal(response.status(), status, `${path} expected ${status}, got ${response.status()} ${body.error?.message ?? ""}`);
    assert.equal(response.headers()["cache-control"], "no-store");
    if (status >= 400) { assert.ok(body.error?.code); call.error = body.error; }
    else assert.ok(body.data);
    checks++;
    return body.data;
  };
  call.ctx = ctx;
  return call;
}
const post = data => ({ method: "POST", data });
async function login(handle) {
  const auth = await session(handle);
  let call = await client(auth.state);
  if (handle === "newcomer") await call("me",401);
  auth.simulateGoogle();
  if (handle === "newcomer") {
    await auth.refresh();
    call = await client(auth.state);
  }
  call.uid = auth.uid;
  const identity = await call("me");
  assert.equal(identity.role,({roads:"staff",drainage:"staff",citizen2:"citizen",newcomer:"citizen"})[handle] ?? handle);
  return call;
}

try {
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw Error("Server stopped");
    if (await fetch(origin + "/api/health").then(r => r.ok).catch(() => false)) break;
    await wait(200);
  }
  const guest = await client();
  await guest("me", 401);
  assert.equal((await guest.ctx.post("/api/session",{data:{}})).status(),405);
  await guest("me",401,{headers:{cookie:"civicshield_session=legacy"}});
  await guest("session",403,{method:"DELETE",headers:{origin:"https://unrelated.invalid"}});
  await guest("auth/google?next=//example.com",400);
  await guest("auth/google?next=/citizen/report",403,{headers:{origin:"https://unrelated.invalid"}});
  await guest("auth/google?next=/authority/admin&next=/",400);
  async function failedLogin(path) {
    const res = await guest.ctx.get("/api/"+path,{maxRedirects:0});
    assert.equal(res.status(),303);
    assert.equal(res.headers().location,origin+"/login?error=oauth");
    assert.match(res.headers()["cache-control"],/no-store/);
    checks++;
  }
  await failedLogin("auth/callback?flow=wrong&code=fake");
  const begin = await guest.ctx.get("/api/auth/google?next=/citizen/report",{maxRedirects:0});
  assert.equal(begin.status(),303);
  const authURL = new URL(begin.headers().location);
  assert.equal(authURL.origin,new URL(local.API_URL).origin);
  assert.ok(authURL.searchParams.has("code_challenge"));
  const callback = new URL(authURL.searchParams.get("redirect_to"));
  assert.equal(callback.origin,origin);
  assert.ok(callback.searchParams.has("flow"));
  const cancel = await guest.ctx.get(callback.href+"&error=access_denied",{maxRedirects:0});
  assert.equal(new URL(cancel.headers().location,origin).href,origin+"/login?error=cancelled&next=%2Fcitizen%2Freport");
  await failedLogin("auth/callback"+callback.search+"&code=fake");
  for (const role of ["staff","admin","supervisor","verifier"]) {
    const old = await guest.ctx.get("/"+role+"?preview=1",{maxRedirects:0});
    assert.equal(new URL(old.headers().location,origin).href,origin+"/authority/"+role);
    const current = await guest.ctx.get("/authority/"+role+"?preview=1",{maxRedirects:0});
    assert.equal(new URL(current.headers().location,origin).pathname,"/login");
  }
  const newcomer = await login("newcomer");
  assert.deepEqual(await newcomer("reports"),[]);
  const areas = await guest("public/service-areas");
  const burdwan = areas.find(a=>a.slug==="bardhaman");
  assert.equal(burdwan.reporting_enabled,false);
  assert.equal(burdwan.label,"Burdwan");
  assert.equal(areas.find(a=>a.slug==="durgapur").reporting_enabled,true);
  const map = "public/hazards?city=durgapur&bbox=87.2,23.4,87.4,23.6";
  await guest(map+"&limit=101",400);
  await guest(map+"&city=durgapur",400);
  await guest(map+"&cursor=bad",400);
  const citizen = await login("citizen");
  for (const path of ["/authority","/authority/staff","/authority/supervisor","/authority/admin","/authority/verifier"]) {
    assert.equal((await citizen.ctx.get(path+"?preview=1",{maxRedirects:0})).status(),404);
  }
  const other = await login("citizen2");
  await guest("profile",401);
  const defaults = await other("profile");
  const change = {name:"Pilot reader",city:"bardhaman",appearance:"dark"};
  const patch = data=>({method:"PATCH",data});
  await other("profile",403,{...patch(change),headers:{origin:"https://unrelated.invalid"}});
  await other("profile",400,patch({...change,role:"admin"}));
  await other("profile",400,patch({...change,id:citizen.uid}));
  await other("profile?id="+citizen.uid,400);
  const firstName = await other("profile",200,patch({name:"Pilot author"}));
  assert.equal(firstName.configured,false);
  await other("profile",400,patch({city:"bardhaman"}));
  await other("profile",400,patch({}));
  await other("profile",403,{...patch({name:"Unrelated actor"}),headers:{"x-civic-actor":randomUUID()}});
  const settings={city:"bardhaman",appearance:"light"};
  await Promise.all([other("profile",200,patch(settings)),other("profile",200,patch({name:"Writer"}))]);
  assert.deepEqual(await other("profile"),{...firstName,...settings,name:"Writer",configured:true});
  assert.equal((await other("profile",200,patch({name:"Reader"}))).appearance,"light");
  assert.equal((await other("profile",200,patch({city:"durgapur",appearance:"system"}))).name,"Reader");
  const saved=await other("profile",200,patch(change));
  assert.equal(saved.name,change.name);
  assert.equal(saved.role,"citizen");
  assert.equal(saved.email,defaults.email);
  assert.notEqual((await citizen("profile")).name,change.name);
  assert.equal((await other("me")).name,change.name);
  assert.equal((await citizen("reports")).length, 1);
  assert.deepEqual(await other("reports"), []);
  assert.deepEqual(await other("tickets"), []);
  const verifier = await login("verifier");
  const staff = await login("roads");
  assert.equal((await staff.ctx.get("/authority/admin",{maxRedirects:0})).status(),404);
  const drainage = await login("drainage");
  const supervisor = await login("supervisor");
  const admin = await login("admin");
  await admin("profile",403,patch({name:"Cannot rename"}));
  await guest("cron/media",401);
  await citizen("cron/media",401,{headers:{authorization:"Bearer "+randomUUID()}});
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  function file(ticket = "", bytes = png, mimeType = "image/png") {
    return { method: "POST", multipart: { purpose: ticket ? "proof" : "report",
      ticket_id: ticket, file: { name: "example.png", mimeType, buffer: bytes } } };
  }
  const reason = (extra = {}) => ({ request_id: randomUUID(), reason: "Synthetic decision", ...extra });
  const review = (decision, extra = {}) => reason({ decision, ...extra });
  const details = id => "tickets/" + id;
  const reportReview = id => "reports/" + id + "/review";
  const seed = (await citizen("tickets"))[0];
  for (const path of [reportReview(randomUUID()),...["assign","work","proof","proof-review","reopen-review"].map(op=>details(seed.id)+"/"+op),
    "admin/departments","admin/rules","admin/deadlines","admin/scheduler"]) {
    await guest(path,401,post({}));
    await citizen(path,403,post({role:"admin"}));
  }
  await guest("media", 401, file());
  await guest(details(seed.id), 401);
  await other(details(seed.id), 404);
  await citizen("reports", 403, { ...post({}), headers: { origin: "https://unrelated.invalid" } });
  await citizen("reports", 400, post({ citizen_id: randomUUID() }));
  await citizen("tickets/invalid", 400);
  await verifier("admin/departments", 403, post({ name: "Synthetic", active: true }));
  await citizen("media", 415, file("", png, "image/jpeg"));
  await citizen("media", 415, file("", Buffer.from("not a photo")));
  await citizen("media", 413, file("", Buffer.alloc(3145729)));
  await citizen("media", 403, file(seed.id));
  await staff("media", 409, file(seed.id));
  await drainage("media", 404, file(seed.id));
  const reportBody = photo_id => ({
    request_id: randomUUID(), photo_id, city: "durgapur", category: "pothole", ward: "unmapped",
    description: "Synthetic test pothole", location: { source: "manual", latitude: 23.5211, longitude: 87.3111, accuracy_m: null },
  });
  await citizen("reports", 404, post(reportBody(randomUUID())));

  await citizen("media",403,{...file(),headers:{"x-civic-actor":randomUUID()}});
  const orphan = await citizen("media", 200, file());
  assert.match(orphan.id,/^[0-9a-f-]{36}$/);
  const staleKey = sql(`update public.media set created_at=now()-interval '2 days'
    where id='${orphan.id}' returning object_key;`);
  assert.ok(staleKey);
  const media = await citizen("media", 200, file());
  const removed = await database.from("media").select("id").eq("id", orphan.id);
  assert.equal(removed.error, null);
  assert.deepEqual(removed.data, []);
  assert.ok((await database.storage.from("civicshield-media").download(staleKey)).error);
  const input = {...reportBody(media.id),category:"damaged_road"};
  await citizen("reports",400,post({...input,category:"other"}));
  await citizen("media",413,file("",Buffer.alloc(2097153)));
  for (const description of ["bad\0text","bad\ud800text"]) await citizen("reports",400,post({...input,description}));
  await citizen("reports", 400, post({ ...input, citizen_id: randomUUID() }));
  await citizen("reports", 400, post({ ...input, location: { ...input.location, source: "gps" } }));
  await citizen("reports",400,post({...input,city:"bardhaman"}));
  await citizen("reports",400,post({...input,location:{...input.location,latitude:24}}));
  const mediaPath = "media/" + media.id;
  await citizen(mediaPath, 404);
  await other("reports", 404, post(input));
  const [report, retry] = await Promise.all([citizen("reports", 201, post(input)), citizen("reports", 201, post(input))]);
  assert.deepEqual(retry, report);
  assert.equal(report.status, "pending");
  assert.equal(report.ward,"demo-1");
  assert.deepEqual((await guest(map)).items,[]);
  assert.equal((await citizen("reports?limit=1"))[0].id,report.id);
  const cursor = citizen.cursor;
  assert.ok(cursor);
  await citizen("reports?sort=oldest&cursor="+cursor,400);
  assert.equal((await citizen("reports?q="+report.id+"&sort=updated&stage=pending"))[0].id,report.id);
  assert.deepEqual(await other("reports?q="+report.id),[]);
  await other("reports?cursor="+cursor,400);
  assert.equal((await citizen("reports?cursor="+cursor)).length,1);
  assert.ok(!("request_id" in report));
  await citizen("reports", 409, post({ ...input, description: "Changed" }));
  await citizen("reports", 409, post(reportBody(media.id)));
  await guest(mediaPath, 401);
  await other(mediaPath, 404);
  await staff(mediaPath, 404);
  const link = await verifier(mediaPath);
  const expiry = Date.parse(link.expires_at) - Date.now();
  assert.ok(expiry > 0 && expiry <= 61000);
  async function checkPhoto(url) {
    const signed = new URL(url);
    assert.equal(signed.origin, new URL(local.API_URL).origin);
    const response = await fetch(signed);
    assert.equal(response.status, 200);
    const photo = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.equal(photo.width,1);
    assert.equal(photo.exif,undefined);
    signed.search = "";
    signed.pathname = signed.pathname.replace("/object/sign/", "/object/public/");
    assert.ok(!(await fetch(signed)).ok);
  }
  await checkPhoto(link.url);
  await citizen(reportReview(report.id), 403, post(review("approve")));
  await verifier(reportReview(report.id), 400, post(review("approve", { reason: " " })));
  await verifier(reportReview(report.id),400,post(review("approve")));
  await verifier(reportReview(report.id),400,post(review("reject",{publish_public:true})));
  const justification="Isolated hole in the road. ".padEnd(960,"x")+" Final reason preserved in full.".padEnd(40,"!");
  await verifier(reportReview(report.id),400,post(review("approve",{
    publish_public:false,correction:{category:"pothole",reason:justification+"!"}
  })));
  const approve = review("approve",{correction:{category:"pothole",reason:justification},publish_public:true,publication:{precision:"generalised",summary:"Road damage",photo:null}});
  const [approved, repeated] = await Promise.all([verifier(reportReview(report.id), 200, post(approve)),
    verifier(reportReview(report.id), 200, post(approve))]);
  assert.deepEqual(repeated, approved);
  await verifier(reportReview(report.id), 409, post(review("reject",{publish_public:false})));
  const ticket = approved.ticket;
  const path = details(ticket.id);
  const pub="public/hazards/"+ticket.hazard_id;
  const record=await guest(pub);
  assert.equal(record.summary,"Road damage");
  assert.equal(record.ward,null);
  assert.equal(record.photo,false);
  assert.equal(record.repair,false);
  assert.notEqual(record.latitude,report.latitude);
  for(const key of ["citizen_id","description","photo_id","email","uploader_id","key","review_reason"]) assert.ok(!(key in record));
  await guest(pub+"/photo",404);
  await guest(pub+"/repair",404);
  await citizen("media/preview",403,post({id:media.id,masks:[]}));
  const published = (await guest(map+"&category=pothole&status=assigned")).items;
  assert.equal(published.length,1);
  assert.equal(published[0].id,ticket.hazard_id);
  assert.notEqual(published[0].latitude,report.latitude);
  assert.deepEqual(Object.keys(published[0]).sort(),["category","city","created_at","id","latitude","longitude","status"]);
  assert.deepEqual((await guest(map+"&status=closed")).items,[]);
  assert.equal(ticket.status, "assigned");
  assert.equal(ticket.department_id, seed.department_id);
  assert.equal(Date.parse(ticket.ack_due_at) - Date.parse(ticket.assigned_at), 24 * 3600000);
  assert.equal(Date.parse(ticket.resolve_due_at) - Date.parse(ticket.assigned_at), 168 * 3600000);
  const roads = (await admin("catalog")).departments.find(d => d.id === ticket.department_id);
  await admin("admin/departments",409,post({...roads,active:false}));
  assert.equal(admin.error.code,"CONFLICT");
  assert.equal((await staff(path)).report.citizen_id,undefined);
  await staff(mediaPath);
  await drainage(mediaPath, 404);
  await supervisor(path, 404);
  await other(path, 404);
  await drainage(path, 404);
  const approvedCase=await citizen(path);
  assert.equal(approvedCase.report.category,"damaged_road");
  assert.equal(approvedCase.ticket.category,"pothole");
  assert.equal(approvedCase.report.approved_category,"pothole");
  assert.ok(approvedCase.events.find(e=>e.kind==="category_corrected").description.endsWith(justification));
  assert.equal((await citizen("reports?category=damaged_road")).length,0);
  assert.equal((await citizen("reports?q=damaged%20road"))[0].approved_category,"pothole");
  assert.ok((await citizen("reports?q=pothole")).some(r=>r.id===report.id));
  await citizen("reports?category=pothole&sort=oldest&limit=1");
  assert.ok(citizen.cursor);
  const correctedPage=await citizen("reports?category=pothole&sort=oldest&limit=1&cursor="+citizen.cursor);
  assert.equal(correctedPage[0].category,"damaged_road");
  assert.equal(correctedPage[0].approved_category,"pothole");
  assert.equal(approvedCase.events.filter(e=>e.kind==="category_corrected").length,1);
  assert.equal(approvedCase.events.filter(e=>e.kind!=="category_corrected").length,3);
  const work = action => post({ action, description: "Synthetic road repair", request_id: randomUUID() });
  await drainage(path + "/work", 404, work("acknowledge"));
  await staff(path + "/work", 409, work("start"));
  await staff(path + "/work", 400, post({ action: "close", description: "Synthetic work", request_id: randomUUID() }));
  for (const action of ["acknowledge", "start", "update"]) {
    const request = work(action);
    const result = await staff(path + "/work", 200, request);
    assert.equal(result.status, action === "acknowledge" ? "acknowledged" : "in_progress");
    assert.deepEqual(await staff(path + "/work", 200, request), result);
  }
  const proofBody = photo_id => post({ photo_id, request_id: randomUUID(), description: "Synthetic repair" });
  await staff(path + "/proof", 404, proofBody(media.id));
  async function submitProof() {
    const after = await staff("media", 200, file(ticket.id));
    assert.equal((await staff(path + "/proof", 200, proofBody(after.id))).status, "proof_pending");
    await checkPhoto((await citizen("media/" + after.id)).url);
    await other("media/" + after.id, 404);
    return (await verifier(path)).proofs.find(p => p.status === "pending").id;
  }
  const first = await submitProof();
  const decide = (decision, proof_id) => post(review(decision, { proof_id }));
  await staff(path + "/proof-review", 403, decide("approve", first));
  assert.equal((await verifier(path + "/proof-review", 200, decide("reject", first))).status, "in_progress");
  const second = await submitProof();
  await verifier(path + "/proof-review", 409, decide("approve", first));
  const accept = post(review("approve",{proof_id:second,repair_photo:[]}));
  assert.equal((await verifier(path + "/proof-review", 200, accept)).status, "closed");
  assert.equal((await verifier(path + "/proof-review", 200, accept)).status, "closed");
  assert.equal((await guest(pub)).repair,true);
  const image=async path=>{
    const response=await guest.ctx.get("/api/"+path);
    assert.equal(response.status(),200);
    assert.match(response.headers()["cache-control"],/no-store/);
    assert.equal(response.headers()["content-type"],"image/webp");
    const bytes=await response.body();
    assert.equal((await sharp(bytes).metadata()).exif,undefined);
    return bytes;
  };
  await image(pub+"/repair");
  assert.ok((await citizen(path)).proofs.every(proof=>!("uploader_id" in proof)));
  assert.ok((await verifier(path)).proofs.every(proof=>proof.uploader_id));
  await other(path + "/complaints", 404, post(reason()));
  await citizen(path + "/complaints", 200, post(reason()));
  assert.equal((await supervisor(path)).ticket.escalated, false);
  assert.ok((await supervisor("tickets")).some(t => t.id === ticket.id));
  const request = await citizen(path + "/reopen", 200, post(reason()));
  await citizen(path + "/reopen", 409, post(reason()));
  const reopen = (decision, reopen_id) => post(review(decision, { reopen_id }));
  await verifier(path + "/reopen-review", 200, reopen("reject", request.id));
  const fresh = await citizen(path + "/reopen", 200, post(reason()));
  await verifier(path + "/reopen-review", 409, reopen("approve", request.id));
  const reopened = await verifier(path + "/reopen-review", 200, reopen("approve", fresh.id));
  assert.equal(reopened.status, "in_progress");
  assert.equal(reopened.closed_at, null);
  await guest(pub+"/repair",404);
  assert.equal(reopened.acknowledged_at, reopened.assigned_at);
  const history = await citizen(path);
  assert.equal(history.events.filter(e => e.kind === "work_updated").length, 1);
  assert.equal(history.events.filter(e => e.kind === "proof_accepted").length, 1);
  assert.ok(history.events.every((e, i) => !i || Date.parse(history.events[i-1].created_at) <= Date.parse(e.created_at)));

  async function another(ward, decision, publish_public=false) {
    const photo = await citizen("media", 200, file());
    const body = reportBody(photo.id);
    body.location.latitude = ward==="unrouted" ? 23.49 : ward==="inactive" ? 23.55 : 23.52;
    const item = await citizen("reports", 201, post({ ...body, ward:"demo-1" }));
    assert.equal(item.ward,ward==="unrouted"?"unmapped":ward);
    return verifier(reportReview(item.id), 200, post(review(decision,{publish_public})));
  }
  assert.equal((await another("demo-1", "reject")).ticket, null);
  const unassigned = (await another("unrouted", "approve")).ticket;
  assert.equal(unassigned.status, "unassigned");
  const { department_id } = await drainage("me");
  const assign = () => post(reason({ department_id, priority: "high" }));
  await supervisor(details(unassigned.id) + "/assign", 404, assign());
  await admin(details(unassigned.id) + "/assign", 200, assign());
  await admin(details(unassigned.id) + "/assign", 409, assign());
  await supervisor(path + "/assign", 404, assign());
  await staff("admin/scheduler", 403, post({}));
  await admin("admin/scheduler", 400, post({ source: "cron" }));
  const run = await admin("admin/scheduler", 200, post({}));
  assert.equal(run.source, "manual");
  assert.equal((await admin("admin/scheduler", 200, post({}))).escalations_created, 0);
  assert.equal((await supervisor(details(seed.id))).escalations.length, 2);
  const move = assign();
  const moved = await supervisor(details(seed.id) + "/assign", 200, move);
  assert.equal(moved.department_id, department_id);
  assert.equal(moved.escalated, false);
  assert.deepEqual(await supervisor(details(seed.id) + "/assign", 200, move), moved);
  await staff(details(seed.id), 404);
  await drainage(details(seed.id));
  const extra = await admin("admin/departments", 200, post({ name: "Fixture parks", active: true }));
  const rule = await admin("admin/rules", 200, post({ city: "durgapur", category: "pothole", ward: "inactive", department_id: extra.id }));
  assert.deepEqual(Object.keys(rule).sort(),["category","city","department_id","id","ward"]);
  assert.deepEqual(await admin("admin/rules", 200, post(rule)),rule);
  assert.deepEqual((await citizen("catalog")).wards,[]);
  const wards = (await admin("catalog")).wards;
  assert.ok(wards.some(w=>w.city==="durgapur" && w.ward==="inactive"));
  assert.ok(wards.every(w=>Object.keys(w).length===2));
  await admin("admin/rules",400,post({...rule,ward:"typo"}));
  await admin("admin/rules",400,post({...rule,city:"bardhaman"}));

  // Close through real workflow APIs. The local fixture staffer is assigned
  // to a department whose only case is closed before it is deactivated.
  const retired = (await another("inactive", "approve")).ticket;
  const retiredPath = details(retired.id);
  assert.equal(retired.department_id,extra.id);
  sql(`select civic_private.provision('${drainage.uid}','staff','${extra.id}',true,'Temporary test assignment');`);
  for (const action of ["acknowledge","start"]) await drainage(retiredPath+"/work",200,work(action));
  const retiredPhoto=await drainage("media",200,file(retired.id));
  await drainage(retiredPath+"/proof",200,proofBody(retiredPhoto.id));
  const retiredProof=(await verifier(retiredPath)).proofs[0];
  assert.equal((await verifier(retiredPath+"/proof-review",200,decide("approve",retiredProof.id))).status,"closed");
  sql(`select civic_private.provision('${drainage.uid}','staff','${department_id}',true,'Restore test assignment');`);
  await admin("admin/departments", 200, post({ ...extra, active: false }));
  const appeal = await citizen(retiredPath+"/reopen",200,post(reason()));
  const decision = reopen("approve",appeal.id);
  const retiredReopen = await verifier(retiredPath+"/reopen-review",200,decision);
  assert.deepEqual(await verifier(retiredPath+"/reopen-review",200,decision),retiredReopen);
  assert.equal(retiredReopen.status,"unassigned");
  assert.equal(retiredReopen.department_id,null);
  assert.equal(retiredReopen.resolve_due_at,null);
  await verifier(retiredPath+"/assign",403,assign());
  assert.equal((await admin(retiredPath+"/assign",200,assign())).status,"assigned");
  const recovered = await citizen(retiredPath);
  assert.equal(recovered.proofs[0].media_id,retiredPhoto.id);
  assert.ok(recovered.events.some(e=>e.kind==="manual_routing" && e.description.includes(extra.id)));
  assert.equal((await admin("catalog")).departments.find(d=>d.id===extra.id).active,false);
  assert.equal((await another("inactive", "approve")).ticket.status, "unassigned");
  await admin("admin/deadlines", 200, post({ priority: "medium", ack_hours: 10, resolve_hours: 20 }));
  assert.equal((await citizen(path)).ticket.ack_due_at, reopened.ack_due_at);
  assert.deepEqual((await citizen("catalog")).rules, []);
  assert.ok((await admin("catalog")).rules.some(r => r.id === rule.id));
  assert.equal((await guest(map)).items.length,1);
  await another("demo-1","approve",true);
  const firstPage = await guest(map+"&limit=1");
  assert.ok(firstPage.next_cursor);
  const secondPage = await guest(map+"&cursor="+firstPage.next_cursor);
  assert.equal(secondPage.items[0].id,ticket.hazard_id);
  assert.equal(secondPage.next_cursor,null);
  await guest(map+"&category=drain&cursor="+firstPage.next_cursor,400);
  // A concave, disposable polygon. The NE notch is inside the bounds but outside coverage.
  const city = "bardhaman";
  const texture=Buffer.alloc(1920*1440);
  for(let i=0;i<texture.length;i++) texture[i]=(i*31+(i>>7))&255;
  const jpeg=await sharp(texture,{raw:{width:1920,height:1440,channels:1}}).jpeg({quality:78}).toBuffer();
  const evidence = await newcomer("media",200,file("",jpeg,"image/jpeg"));
  const pin = { ...reportBody(evidence.id),city,
    location:{latitude:23.23,longitude:87.86,source:"manual",accuracy_m:null} };
  const burdwanMap = "public/hazards?city=bardhaman&bbox=87.7,23.1,88,23.4";
  await guest("reports",401,post(pin));
  await staff("reports",403,post(pin));
  await newcomer("reports",400,post(pin));
  assert.equal(newcomer.error.code,"BAD_REQUEST");
  sql(`update civic_private.areas set
    boundary=extensions.st_multi(extensions.st_geomfromtext(
      'POLYGON((87.8 23.2,87.9 23.2,87.9 23.24,87.87 23.24,87.87 23.3,87.8 23.3,87.8 23.2))',4326)),
    provenance='Disposable CI only', approved_by='CI', approved_at=now() where city='bardhaman';`);
  await newcomer("reports",400,post(pin)); // Approved but still disabled
  sql("update civic_private.areas set enabled=true where city='bardhaman';");
  const enabled = (await guest("public/service-areas")).find(a=>a.slug===city);
  assert.equal(enabled.reporting_enabled,true);
  assert.equal(enabled.label,"Burdwan");
  const outside = {...pin.location,latitude:23.28,longitude:87.89};
  await newcomer("reports",400,post({...pin,location:outside}));
  assert.equal(newcomer.error.code,"BAD_REQUEST");
  await newcomer("reports",400,post({...pin,location:{...outside,source:"gps",accuracy_m:10}}));
  assert.deepEqual(await newcomer("reports"),[]);
  const inside = await newcomer("reports",201,post(pin));
  assert.equal(inside.city,city);
  assert.equal(inside.ward,"unmapped");
  const edgePhoto = await newcomer("media",200,file());
  const edge = await newcomer("reports",201,post({...reportBody(edgePhoto.id),city,
    location:{...pin.location,longitude:87.8,source:"gps",accuracy_m:8}}));
  assert.equal(edge.longitude,87.8);
  assert.deepEqual((await guest(burdwanMap)).items,[]);
  const masks=[{x:0,y:0,width:1000,height:1000}];
  const publish = post(review("approve",{publish_public:true,publication:{precision:"exact",summary:"Repair required",photo:masks}}));
  const hidden=await verifier(reportReview(edge.id),200,post(review("approve",{publish_public:true,
    correction:{category:"fallen_tree",reason:"Tree across access road"},
    publication:{precision:"withheld",summary:"Road access blocked",photo:null}})));
  const share=await guest("public/hazards/"+hidden.ticket.hazard_id);
  assert.equal(share.latitude,null);
  assert.equal(share.longitude,null);
  assert.equal(share.category,"fallen_tree");
  assert.equal(hidden.report.category,"pothole");
  assert.equal(hidden.ticket.status,"unassigned");
  assert.ok((await verifier(details(hidden.ticket.id))).events.some(e=>e.kind==="category_corrected"));
  const approvedBurdwan = await verifier(reportReview(inside.id),200,publish);
  const hazard = approvedBurdwan.ticket.hazard_id;
  const publication="public/hazards/"+hazard;
  assert.equal((await guest(publication)).latitude,inside.latitude);
  const masked=await image(publication+"/photo");
  assert.ok((await sharp(masked).raw().toBuffer()).every(x=>x<5));
  assert.match(hazard,/^[0-9a-f-]{36}$/);
  assert.deepEqual((await guest(burdwanMap)).items.map(i=>i.id),[hazard]);
  // Measure full responses on the loopback stack only. Never log payloads or credentials.
  async function measure(label,ctx,endpoint,count,parallel){
    const times=[];
    for(let i=0;i<count;i+=parallel){
      await Promise.all(Array.from({length:parallel},async()=>{
        const start=performance.now();
        const response=await ctx.get("/api/"+endpoint,{timeout:30000});
        assert.equal(response.status(),200,label);
        await response.body();
        times.push(performance.now()-start);
        await response.dispose();
      }));
    }
    times.sort((a,b)=>a-b);
    console.log("Latency",label,"n",times.length,"concurrency",parallel,"p50/p95/p99 ms",
      [50,95,99].map(p=>times[Math.ceil(times.length*p/100)-1].toFixed(1)).join("/"));
  }
  await measure("areas",guest.ctx,"public/service-areas",100,4);
  await measure("queue",citizen.ctx,"tickets?sort=updated",100,4);
  await measure("masked-photo",guest.ctx,publication+"/photo",16,2);
  sql("update civic_private.areas set enabled=false where city='bardhaman';");
  assert.deepEqual((await guest(burdwanMap)).items,[]);
  await guest(publication,404);
  await guest(publication+"/photo",404);
  assert.deepEqual(await newcomer("reports",201,post(pin)),inside); // receipt, no new report
  sql("update civic_private.areas set enabled=true where city='bardhaman';");
  const withdraw = `select civic_private.withdraw_publication('${hazard}','Owner review');`;
  assert.equal(sql(withdraw),"t");
  assert.equal(sql(withdraw),"f");
  await guest(publication,404);
  await guest(publication+"/photo",404);
  assert.deepEqual(await verifier(reportReview(inside.id),200,publish),approvedBurdwan);
  assert.deepEqual((await guest(burdwanMap)).items,[]);
  const privateCase = await newcomer(details(approvedBurdwan.ticket.id));
  assert.equal(privateCase.events.filter(e=>e.kind==="publication_withdrawn").length,1);
  await citizen(details(approvedBurdwan.ticket.id),404);
  await staff(details(approvedBurdwan.ticket.id),404);
  await guest("media/"+evidence.id,401);
  await drainage("media/"+evidence.id,404);
  await newcomer("media/"+evidence.id);
  // Parallel reservations must serialize per account. Failed validation is free.
  await other("media",415,file("",Buffer.from("bad")));
  const batch = await Promise.all(Array.from({length:9},()=>other.ctx.fetch("/api/media",file())));
  assert.deepEqual(batch.map(r=>r.status()).sort(),[200,200,200,200,200,200,200,200,429]);
  const limited = batch.find(r=>r.status()===429);
  assert.equal(limited.headers()["retry-after"],"86400");
  assert.equal((await limited.json()).error.code,"RATE_LIMITED");
  checks += batch.length;
  await citizen("media",200,file());
  sql("update media set created_at=now()-interval '2 days' where uploader_id=(select id from demo_identities where handle='citizen2')");
  await other("media",200,file());
  assert.equal(sql("select count(*) from media where uploader_id=(select id from demo_identities where handle='citizen2')"),"1");
  // Simulate a crashed worker. No return visit from this uploader.
  const abandoned=sql("update media set created_at=now()-interval '2 days' where uploader_id=(select id from demo_identities where handle='citizen2') returning object_key");
  const sweep = {headers:{authorization:"Bearer "+cronSecret}};
  assert.equal(sql("select count(*) from civic_retire(null,null)"),"1");
  assert.equal((await guest("cron/media",200,sweep)).removed,0);
  assert.ok((await database.storage.from("civicshield-media").download(abandoned)).data);
  sql("update media set cleanup_after=now()-interval '1 minute' where retiring");
  const sweeps=await Promise.all([guest("cron/media",200,sweep),guest("cron/media",200,sweep)]);
  assert.equal(sweeps[0].removed+sweeps[1].removed,1);
  assert.ok((await database.storage.from("civicshield-media").download(abandoned)).error);
  assert.equal(sql("select count(*) from media where uploader_id=(select id from demo_identities where handle='citizen2')"),"0");
  await citizen(mediaPath);
  await citizen("media/"+retiredPhoto.id);
  sql("update civic_private.areas set enabled=false where city='bardhaman';");
  await checkCron();
  sql(`select civic_private.provision('${admin.uid}','citizen',null,true,'Revoke authority');`);
  await admin("admin/scheduler",403,post({}));
  sql(`select civic_private.provision('${admin.uid}','citizen',null,false,'Disable account');`);
  await admin("me",403);
  // Restore the isolated browser fixture through the audited owner path.
  sql(`select civic_private.provision('${admin.uid}','admin',null,true,'Prepare isolated browser suite');`);
  const replay = await client(await citizen.ctx.storageState());
  await citizen("session", 200, { method: "DELETE" });
  await citizen("me", 401);
  await replay("me",401);
  console.log(`Passed ${checks} HTTP checks against Next.js and local Supabase`);
} finally {
  await Promise.all(clients.map(ctx => ctx.dispose()));
  if (app.exitCode === null && app.kill()) await once(app, "exit");
}
