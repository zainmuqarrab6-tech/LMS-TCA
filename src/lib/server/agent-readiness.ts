import { LMS_SITE, canonicalUrl } from "../site-meta.ts";

export const PUBLIC_LMS_PATHS = [
  "/",
  "/login",
  "/apply",
  "/about",
  "/contact",
  "/terms",
] as const;

const SITEMAP_META: Record<
  (typeof PUBLIC_LMS_PATHS)[number],
  { changefreq: string; priority: string; title: string; description: string }
> = {
  "/": {
    changefreq: "weekly",
    priority: "1.0",
    title: "LMS Home",
    description: "Entry point for The Century Academy Learning Management System.",
  },
  "/login": {
    changefreq: "weekly",
    priority: "0.9",
    title: "Sign In",
    description: "Sign in to access lectures, PDF resources, assignments, quizzes, and certificates.",
  },
  "/apply": {
    changefreq: "weekly",
    priority: "0.9",
    title: "Apply & Enroll",
    description: "Apply and enroll in open 3 & 6 months online skill course batches.",
  },
  "/about": {
    changefreq: "monthly",
    priority: "0.8",
    title: "About",
    description: "About The Century Academy LMS, instructors, courses, and certificates.",
  },
  "/contact": {
    changefreq: "monthly",
    priority: "0.8",
    title: "Contact",
    description: "Admissions helpline, WhatsApp, email, and campus office address.",
  },
  "/terms": {
    changefreq: "yearly",
    priority: "0.6",
    title: "Terms & Privacy",
    description: "Terms of use, enrollment policy, and student privacy protections.",
  },
};

const MCP_VERSION = "1.0.0";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function resolveOrigin(request: Request): string {
  const url = new URL(request.url);
  const protoHeader = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const hostHeader =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  if (hostHeader && !hostHeader.startsWith("localhost") && !hostHeader.startsWith("127.0.0.1")) {
    return `${protoHeader || url.protocol.replace(/:$/, "") || "https"}://${hostHeader}`.replace(
      /\/+$/,
      "",
    );
  }
  return LMS_SITE.origin;
}

export function isPublicLmsPath(pathname: string): boolean {
  const normalized = pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
  return (PUBLIC_LMS_PATHS as readonly string[]).includes(normalized);
}

export function buildAgentLinkHeader(request: Request, pathname: string): string {
  const origin = resolveOrigin(request);
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return [
    `<${origin}/llms.txt>; rel="describedby"; type="text/markdown"`,
    `<${origin}${normalizedPath}>; rel="alternate"; type="text/markdown"`,
    `<${origin}/.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`,
    `<${origin}/sitemap.xml>; rel="sitemap"; type="application/xml"`,
  ].join(", ");
}

export function wantsMarkdown(request: Request): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const accept = (request.headers.get("accept") || "").toLowerCase();
  if (!accept.includes("text/markdown")) return false;

  const parseQ = (mediaType: string): number | null => {
    for (const part of accept.split(",").map((p) => p.trim())) {
      if (!part.startsWith(mediaType)) continue;
      const m = part.match(/;\s*q\s*=\s*([0-9.]+)/);
      if (!m) return 1;
      const q = Number(m[1]);
      return Number.isFinite(q) ? q : 1;
    }
    return null;
  };

  const mdQ = parseQ("text/markdown");
  if (mdQ === null || mdQ <= 0) return false;
  const htmlQ = parseQ("text/html");
  if (htmlQ !== null && htmlQ > mdQ) return false;
  return true;
}

