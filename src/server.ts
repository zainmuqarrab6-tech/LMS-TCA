import { createStartHandler, defaultStreamHandler } from "@tanstack/react-start/server";
import type { Register } from "@tanstack/react-router";

const fetchHandler = createStartHandler({
  handler: defaultStreamHandler,
});

export default {
  fetch: fetchHandler,
};

declare module "@tanstack/react-router" {
  interface Register {
    server: {
      requestContext?: Record<string, unknown>;
    };
  }
}
