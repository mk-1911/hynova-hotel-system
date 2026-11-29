import { API_BASE_URL, API_V1_PREFIX } from "./config";

/** Endpoints where a 401 means "wrong credentials", not "session expired". */
const UNAUTHENTICATED_PATHS = [
  "/auth/login",
  "/auth/verify-otp",
  "/auth/register",
  "/password-reset",
  "/auth/me",
];

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public payload?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function endpoint(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const versioned =
    normalized.startsWith(`${API_V1_PREFIX}/`) || normalized === API_V1_PREFIX
      ? normalized
      : `${API_V1_PREFIX}${normalized}`;
  return `${API_BASE_URL ?? ""}${versioned}`;
}

export async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (!isFormData && init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(endpoint(path), {
    ...init,
    headers,
    credentials: "include",
    // Do not use browser localStorage bearer tokens. Hotelix authentication is cookie-based.
  });
  if (
    response.status === 401 &&
    typeof window !== "undefined" &&
    !UNAUTHENTICATED_PATHS.some((prefix) => path.startsWith(prefix))
  ) {
    window.dispatchEvent(new CustomEvent("hotelix:session-expired"));
  }
  if (!response.ok) {
    let payload: unknown;
    let message = response.statusText || `Request failed (${response.status})`;
    try {
      payload = await response.json();
      const detail = (payload as { detail?: unknown })?.detail;
      if (typeof detail === "string") message = detail;
      else if (detail && typeof detail === "object" && "message" in detail) {
        message = String((detail as { message: unknown }).message);
      }
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, message, payload);
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return undefined as T;
  return (await response.json()) as T;
}

export const delay = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));
