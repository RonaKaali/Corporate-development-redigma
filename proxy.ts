import { NextResponse, type NextRequest } from "next/server";
import { proxyDecision, redirectPathFor } from "@/lib/auth/proxy-access";
import { refreshSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  try {
    const { response, userId } = await refreshSession(request);
    const path = redirectPathFor(proxyDecision(pathname, userId), pathname);
    if (!path) return response;
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => {
      redirect.cookies.set(cookie);
    });
    return redirect;
  } catch {
    const path = redirectPathFor(proxyDecision(pathname, null), pathname);
    return path ? NextResponse.redirect(new URL(path, request.url)) : NextResponse.next();
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
