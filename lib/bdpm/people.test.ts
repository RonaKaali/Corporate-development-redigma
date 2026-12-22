import { describe, expect, it } from "vitest";
import { findMember, memberAliases, memberShortName, personHref, personProfile, teamList } from "./people";
import { emptyWorkplan } from "./workplan";
import type { IdeaSummary, Member } from "./types";

const TODAY = "2026-12-22";
const rona: Member = { userId: "u-rona", email: "ronafatahilah@gmail.com", displayName: "Hilal (Rona Fatahilah)", roles: ["atasan", "bd", "pm"] };
const mojo: Member = { userId: "u-mojo", email: "dedyagus888@gmail.com", displayName: "Mojo (Dedy Agus)", roles: ["bd", "pm"] };
const riski: Member = { userId: "u-riski", email: "riskisetiadi4826@gmail.com", displayName: "Riski Setiadi", roles: ["pm"] };
const members = [rona, mojo, riski];

function idea(over: Partial<IdeaSummary>): IdeaSummary {
  return {
    id: "x", title: "X", proposerName: "P", currentStage: "pelaksanaan", status: "aktif",
    bdId: "u-rona", pmId: null, atasanId: "u-rona", rag: null, updatedAt: "2026-12-01", createdAt: "2026-12-01",
    workplan: emptyWorkplan(), ...over,
  };
}

describe("data per orang", () => {
  it("nama panggilan cocok ke akun (kata pertama, isi kurung, email)", () => {
    expect(memberAliases(rona)).toEqual(expect.arrayContaining(["hilal", "rona", "rona fatahilah", "ronafatahilah"]));
    expect(findMember("Hilal", members)?.userId).toBe("u-rona");
    expect(findMember("dedy", members)?.userId).toBe("u-mojo");
    expect(findMember("riski", members)?.userId).toBe("u-riski");
    expect(findMember("Rifqi", members)).toBeNull();
    expect(memberShortName(rona)).toBe("Hilal");
    expect(personHref("Hilal & Mojo")).toBe("/bdpm/tim/Hilal%20%26%20Mojo");
  });

  it("daftar tim: anggota + PIC tanpa akun, PIC bersama dihitung ke dua orang", () => {
    const ideas = [
      idea({ id: "a", picName: "Hilal & Mojo", progressPct: 80 }),
      idea({ id: "b", picName: "Mojo", onHold: true }),
      idea({ id: "c", picName: "Rifqi", status: "selesai", currentStage: "selesai" }),
    ];
    const list = teamList(ideas, members, TODAY);
    const byName = Object.fromEntries(list.map((p) => [p.name, p]));
    expect(Object.keys(byName).sort()).toEqual(["Hilal", "Mojo", "Rifqi", "Riski"]);
    expect(byName.Mojo.stats).toMatchObject({ running: 1, hold: 1 });
    expect(byName.Hilal.stats).toMatchObject({ running: 1, avgProgress: 80 });
    expect(byName.Rifqi.member).toBeNull();
    expect(byName.Rifqi.stats.done).toBe(1);
    expect(list[0].name).toBe("Mojo");
  });

  it("profil: proyek PIC, peran akun, dan riwayat terbaru di atas", () => {
    const ideas = [
      idea({
        id: "a", title: "UNISA", picName: "Hilal & Mojo",
        workplan: {
          ...emptyWorkplan(),
          updates: [{ id: "u1", on: "2026-12-16", note: "demo selesai", by: "Hilal" }, { id: "u2", on: "2026-12-18", note: "x", by: "Mojo" }],
          steps: [{ id: "s", title: "Bangun aplikasi", done: true, doneOn: "2026-12-10" }],
        },
      }),
      idea({ id: "b", title: "Pondok", picName: "Riski", pmId: "u-riski" }),
      idea({
        id: "c", title: "Motion", picName: "Mojo",
        workplan: { ...emptyWorkplan(), decisions: [{ id: "d", on: "2026-12-17", decision: "hold", note: "fokus UNISA", by: "Hilal" }] },
      }),
    ];
    const p = personProfile("hilal", ideas, members, TODAY);
    expect(p.name).toBe("Hilal");
    expect(p.member?.userId).toBe("u-rona");
    expect(p.picIdeas.map((i) => i.id)).toEqual(["a"]);
    expect(p.accountIdeas.map((r) => [r.idea.id, r.roles])).toEqual([["b", ["bd", "atasan"]], ["c", ["bd", "atasan"]]]);
    expect(p.history.map((h) => [h.on, h.kind])).toEqual([
      ["2026-12-17", "keputusan"],
      ["2026-12-16", "update"],
      ["2026-12-10", "langkah"],
    ]);
  });

  it("nama tanpa akun tetap punya profil", () => {
    const p = personProfile("Rifqi", [idea({ id: "z", picName: "Rifqi" })], members, TODAY);
    expect(p.member).toBeNull();
    expect(p.picIdeas).toHaveLength(1);
    expect(p.accountIdeas).toEqual([]);
  });
});
