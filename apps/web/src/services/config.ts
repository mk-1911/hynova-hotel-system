/** Runtime API configuration. Set VITE_API_BASE_URL to the backend origin (not /api/v1). */
/**
 * Empty string (the default) means same-origin: requests go to /api/v1/... on the site's own host and
 * the Vercel rewrite in vercel.json forwards them to the backend. This keeps the session cookie
 * first-party, which browsers require (cross-site cookies are blocked by Safari, Brave, Firefox
 * strict mode and Chrome incognito). Set VITE_API_BASE_URL only for direct local development.
 */
export const API_BASE_URL: string = (
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? ""
).replace(/\/$/, "");
export const API_V1_PREFIX = "/api/v1";
// Demo data is opt-in. An unconfigured production build must never silently pretend to save data.
export const USE_MOCKS = import.meta.env["VITE_USE_MOCKS"] === "true";
