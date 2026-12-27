import "dotenv/config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  use: { baseURL: process.env.ORIGIN, channel: process.env.PW_CHANNEL },
  webServer: {
    command: "npm start",
    url: process.env.ORIGIN + "/api/health",
    reuseExistingServer: !process.env.CI,
  },
});