export function robotsTxtResponse(request: Request): Response {
  const origin = resolveOrigin(request);
  const body = [
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /dashboard",
    "Disallow: /courses",
    "Disallow: /assignments",
    "Disallow: /quizzes",
    "Disallow: /live",
    "Disallow: /resources",
    "Disallow: /announcements",
    "Disallow: /certificates",
    "Disallow: /fees",
    "Disallow: /batches",
    "Disallow: /students",
    "Disallow: /admin",
    "Disallow: /course-materials/",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

export function sitemapXmlResponse(request: Request): Response {
  const origin = resolveOrigin(request);
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = PUBLIC_LMS_PATHS.map((p) => {
    const meta = SITEMAP_META[p];
    return [
      "  <url>",
      `    <loc>${xmlEscape(canonicalUrl(p, origin))}</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <changefreq>${meta.changefreq}</changefreq>`,
      `    <priority>${meta.priority}</priority>`,
      "  </url>",
    ].join("\n");
  }).join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

export function buildLlmsMarkdown(origin: string): string {
  return [
    `# ${LMS_SITE.lmsName}`,
    "",
    `> ${LMS_SITE.description}`,
    "",
    "## Public Pages",
    ...PUBLIC_LMS_PATHS.map(
      (p) => `- [${SITEMAP_META[p].title}](${canonicalUrl(p, origin)}): ${SITEMAP_META[p].description}`,
    ),
    "",
    "## Featured Program",
    `- **Basic Computer Course (3 Months / 12 Weeks):** Video lectures, PDF slides/resources, weekly assignments, timed MCQ quizzes, doubt discussions, live classes, and verified completion certificate. Enroll at ${canonicalUrl("/apply", origin)}.`,
    "",
    "## Contact Information",
    `- **Address:** ${LMS_SITE.address}`,
    `- **Helpline / WhatsApp:** [${LMS_SITE.helpline}](${LMS_SITE.telHref})`,
    `- **Email:** [${LMS_SITE.email}](mailto:${LMS_SITE.email})`,
    `- **Official Website:** ${LMS_SITE.website}`,
    `- **Digital Campus Portal:** ${LMS_SITE.portalUrl}`,
    "",
    "## Machine-Readable Discovery",
    `- [Public Course Catalog API](${origin}/api/public/catalog)`,
    `- [Sitemap (XML)](${origin}/sitemap.xml)`,
    `- [Robots Policy](${origin}/robots.txt)`,
    `- [MCP Server Card (SEP-1649)](${origin}/.well-known/mcp/server-card.json)`,
    `- [MCP JSON-RPC Endpoint](${origin}/api/mcp)`,
    "",
    "## Content Negotiation",
    "Public pages support `Accept: text/markdown` for concise token-efficient reading.",
    "",
  ].join("\n");
}

export function llmsTxtResponse(request: Request): Response {
  const origin = resolveOrigin(request);
  return new Response(buildLlmsMarkdown(origin), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
      "access-control-allow-origin": "*",
    },
  });
}

function buildPublicToolDefinitions() {
  return [
    {
      name: "get_lms_info",
      description:
        "Returns public information about The Century Academy LMS, contact details, featured courses, and public URLs.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
    {
      name: "list_lms_pages",
      description: "Lists all publicly accessible pages on The Century Academy LMS.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  ];
}

function getInfoPayload(origin: string) {
  return {
    ...LMS_SITE,
    origin,
    featuredCourse: "Basic Computer Course (3 Months / 12 Weeks)",
    catalogUrl: `${origin}/api/public/catalog`,
    pages: PUBLIC_LMS_PATHS.map((p) => ({
      path: p,
      url: canonicalUrl(p, origin),
      title: SITEMAP_META[p].title,
      description: SITEMAP_META[p].description,
    })),
  };
}

function buildMcpServerCard(origin: string) {
  const endpoint = `${origin}/api/mcp`;
  return {
    name: "tca-lms-mcp",
    title: `${LMS_SITE.lmsName} MCP Server`,
    version: MCP_VERSION,
    description: `Read-only Model Context Protocol server exposing public course catalog info, contact details, and page links for ${LMS_SITE.lmsName}.`,
    protocolVersion: "2025-06-18",
    endpoint,
    transport: {
      type: "streamable-http",
      endpoint,
    },
    serverInfo: {
      name: "tca-lms-mcp",
      title: `${LMS_SITE.lmsName} MCP Server`,
      version: MCP_VERSION,
    },
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false },
    },
    authentication: {
      required: false,
      type: "none",
    },
    documentationUrl: `${origin}/llms.txt`,
    tools: buildPublicToolDefinitions(),
  };
}

export function mcpServerCardResponse(request: Request): Response {
  const origin = resolveOrigin(request);
  return new Response(JSON.stringify(buildMcpServerCard(origin), null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=3600",
      "access-control-allow-origin": "*",
    },
  });
}

function mcpJson(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, accept, mcp-protocol-version",
    },
  });
}

