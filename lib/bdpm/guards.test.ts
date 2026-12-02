import { describe, expect, it } from "vitest";
import { writeBlock } from "./guards";
import type { Actor, StageContext } from "./types";

const actor = (userId: string, roles: Actor["roles"]): Actor => ({ userId, email: "", displayName: "", roles });
const bd = actor("bd-1", ["bd"]);
const pm = actor("pm-1", ["pm"]);
const atasan = actor("at-1", ["atasan"]);
const reader = actor("reader-1", []);
const idea = (currentStage: StageContext["currentStage"]): StageContext => ({
  id: "i",
  currentStage,
  status: currentStage === "selesai" ? "selesai" : currentStage === "tidak_dilanjutkan" ? "tidak_dilanjutkan" : "aktif",
  bdId: "bd-1",
  pmId: "pm-1",
  atasanId: "at-1",
});

describe("writeBlock", () => {
  it("allows the assigned writer inside the window", () => {
    expect(writeBlock("interviews", idea("saring"), bd)).toBeNull();
    expect(writeBlock("scqa", idea("keputusan"), bd)).toBeNull();
    expect(writeBlock("programDoc", idea("dokumen_kejelasan"), pm)).toBeNull();
    expect(writeBlock("ideaPatch", idea("pelaksanaan"), atasan)).toBeNull();
    expect(writeBlock("board", idea("penutupan"), pm)).toBeNull();
    expect(writeBlock("closing", idea("penutupan"), pm)).toBeNull();
    expect(writeBlock("signOff", idea("penutupan"), atasan)).toBeNull();
    expect(writeBlock("atasanDecision", idea("pemantauan"), atasan)).toBeNull();
  });

  it("returns read_only for terminal ideas before anything else", () => {
    expect(writeBlock("board", idea("selesai"), pm)).toEqual({ reason: "read_only" });
    expect(writeBlock("ideaPatch", idea("tidak_dilanjutkan"), reader)).toEqual({ reason: "read_only" });
  });

  it("returns forbidden without reason for wrong person or role-less reader", () => {
    expect(writeBlock("interviews", idea("wawancara"), pm)).toEqual({ reason: null });
    expect(writeBlock("interviews", idea("wawancara"), actor("bd-2", ["bd"]))).toEqual({ reason: null });
    expect(writeBlock("board", idea("pelaksanaan"), reader)).toEqual({ reason: null });
    expect(writeBlock("board", idea("pelaksanaan"), actor("pm-1", []))).toEqual({ reason: null });
  });

  it("returns stage_locked outside the window", () => {
    expect(writeBlock("interviews", idea("validasi_scqa"), bd)).toEqual({ reason: "stage_locked" });
    expect(writeBlock("board", idea("dokumen_kejelasan"), pm)).toEqual({ reason: "stage_locked" });
    expect(writeBlock("closing", idea("pemantauan"), pm)).toEqual({ reason: "stage_locked" });
  });
});
