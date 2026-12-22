export type ProxyDecision = "next" | "login";

const PUBLIC_PREFIXES = ["/api/", "/login", "/auth/"];

export function proxyDecision(pathname: string, userId: string | null): ProxyDecision {
  if (PUBLIC_PREFIXES.some((prefix) => pathname === prefix.replace(/\/$/, "") || pathname.startsWith(prefix))) {
    return "next";
  }
  return userId ? "next" : "login";
}

export function redirectPathFor(decision: ProxyDecision, pathname: string): string | null {
  if (decision === "next") return null;
  if (pathname === "/" || !pathname.startsWith("/") || pathname.startsWith("//")) return "/login";
  return `/login?next=${encodeURIComponent(pathname)}`;
}
