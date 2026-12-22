/**
 * Mode demo lokal: HANYA aktif bila NEXT_PUBLIC_BDPM_DEMO=1.
 * Tanpa env itu, aplikasi berjalan persis seperti semula (Supabase asli).
 * Mode demo tidak menyentuh Supabase/database mana pun; datanya contoh
 * dan hanya tersimpan di browser lokal (localStorage).
 */
export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_BDPM_DEMO === "1";
}

export const DEMO_BANNER_TEXT = "Mode demo lokal — data contoh, bukan data asli";
export const DEMO_SESSION_NAME = "Demo Corporate Development";
