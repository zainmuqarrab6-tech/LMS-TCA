import { createFileRoute, redirect } from "@tanstack/react-router";
import { getCurrentUserFn } from "@/lib/auth-fns";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const user = await getCurrentUserFn();
    if (user) {
      throw redirect({ to: "/dashboard" });
    }
    throw redirect({ to: "/login" });
  },
  component: () => null,
});
