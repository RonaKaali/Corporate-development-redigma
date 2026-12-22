import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/bdpm/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Kembali dari login Google (akun yang sama dengan Super App).
 * Tukar kode jadi sesi, lalu pastikan akun terdaftar sebagai anggota bdpm.
 * Bukan anggota → sesi diakhiri dan kembali ke halaman login dengan pesan.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = url.origin;
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const toLogin = (error: string) => NextResponse.redirect(`${origin}/login?error=${error}`);

  if (!code) return toLogin("google-gagal");

  try {
    const supabase = await createServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    const userId = data?.user?.id;
    if (error || !userId) return toLogin("google-gagal");

    const { data: member } = await supabase
      .schema("bdpm")
      .from("members")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (!member) {
      await supabase.auth.signOut();
      return toLogin("bukan-anggota");
    }
    return NextResponse.redirect(`${origin}${next}`);
  } catch {
    return toLogin("google-gagal");
  }
}
