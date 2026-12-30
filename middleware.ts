import { NextResponse, type NextRequest } from "next/server";
import { proxyDecision, redirectPathFor } from "@/lib/auth/proxy-access";
import { AuthUnavailableError, outageResponse } from "@/lib/auth/outage";
import { refreshSession } from "@/lib/supabase/middleware";
import { isDemoMode } from "@/lib/bdpm/demo-mode";

export async function middleware(request: NextRequest) {
  // Mode demo lokal: tanpa Supabase, tanpa auth guard. Default (demo mati) tidak berubah.
  if (isDemoMode()) return NextResponse.next();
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
  } catch (error) {
    if (error instanceof AuthUnavailableError) return outageResponse(pathname);
    const path = redirectPathFor(proxyDecision(pathname, null), pathname);
    return path ? NextResponse.redirect(new URL(path, request.url)) : NextResponse.next();
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
