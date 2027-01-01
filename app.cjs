// Hostinger lsnode CommonJS entrypoint for TanStack Start / Nitro node-server build
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

process.on("unhandledRejection", (err) => {
  console.error("[TCA-LMS] unhandledRejection", err);
});
process.on("uncaughtException", (err) => {
  console.error("[TCA-LMS] uncaughtException", err);
  process.exit(1);
});

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(envPath);
    } catch (err) {
      console.error("[TCA-LMS] Failed to load .env:", err);
    }
  } else {
    console.warn(
      "[TCA-LMS] Warning: Node version does not support process.loadEnvFile (requires Node 20.12+/22+). Environment variables from .env were NOT loaded!",
    );
  }
}

const serverEntry = path.join(__dirname, "server", "index.mjs");
import(pathToFileURL(serverEntry).href).catch((err) => {
  console.error("[TCA-LMS] Failed to start server:", err);
  process.exit(1);
});
