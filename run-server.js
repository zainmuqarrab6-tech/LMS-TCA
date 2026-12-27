import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (typeof process.loadEnvFile === "function" && fs.existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // Ignore if .env cannot be loaded
  }
}

const entry = path.resolve(".output", "server", "index.mjs");
if (!fs.existsSync(entry)) {
  console.error("[TCA-LMS] Build output not found. Run 'npm run build' first.");
  process.exit(1);
}

await import(pathToFileURL(entry).href);
