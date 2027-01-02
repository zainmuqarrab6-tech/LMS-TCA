import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildAgentLinkHeader,
  handlePublicMcpRequest,
  llmsTxtResponse,
  markdownPageResponse,
  mcpServerCardResponse,
  robotsTxtResponse,
  sitemapXmlResponse,
  wantsMarkdown,
} from "../src/lib/server/agent-readiness.ts";
import { buildLmsJsonLd, canonicalUrl } from "../src/lib/site-meta.ts";
import { webMcpInlineScript } from "../src/lib/webmcp.ts";

const ORIGIN = "https://lms.thecenturyacademy.com";

test("robots.txt declares Content-Signal and Sitemap", async () => {
  const res = robotsTxtResponse(new Request(`${ORIGIN}/robots.txt`));
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /Content-Signal: search=yes, ai-input=yes, ai-train=no/);
  assert.match(text, new RegExp(`Sitemap: ${ORIGIN}/sitemap\\.xml`));
});

test("sitemap.xml lists all public LMS pages", async () => {
  const res = sitemapXmlResponse(new Request(`${ORIGIN}/sitemap.xml`));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /application\/xml/);
  const xml = await res.text();
  for (const p of ["/", "/login", "/apply", "/about", "/contact", "/terms"]) {
    assert.ok(xml.includes(`<loc>${ORIGIN}${p}</loc>`), `Missing ${p}`);
  }
});

test("llms.txt and MCP server card are valid", async () => {
  const llms = await llmsTxtResponse(new Request(`${ORIGIN}/llms.txt`)).text();
  assert.ok(llms.includes("The Century Academy LMS"));
  assert.ok(llms.includes(`${ORIGIN}/.well-known/mcp/server-card.json`));

  const cardRes = mcpServerCardResponse(new Request(`${ORIGIN}/.well-known/mcp/server-card.json`));
  assert.equal(cardRes.status, 200);
  const card = await cardRes.json();
  assert.equal(card.name, "tca-lms-mcp");
  assert.ok(card.version);
  assert.equal(card.endpoint, `${ORIGIN}/api/mcp`);
});

test("MCP JSON-RPC endpoint handles initialize and tools/call", async () => {
  const call = async (body) => {
    const res = await handlePublicMcpRequest(
      new Request(`${ORIGIN}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    assert.equal(res.status, 200);
    return res.json();
  };
  const init = await call({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(init.result.protocolVersion, "2025-06-18");
  const info = await call({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "get_lms_info" },
  });
  assert.equal(info.result.structuredContent.email, "info@thecenturyacademy.com");
});

test("Markdown negotiation and Link headers work", async () => {
  assert.equal(
    wantsMarkdown(new Request(`${ORIGIN}/`, { headers: { accept: "text/markdown" } })),
    true,
  );
  assert.equal(
    wantsMarkdown(new Request(`${ORIGIN}/`, { headers: { accept: "text/html,*/*;q=0.8" } })),
    false,
  );
  const res = markdownPageResponse(
    new Request(`${ORIGIN}/`, { headers: { accept: "text/markdown" } }),
    "/",
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /text\/markdown/);
  assert.ok(buildAgentLinkHeader(new Request(`${ORIGIN}/`), "/").includes('rel="describedby"'));
  const md = await res.text();
  assert.ok(md.includes("tel:+923138272600"));
  assert.ok(md.includes("mailto:info@thecenturyacademy.com"));
  assert.ok(md.includes(`${ORIGIN}/about`));
});

test("JSON-LD covers Organization, LocalBusiness, WebSite, Course, WebApplication, sameAs", () => {
  const ld = buildLmsJsonLd(ORIGIN);
  assert.equal(ld["@context"], "https://schema.org");
  const graph = ld["@graph"];
  assert.ok(graph.length >= 5);
  const org = graph.find((n) => Array.isArray(n["@type"]) && n["@type"].includes("LocalBusiness"));
  assert.ok(org);
  assert.ok(org.sameAs.includes("https://thecenturyacademy.com"));
  assert.ok(graph.some((n) => n["@type"] === "Course"));
  assert.ok(graph.some((n) => n["@type"] === "WebSite"));
  assert.ok(graph.some((n) => n["@type"] === "WebApplication"));
  assert.equal(canonicalUrl("/about"), `${ORIGIN}/about`);
  assert.ok(webMcpInlineScript().includes("navigator.modelContext"));
});
