/** Navigasi aplikasi BD/PM. Aplikasi ini berdiri sendiri (bukan Super App). */
export const BDPM_NAV = [
  { href: "/bdpm/tugasku", label: "Tugasku" },
  { href: "/bdpm", label: "Dashboard" },
  { href: "/bdpm/proyek", label: "Proyek" },
  { href: "/bdpm/pipeline", label: "Pipeline" },
  { href: "/bdpm/kalender", label: "Kalender" },
  { href: "/bdpm/weekly", label: "Weekly" },
  { href: "/bdpm/tim", label: "Tim" },
  { href: "/bdpm/ide/baru", label: "Ide baru" },
] as const;

/** Halaman pertama setelah masuk. */
export const HOME_PATH = "/bdpm/tugasku";

export const SIGN_OUT_LABEL = "Keluar";
