import { STAGES } from "./types";
import type {
  AllowedAction,
  Decision,
  IdeaStatus,
  ProjectKind,
  ProjectPriority,
  RagColor,
  Role,
  Stage,
} from "./types";

export const STAGE_LABELS: Record<Stage, string> = {
  wawancara: "Wawancara",
  saring: "Saring",
  validasi_scqa: "Validasi SCQA",
  keputusan: "Keputusan",
  dokumen_kejelasan: "Dokumen Kejelasan",
  perencanaan: "Perencanaan",
  pelaksanaan: "Pelaksanaan",
  pemantauan: "Pemantauan",
  penutupan: "Penutupan",
  selesai: "Selesai",
  tidak_dilanjutkan: "Tidak Dilanjutkan",
};

export const BOARD_STAGES: readonly Stage[] = STAGES.slice(0, 9);

export const STAGE_GATE: Partial<Record<Stage, "T1" | "T2" | "T3" | "T4">> = {
  wawancara: "T1",
  saring: "T2",
  keputusan: "T3",
  dokumen_kejelasan: "T4",
};

export const DECISION_LABELS: Record<Decision, string> = {
  go: "Lanjut",
  no_go: "Tolak",
  escalate: "Eskalasi ke atasan",
  return: "Kembalikan",
  close: "Tutup",
};

export const ROLE_LABELS: Record<Role, string> = {
  bd: "BD",
  pm: "PM",
  atasan: "Atasan",
};

export const STATUS_LABELS: Record<IdeaStatus, string> = {
  aktif: "Aktif",
  tidak_dilanjutkan: "Tidak dilanjutkan",
  selesai: "Selesai",
};

export const RAG_LABELS: Record<RagColor, string> = {
  hijau: "Hijau",
  kuning: "Kuning",
  merah: "Merah",
};

export const PROJECT_KIND_LABELS: Record<ProjectKind, string> = {
  produk_jualan: "Produk jualan",
  alat_internal: "Alat internal",
  sistem: "Sistem",
  sop: "SOP",
};

export const PRIORITY_LABELS: Record<ProjectPriority, string> = {
  tinggi: "Tinggi",
  sedang: "Sedang",
  rendah: "Rendah",
};

export const FIELD_LABELS: Record<string, string> = {
  "scqa.situation": "SCQA: Situasi",
  "scqa.complication": "SCQA: Komplikasi",
  "scqa.question": "SCQA: Pertanyaan",
  "scqa.answer": "SCQA: Jawaban",
  "program_doc.problem": "Masalah",
  "program_doc.goal": "Tujuan",
  "program_doc.target_metrics": "Target angka",
  "program_doc.scope_in": "Ruang lingkup masuk",
  "program_doc.scope_out": "Ruang lingkup keluar",
  "program_doc.cost_estimate_rp": "Estimasi biaya",
  "program_doc.benefit_estimate": "Estimasi manfaat",
  "program_doc.big_plan_flow": "Alur rencana besar",
  "program_doc.big_plan_milestones": "Tonggak rencana besar",
  "program_doc.big_plan_budget_rp": "Anggaran rencana besar",
  "idea.pm_id": "PM ditunjuk",
  "closing.handover_notes": "Catatan serah terima",
  "closing.final_test_result": "Hasil pengujian akhir",
  "closing.target_vs_actual": "Target dibanding aktual",
  "closing.lessons": "Pelajaran",
  "closing.mentoring_plan": "Rencana mentoring",
  "closing.mentoring_pic_id": "PIC mentoring",
  "closing.prepared_by": "Penyusun penutupan",
  "closing.signed_off_by": "Tanda tangan atasan",
  "handover.used_by_user": "Sudah dipakai user penerima",
  "handover.maintenance_to_data_it": "Maintenance diserahkan ke Data IT",
};

export function stageTitle(stage: Stage): string {
  const gate = STAGE_GATE[stage];
  return gate ? `${STAGE_LABELS[stage]} (${gate})` : STAGE_LABELS[stage];
}

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

export function actionLabel(action: AllowedAction): string {
  if (action.decision === "no_go") return "Tolak (Tidak Dilanjutkan)";
  if (action.decision === "escalate") return "Eskalasi ke atasan";
  if (action.decision === "return") return `Kembalikan ke ${STAGE_LABELS[action.toStage]}`;
  if (action.decision === "close")
    return action.toStage === "selesai" ? "Tutup proyek" : `Tutup ke ${STAGE_LABELS[action.toStage]}`;
  return `Lanjut ke ${STAGE_LABELS[action.toStage]}`;
}
