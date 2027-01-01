import { createRouter } from "@tanstack/react-router";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (err) => {
        // Signed out meanwhile, or the password was changed
        if (err.message === "UNAUTHORIZED" && typeof window !== "undefined") {
          window.location.assign("/login");
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 15 * 1000,
        retry: (count, err) => count < 1 && !/^(UNAUTHORIZED|FORBIDDEN|NOT_STARTED|PAYMENT_REQUIRED|FEE_DUE)$/.test(err.message),
      },
    },
  });

  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultErrorComponent: () => <Message title="Something went wrong" text="Please load the page again." />,
    defaultNotFoundComponent: () => <Message title="Page not found" text="This page does not exist." />,
  });
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center p-6 text-center">
      <div className="space-y-3">
        <h1 className="font-display text-2xl font-bold text-academy-navy">{title}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
        <a
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl bg-academy-navy px-5 text-sm font-semibold text-white"
        >
          Go to the start page
        </a>
      </div>
    </div>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
