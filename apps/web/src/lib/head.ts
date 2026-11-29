export const pageHead = (title: string, description: string) => () => ({
  meta: [
    { title: `${title} · Hotelix` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} · Hotelix` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
