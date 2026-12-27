// Hostinger lsnode CommonJS entrypoint for TanStack Start / Nitro node-server build
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore unreadable .env
  }
}

const serverEntry = path.join(__dirname, "server", "index.mjs");
import(pathToFileURL(serverEntry).href).catch((err) => {
  console.error("[TCA-LMS] Failed to start server:", err);
  process.exit(1);
});
