import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import type { Register } from "@tanstack/react-router";
import { warmDatabase } from "./lib/server/db";
import { startMonthlyFeeJob } from "./lib/server/monthly-fees";
import { handleCourseMaterial } from "./lib/server/course-materials";
import { handlePublicApi } from "./lib/server/public-api";
import {
  buildAgentLinkHeader,
  handlePublicMcpRequest,
  isPublicLmsPath,
  llmsTxtResponse,
  markdownPageResponse,
  mcpServerCardResponse,
  robotsTxtResponse,
  sitemapXmlResponse,
  wantsMarkdown,
} from "./lib/server/agent-readiness";

if (process.env["NODE_ENV"] !== "test") {
  warmDatabase();
  startMonthlyFeeJob();
}

const fetchHandler = createStartHandler({
  handler: defaultStreamHandler,
});

export default {
  async fetch(request: Request, ...args: unknown[]) {
    const pathname = new URL(request.url).pathname;
    if (pathname === "/robots.txt") {
      return robotsTxtResponse(request);
    }
    if (pathname === "/sitemap.xml") {
      return sitemapXmlResponse(request);
    }
    if (pathname === "/llms.txt") {
      return llmsTxtResponse(request);
    }
    if (pathname === "/.well-known/mcp/server-card.json") {
      return mcpServerCardResponse(request);
    }
    if (pathname === "/api/mcp") {
      return handlePublicMcpRequest(request);
    }
    if (pathname.startsWith("/api/public/")) {
      return handlePublicApi(request);
    }
    if (pathname.startsWith("/course-materials/")) {
      return handleCourseMaterial(request);
    }
    if (wantsMarkdown(request)) {
      const mdResp = markdownPageResponse(request, pathname);
      if (mdResp) return mdResp;
    }

    const res = (await (fetchHandler as (...a: unknown[]) => unknown)(request, ...args)) as Response;
    if (isPublicLmsPath(pathname) && res instanceof Response) {
      const headers = new Headers(res.headers);
      if (!headers.has("link")) {
        headers.set("link", buildAgentLinkHeader(request, pathname));
      }
      const existingVary = headers.get("vary");
      if (!existingVary) {
        headers.set("vary", "Accept");
      } else if (!existingVary.toLowerCase().includes("accept")) {
        headers.set("vary", `${existingVary}, Accept`);
      }
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }
    return res;
  },
};

declare module "@tanstack/react-router" {
  interface Register {
    server: {
      requestContext?: Record<string, unknown>;
    };
  }
}
