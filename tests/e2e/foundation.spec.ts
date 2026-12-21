import { test,expect } from "@playwright/test";
test("foundation shell renders",async({page})=>{
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"CivicShield"})).toBeVisible();
});
test("health and shell HTTP respond",async({request})=>{
 const home=await request.get("/");
 expect(home.status()).toBe(200);
 expect(home.headers()["x-content-type-options"]).toBe("nosniff");
 expect(home.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
 expect(await home.text()).toContain("Stage A foundation");
 const res=await request.get("/api/health");
 expect(res.status()).toBe(200);
 expect(await res.json()).toEqual({data:{status:"ok",stage:"A"}});
});
test("disabled demo fails closed",async({request})=>{
 // Public pages can load while the persistent workspace is disabled.
 expect((await request.get("/login")).status()).toBe(200);
 const me = await request.get("/api/me");
 expect(me.status()).toBe(503);
 expect((await me.json()).error.code).toBe("UNAVAILABLE");
 expect((await request.post("/api/session",{data:{handle:"admin",secret:"bad"},headers:{origin:"http://localhost:3000"}})).status()).toBe(503);
});
