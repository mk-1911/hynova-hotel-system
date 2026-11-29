import { API_BASE_URL, API_V1_PREFIX } from "./config";

/**
 * A failed API call. `status` is the HTTP status, or 0 when the request never
 * reached the server (offline, DNS failure, CORS preflight rejection).
 */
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

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isUnauthorized(error: unknown): boolean {
  return isApiError(error) && error.status === 401;
}

export function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

export function isNotFound(error: unknown): boolean {
  return isApiError(error) && error.status === 404;
}

export function isConflict(error: unknown): boolean {
  return isApiError(error) && error.status === 409;
}

export function isValidationError(error: unknown): boolean {
  return isApiError(error) && error.status === 422;
}

export function isRateLimited(error: unknown): boolean {
  return isApiError(error) && error.status === 429;
}

export function isServerError(error: unknown): boolean {
  return isApiError(error) && error.status >= 500;
}

/**
 * Fired when an authenticated request is rejected because the session cookie is
 * no longer valid. Credential submissions are excluded: a wrong password or a
 * wrong OTP is also a 401 but must never tear down an existing session.
 */
export const UNAUTHORIZED_EVENT = "hotelix:unauthorized";

function notifyUnauthorized(status: number, method: string) {
  if (status !== 401) return;
  if (method.toUpperCase() === "POST") return;
  if (typeof window === "undefined") return;

  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
}

/** A value that can appear in a query string. `null`/`undefined`/"" are dropped. */
export type QueryValue = string | number | boolean | null | undefined;

/**
 * Builds a query string from a params object, skipping empty values. Returns
 * "" when nothing remains, so it can be concatenated safely.
 */
export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;

    const text = typeof value === "string" ? value.trim() : String(value);

    if (text === "") continue;

    search.set(key, text);
  }

  const query = search.toString();

  return query ? `?${query}` : "";
}

/**
 * Extracts a human-readable message from a FastAPI error body. FastAPI returns
 * `detail` as a string, as a validation-error array, or occasionally as an
 * object with a `message` field.
 */
function extractMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;

  const detail = (payload as { detail?: unknown }).detail;

  if (typeof detail === "string" && detail.trim()) return detail;

  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const message = (item as { msg?: unknown }).msg;
          if (typeof message === "string" && message.trim()) return message;
        }
        return null;
      })
      .filter((part): part is string => Boolean(part));

    if (parts.length) return parts.join(" ");
  }

  if (detail && typeof detail === "object" && "message" in detail) {
    const message = (detail as { message: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }

  return fallback;
}

/** The message to show a user for any thrown value. */
export function errorMessage(error: unknown, fallback: string): string {
  if (isApiError(error)) return error.message || fallback;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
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
  if (!API_BASE_URL) {
    throw new ApiError(
      0,
      "Backend URL is not configured. Set VITE_API_BASE_URL in your frontend environment.",
    );
  }

  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers = new Headers(init.headers);

  if (!isFormData && init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(endpoint(path), {
      ...init,
      headers,
      credentials: "include",
      // Do not use browser localStorage bearer tokens. Hotelix authentication is cookie-based.
    });
  } catch (cause) {
    throw new ApiError(
      0,
      "Unable to reach the server. Check your connection and try again.",
      cause,
    );
  }

  if (!response.ok) {
    let payload: unknown;
    let message = response.statusText || `Request failed (${response.status})`;

    try {
      payload = await response.json();
      message = extractMessage(payload, message);
    } catch {
      /* non-JSON error body */
    }

    notifyUnauthorized(response.status, init.method ?? "GET");

    throw new ApiError(response.status, message, payload);
  }

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) return undefined as T;

  return (await response.json()) as T;
}

export const delay = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));