export async function handlePublicMcpRequest(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, accept, mcp-protocol-version",
      },
    });
  }

  const origin = resolveOrigin(request);
  if (request.method === "GET") {
    return mcpJson(buildMcpServerCard(origin));
  }
  if (request.method !== "POST") {
    return mcpJson(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Method not allowed" } },
      405,
    );
  }

  let body: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return mcpJson({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const id = body?.id ?? null;
  const method = typeof body?.method === "string" ? body.method : "";

  if (method === "notifications/initialized") {
    return new Response(null, {
      status: 202,
      headers: { "access-control-allow-origin": "*" },
    });
  }

  if (method === "initialize") {
    return mcpJson({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-06-18",
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
          prompts: { listChanged: false },
        },
        serverInfo: {
          name: "tca-lms-mcp",
          title: `${LMS_SITE.lmsName} MCP Server`,
          version: MCP_VERSION,
        },
      },
    });
  }

  if (method === "tools/list") {
    return mcpJson({
      jsonrpc: "2.0",
      id,
      result: { tools: buildPublicToolDefinitions() },
    });
  }

  if (method === "tools/call") {
    const toolName = String(body?.params?.["name"] || "");
    if (toolName === "get_lms_info") {
      const payload = getInfoPayload(origin);
      return mcpJson({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        },
      });
    }
    if (toolName === "list_lms_pages") {
      const pages = getInfoPayload(origin).pages;
      return mcpJson({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify({ pages }, null, 2) }],
          structuredContent: { pages },
        },
      });
    }
    return mcpJson({
      jsonrpc: "2.0",
      id,
      error: { code: -32602, message: `Unknown tool: ${toolName}` },
    });
  }

  if (method === "resources/list") {
    return mcpJson({
      jsonrpc: "2.0",
      id,
      result: {
        resources: [
          {
            uri: `${origin}/llms.txt`,
            name: "llms.txt",
            description: `Concise Markdown summary of ${LMS_SITE.lmsName}.`,
            mimeType: "text/markdown",
          },
        ],
      },
    });
  }

  if (method === "resources/read") {
    const uri = String(body?.params?.["uri"] || "");
    if (uri === `${origin}/llms.txt` || uri.endsWith("/llms.txt")) {
      return mcpJson({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri: `${origin}/llms.txt`,
              mimeType: "text/markdown",
              text: buildLlmsMarkdown(origin),
            },
          ],
        },
      });
    }
    return mcpJson({
      jsonrpc: "2.0",
      id,
      error: { code: -32002, message: "Resource not found" },
    });
  }

  if (method === "prompts/list") {
    return mcpJson({ jsonrpc: "2.0", id, result: { prompts: [] } });
  }

  return mcpJson({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

export function markdownPageResponse(request: Request, pathname: string): Response | null {
  const normalized = pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
  if (!isPublicLmsPath(normalized)) return null;
  const origin = resolveOrigin(request);

  let md = "";
  if (normalized === "/" || normalized === "/login") {
    md = [
      `# ${LMS_SITE.lmsName}`,
      "",
      LMS_SITE.description,
      "",
      "## Quick Links",
      `- [Sign In](${canonicalUrl("/login", origin)}): Access lectures, notes, assignments, quizzes, and certificates.`,
      `- [Apply & Enroll](${canonicalUrl("/apply", origin)}): Enroll in Basic Computer Course (3 Months) — Batch 1.`,
      `- [About](${canonicalUrl("/about", origin)})`,
      `- [Contact](${canonicalUrl("/contact", origin)})`,
      `- [Terms & Privacy](${canonicalUrl("/terms", origin)})`,
      "",
      "## Contact",
      `- **Helpline / WhatsApp:** [${LMS_SITE.helpline}](${LMS_SITE.telHref})`,
      `- **Email:** [${LMS_SITE.email}](mailto:${LMS_SITE.email})`,
      `- **Address:** ${LMS_SITE.address}`,
      `- **Official Website:** ${LMS_SITE.website}`,
      "",
      "## Agent Discovery",
      `- [llms.txt](${origin}/llms.txt)`,
      `- [sitemap.xml](${origin}/sitemap.xml)`,
      `- [MCP Server Card](${origin}/.well-known/mcp/server-card.json)`,
      "",
    ].join("\n");
  } else if (normalized === "/apply") {
    md = [
      `# Apply & Enroll — ${LMS_SITE.lmsName}`,
      "",
      "Enroll online in our 3-month and 6-month skill courses. Submit your fee payment proof for JazzCash, Easypaisa, or Bank Transfer to unlock batch access.",
      "",
      `[Sign In](${canonicalUrl("/login", origin)}) | [About](${canonicalUrl("/about", origin)}) | [Contact](${canonicalUrl("/contact", origin)}) | [Terms & Privacy](${canonicalUrl("/terms", origin)})`,
      "",
    ].join("\n");
  } else if (normalized === "/about") {
    md = [
      `# About ${LMS_SITE.lmsName}`,
      "",
      `${LMS_SITE.fullName} runs this dedicated online LMS exclusively for 3-month and 6-month practical skill courses.`,
      "",
      "## What You Get",
      "- Structured weekly video lectures & downloadable PDF resources",
      "- Hands-on assignments, timed MCQ quizzes & Q&A discussions",
      "- Live Zoom/Meet classes and progress tracking",
      "- Official verified Course Completion Certificate",
      "",
      "## Contact",
      `- **Helpline:** [${LMS_SITE.helpline}](${LMS_SITE.telHref})`,
      `- **Email:** [${LMS_SITE.email}](mailto:${LMS_SITE.email})`,
      `- **Address:** ${LMS_SITE.address}`,
      "",
      `[Sign In](${canonicalUrl("/login", origin)}) | [Apply](${canonicalUrl("/apply", origin)}) | [Contact](${canonicalUrl("/contact", origin)}) | [Terms & Privacy](${canonicalUrl("/terms", origin)})`,
      "",
    ].join("\n");
  } else if (normalized === "/contact") {
    md = [
      `# Contact ${LMS_SITE.lmsName}`,
      "",
      `- **Helpline / WhatsApp:** [${LMS_SITE.helpline}](${LMS_SITE.telHref})`,
      `- **Email:** [${LMS_SITE.email}](mailto:${LMS_SITE.email})`,
      `- **Address:** ${LMS_SITE.address}`,
      `- **Official Website:** ${LMS_SITE.website}`,
      `- **Digital Campus Portal:** ${LMS_SITE.portalUrl}`,
      "",
      `[Sign In](${canonicalUrl("/login", origin)}) | [Apply](${canonicalUrl("/apply", origin)}) | [About](${canonicalUrl("/about", origin)}) | [Terms & Privacy](${canonicalUrl("/terms", origin)})`,
      "",
    ].join("\n");
  } else if (normalized === "/terms") {
    md = [
      `# Terms of Use & Privacy Policy — ${LMS_SITE.lmsName}`,
      "",
      "## Enrollment & Fee Verification",
      "Batch video lectures and resources unlock once your fee payment (JazzCash, Easypaisa, or Bank Transfer) is confirmed by the administration.",
      "",
      "## Student Privacy & Data Protection",
      "Student names, contact details, quiz attempts, assignments, and payment proofs are stored solely to deliver educational services and issue official certificates.",
      "",
      "## Automated Access",
      "Public pages may be read under our Content-Signal policy declared in `/robots.txt`. Unauthorized access to authenticated course materials is prohibited.",
      "",
      `Questions? Email [${LMS_SITE.email}](mailto:${LMS_SITE.email}).`,
      "",
      `[Sign In](${canonicalUrl("/login", origin)}) | [About](${canonicalUrl("/about", origin)}) | [Contact](${canonicalUrl("/contact", origin)})`,
      "",
    ].join("\n");
  }

  return new Response(md, {
    status: 200,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      vary: "Accept",
      link: buildAgentLinkHeader(request, normalized),
      "cache-control": "public, max-age=300",
    },
  });
}
