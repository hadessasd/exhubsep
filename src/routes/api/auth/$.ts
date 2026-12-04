import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";

/** Better Auth catch-all: /api/auth/sign-in/email, /api/auth/get-session, … */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
});
