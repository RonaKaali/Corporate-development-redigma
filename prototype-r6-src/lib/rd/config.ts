/**
 * R&D Tracker prototype r6: central defaults (empty start; flow from r5, cut r6 2026-12-02).
 * One constant per decision. Change it, rebuild, done. See README.md.
 */
import type { PrdStatus, ProjectType, Role } from "./types";

export const APP_NAME = "R&D Tracker";

/** "manual": PRD status is its own field, set by hand (confirmed r3). */
export const PRD_STATUS_MODE: "manual" | "mapped" = "manual";

/**
 * Arrow 4 Pemantauan (Riski NOT yet confirmed).
 * true  = the project is in Pemantauan as soon as the LAST phase (default: Evaluasi) is active,
 *         and also when every phase is done but the project is not closed yet.
 * false = Pemantauan only when every phase is done but the project is not closed; the last phase stays in Eksekusi.
 */
export const PEMANTAUAN_STARTS_AT_LAST_PHASE = true;

/** Who acts at each step. Prototype "Semua peran" can do everything. */
export const IDEA_ROLES: Role[] = ["bd", "pm", "atasan", "anggota"]; // 1 Ide masuk: anyone can submit
export const INTERVIEW_ROLE: Role = "bd"; // 2 Wawancara
export const APPROVER_ROLE: Role = "atasan"; // 3 ACC ke Brainstorm, 5 ACC + pilih PIC PM
export const BRAINSTORM_ROLE: Role = "bd"; // 4 Brainstorm SCQA
export const IDENTITAS_ROLE: Role = "bd"; // 5 PIC BD fills Identitas Proyek
export const TASK_ROLE: Role = "pm"; // 6 Perencanaan task list, start Pelaksanaan

/** Closing (confirmed r3): one button, PM or BD, no atasan sign-off. */
export const CLOSING_ROLES: Role[] = ["pm", "bd"];
export const CLOSING_REQUIRES_ALL_PHASES = true;
export const CLOSING_CHECKLIST = true;

/** "list": pipeline = project list with stage filter (no kanban). */
export const PIPELINE_VIEW = "list" as const;
export const DAILY_UPDATES = true;
export const WEEKLY_SUMMARY = true;
export const ARCHIVE_ONLY_TERMINAL = true;

/** "Ide masuk: N" on arrow 1 = every idea ever submitted (all projects incl. no-go, ditunda, closed, archived). Confirmed by IT Leader. */
export const IDE_MASUK_COUNTS_ALL = true;

/** Identitas Proyek "Jenis proyek" (ref form-identitas-proyek.png). Also used as the list "Kategori". */
export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  alat_internal: "Alat internal",
  sistem_proses: "Sistem atau proses",
  produk_jualan: "Produk jualan",
};
export const UNSET_CATEGORY = "Belum ditentukan";
export const CATEGORIES = [...Object.values(PROJECT_TYPE_LABELS), UNSET_CATEGORY] as const;

/** Downloadable templates (static files in public/templates, built by scripts/make_templates.py). */
export const TEMPLATE_SCQA_URL = "/templates/template-brainstorm-scqa.docx";
export const TEMPLATE_IDENTITAS_URL = "/templates/template-identitas-proyek.docx";
export const UPLOAD_ACCEPT = ".docx,.doc,.pdf";

/** Phase template, applied when step 6 -> 7 (Mulai pelaksanaan). Days are offsets from that day. */
export const PHASE_TEMPLATE: { title: string; days: number; deliverables: string[] }[] = [
  { title: "Riset", days: 14, deliverables: ["Ringkasan riset pengguna", "Analisis pesaing"] },
  { title: "Pengerjaan", days: 45, deliverables: ["Prototipe atau materi siap uji", "Uji coba internal"] },
  { title: "Evaluasi", days: 60, deliverables: ["Laporan hasil uji", "Rekomendasi lanjut atau tidak"] },
];

export const PRD_STATUS_ORDER: PrdStatus[] = ["ide", "riset", "prototipe", "testing", "selesai", "ditunda"];

export const LIMITS = { title: 120, summary: 2000, update: 1000, note: 1000, longText: 4000, workflowRows: 12 } as const;

export const STORAGE_KEY = "rd-tracker-proto-r6";
/** Leftover key from r5. Read is ignored; removed on first r6 init. */
export const PREVIOUS_STORAGE_KEY = "rd-tracker-proto-r5";
