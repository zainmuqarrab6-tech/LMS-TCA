import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import type { Register } from "@tanstack/react-router";
import { warmDatabase } from "./lib/server/db";
import { handlePublicApi } from "./lib/server/public-api";

if (process.env["NODE_ENV"] !== "test") {
  warmDatabase();
}

const fetchHandler = createStartHandler({
  handler: defaultStreamHandler,
});

export default {
  fetch(request: Request, ...args: unknown[]) {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith("/api/public/")) {
      return handlePublicApi(request);
    }
    return (fetchHandler as (...a: unknown[]) => unknown)(request, ...args);
  },
};

declare module "@tanstack/react-router" {
  interface Register {
    server: {
      requestContext?: Record<string, unknown>;
    };
  }
}
