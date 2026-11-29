import { describe, expect, it } from "vitest";

import { ApiError, buildQuery, errorMessage, isApiError } from "@/services/http";

describe("buildQuery", () => {
  it("drops null, undefined and empty strings", () => {
    expect(buildQuery({ a: null, b: undefined, c: "", d: "x" })).toBe("?d=x");
  });

  it("trims strings and serializes booleans and numbers", () => {
    expect(buildQuery({ q: "  hello  ", active: true, limit: 5 })).toBe("?q=hello&active=true&limit=5");
  });

  it("returns an empty string when nothing remains", () => {
    expect(buildQuery({ a: null, b: "" })).toBe("");
  });
});

describe("errorMessage", () => {
  it("returns the ApiError message", () => {
    expect(errorMessage(new ApiError(400, "bad request"), "fallback")).toBe("bad request");
  });

  it("falls back for non-Error values", () => {
    expect(errorMessage(42, "fallback")).toBe("fallback");
  });

  it("uses the Error message when present", () => {
    expect(errorMessage(new Error("boom"), "fallback")).toBe("boom");
  });
});

describe("isApiError", () => {
  it("narrows ApiError instances", () => {
    expect(isApiError(new ApiError(404, "missing"))).toBe(true);
    expect(isApiError(new Error("plain"))).toBe(false);
  });
});
