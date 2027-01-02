import { useEffect } from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { LMS_SITE, jsonLdScriptContent } from "@/lib/site-meta";
import { registerLmsWebMcpTools, webMcpInlineScript } from "@/lib/webmcp";
import appCss from "../styles.css?url";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "The Century Academy — Learning Management System" },
      { name: "description", content: LMS_SITE.description },
      { property: "og:title", content: LMS_SITE.lmsName },
      { property: "og:description", content: LMS_SITE.description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#0b2545" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png?v=2" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=2" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  component: RootLayout,
});

function RootLayout() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    registerLmsWebMcpTools();
  }, []);
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScriptContent() }}
          suppressHydrationWarning
        />
        <script
          dangerouslySetInnerHTML={{ __html: webMcpInlineScript() }}
          suppressHydrationWarning
        />
      </head>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <QueryClientProvider client={queryClient}>
          <Outlet />
          <Toaster richColors position="top-center" />
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
