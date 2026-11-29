import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: "Hotelix" },
      { name: "description", content: "Hotelix hotel management suite." },
      { property: "og:title", content: "Hotelix" },
      { property: "og:description", content: "Hotelix hotel management suite." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
