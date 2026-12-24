import { defineConfig } from "@playwright/test";

// The disposable database job provides the running app and genuine Auth sessions.
const authenticated = process.env.CIVICSHIELD_LOCAL_AUTH === "1";
export default defineConfig({
  testDir: authenticated ? "tests/authenticated" : "tests/e2e",
  use: {
    baseURL: authenticated ? "http://localhost:3123" : "http://localhost:3000",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  },
  webServer: authenticated ? undefined : {
    command: "npm run start -- -H localhost", url: "http://localhost:3000", reuseExistingServer: false,
  },
  workers: 1,
});
