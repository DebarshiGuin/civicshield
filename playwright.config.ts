import { defineConfig } from "@playwright/test";
export default defineConfig({testDir:"tests/e2e",use:{baseURL:"http://localhost:3000",launchOptions:process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH}:{}},webServer:{command:"npm run start -- -H localhost",url:"http://localhost:3000",reuseExistingServer:false,env:{DEMO_ENABLED:"false"}},workers:1});
