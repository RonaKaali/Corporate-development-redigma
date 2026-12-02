/** Navigasi aplikasi BD/PM: hanya tiga tujuan + Keluar. Aplikasi ini berdiri sendiri (bukan Super App). */
export const BDPM_NAV = [
  { href: "/bdpm", label: "Dasbor" },
  { href: "/bdpm/pipeline", label: "Pipeline" },
  { href: "/bdpm/ide/baru", label: "Ide baru" },
] as const;

export const SIGN_OUT_LABEL = "Keluar";
