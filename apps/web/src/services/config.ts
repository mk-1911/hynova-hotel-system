/** Runtime API configuration. Set VITE_API_BASE_URL to the backend origin (not /api/v1). */
export const API_BASE_URL = (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(
  /\/$/,
  "",
);
export const API_V1_PREFIX = "/api/v1";
// Demo data is opt-in. An unconfigured production build must never silently pretend to save data.
export const USE_MOCKS = import.meta.env["VITE_USE_MOCKS"] === "true";
