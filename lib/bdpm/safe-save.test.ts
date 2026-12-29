import { describe, expect, it } from "vitest";
import { createDemoApi } from "./demo-api";
import { SECTION_CHANGED, changedFields, meetingsWith, saveIdeaSafely } from "./safe-save";
import { isOk } from "./api";
import type { BdpmApi } from "./api";
import type { WorkplanMeeting } from "./types";
import { normalizeWorkplan } from "./workplan";

const ID = "demo-threads";
const memory = () => {
  const box = new Map<string, string>();
  return { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
};
const wpOf = async (api: BdpmApi) => {
  const res = await api.getIdea(ID);
  if (!isOk(res)) throw new Error("ide tidak ada");
  return normalizeWorkplan(res.idea.workplan);
};
const addUpdate = (api: BdpmApi, id: string) =>
  saveIdeaSafely(api, ID, (idea) => {
    const wp = normalizeWorkplan(idea.workplan);
    return { workplan: { ...wp, updates: [...wp.updates, { id, on: "2026-12-29", note: id, by: "x" }] } };
  });

describe("simpan aman", () => {
  it("dua orang mencatat bersamaan: dua-duanya tersimpan", async () => {
    const api = createDemoApi(memory());
    // Orang kedua menyimpan tepat di antara baca dan simpan milik orang pertama.
    let cut = false;
    const slow: BdpmApi = {
      ...api,
      async updateIdea(id, input) {
        if (!cut) {
          cut = true;
          await new Promise((r) => setTimeout(r, 3));
          await addUpdate(api, "orang-kedua");
        }
        return api.updateIdea(id, input);
      },
    };
    expect((await addUpdate(slow, "orang-pertama")).status).toBe("ok");
    expect((await wpOf(api)).updates.map((u) => u.id)).toEqual(["orang-kedua", "orang-pertama"]);
  });

  it("isian yang sama sudah diubah orang lain: ditolak dengan pesan jelas, tidak menimpa", async () => {
    const res = await saveIdeaSafely(createDemoApi(memory()), ID, () => null);
    expect(res).toEqual({ status: "conflict", detail: SECTION_CHANGED });
  });

  it("changedFields hanya mengirim yang diubah, dan null bila orang lain mengubah isian yang sama", () => {
    const opened = { title: "A", picName: "Mojo" };
    expect(changedFields(opened, { title: "B", picName: "Mojo" }, { title: "A", picName: "Riski" })).toEqual({ title: "B" });
    expect(changedFields(opened, { title: "B", picName: "Mojo" }, { title: "C", picName: "Mojo" })).toBeNull();
    expect(changedFields(opened, opened, { title: "C", picName: "Mojo" })).toEqual({});
  });

  it("ubah notulensi menolak bila notulensi itu sudah diubah atau dihapus orang lain", () => {
    const m = (notes: string): WorkplanMeeting => ({ id: "m1", on: "2026-12-24", title: "", participants: "", notes, followUp: "", nextOn: null, by: "" });
    expect(meetingsWith([m("a")], m("a"), m("b"))).toEqual([m("b")]);
    expect(meetingsWith([m("lain")], m("a"), m("b"))).toBeNull();
    expect(meetingsWith([], m("a"), m("b"))).toBeNull();
  });
});
