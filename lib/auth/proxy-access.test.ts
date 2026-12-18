import { describe, expect, it } from "vitest";
import { proxyDecision, redirectPathFor } from "./proxy-access";

describe("proxyDecision", () => {
  it("lets API routes through (they answer 401 themselves)", () => {
    expect(proxyDecision("/api/bdpm/me", null)).toBe("next");
  });

  it("lets the login page through with or without a session", () => {
    expect(proxyDecision("/login", null)).toBe("next");
    expect(proxyDecision("/login", "u1")).toBe("next");
  });

  it("sends signed-out page requests to login and keeps signed-in ones", () => {
    expect(proxyDecision("/", null)).toBe("login");
    expect(proxyDecision("/bdpm/ide/123", null)).toBe("login");
    expect(proxyDecision("/bdpm/ide/123", "u1")).toBe("next");
  });

  it("builds the login redirect with a safe next path", () => {
    expect(redirectPathFor("next", "/x")).toBeNull();
    expect(redirectPathFor("login", "/bdpm/ide/123")).toBe("/login?next=%2Fbdpm%2Fide%2F123");
    expect(redirectPathFor("login", "/")).toBe("/login");
  });
});
