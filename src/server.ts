import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import type { Register } from "@tanstack/react-router";
import { warmDatabase } from "./lib/server/db";
import { startMonthlyFeeJob } from "./lib/server/monthly-fees";
import { handleCourseMaterial } from "./lib/server/course-materials";
import { handlePublicApi } from "./lib/server/public-api";

if (process.env["NODE_ENV"] !== "test") {
  warmDatabase();
  startMonthlyFeeJob();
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
    if (pathname.startsWith("/course-materials/")) {
      return handleCourseMaterial(request);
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
