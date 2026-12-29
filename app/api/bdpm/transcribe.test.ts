import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiAuthError } from "@/lib/auth/require-api-session";
import { encodeWav } from "@/lib/bdpm/transcribe/audio";
import { params, pmActor, reader } from "@/lib/bdpm/testing/route-helpers";

const requireBdpmActor = vi.hoisted(() => vi.fn());
const getCloudflareContext = vi.hoisted(() => vi.fn());
vi.mock("@/lib/bdpm/actor", async () => {
  const actual = await vi.importActual<typeof import("@/lib/bdpm/actor")>("@/lib/bdpm/actor");
  return { ...actual, requireBdpmActor };
});
vi.mock("@/lib/bdpm/repository", () => ({}));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext }));

const TEXT = "Selamat siang teman-teman, kita mulai rapat hari ini.";
const run = vi.fn();
const wav = () => encodeWav(new Float32Array(1600).fill(0.1));

async function post(audio: Blob | null) {
  const body = new FormData();
  if (audio) body.set("audio", audio);
  body.set("prompt", "Mojo");
  const { POST } = await import("./transcribe/route");
  const res = await POST(new Request("http://localhost/api/bdpm/transcribe", { method: "POST", body }), params({}));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  vi.resetAllMocks();
  requireBdpmActor.mockResolvedValue({ actor: pmActor, db: {} });
  getCloudflareContext.mockReturnValue({ env: { AI: { run } } });
  run.mockResolvedValue({ segments: [{ start: 0.5, text: ` ${TEXT}` }] });
});

describe("POST /transcribe", () => {
  it("mengembalikan teks berwaktu", async () => {
    expect(await post(wav())).toEqual({ status: 200, body: { status: "ok", lines: [{ start: 0.5, text: TEXT }] } });
  });

  it("hanya untuk anggota yang boleh menulis, dan mesin tidak ikut terpanggil", async () => {
    requireBdpmActor.mockRejectedValueOnce(new ApiAuthError());
    expect((await post(wav())).status).toBe(401);
    requireBdpmActor.mockResolvedValueOnce({ actor: reader, db: {} });
    expect((await post(wav())).status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });

  it("menolak yang kosong, bukan WAV, atau kebesaran", async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post(new Blob(["halo"]))).status).toBe(400);
    expect((await post(new Blob([new Uint8Array(1_600_000)]))).status).toBe(400);
  });

  it("membedakan jatah habis, gangguan sementara, dan mesin belum dipasang", async () => {
    run.mockRejectedValueOnce(new Error("4006: you have used up your daily free allocation of 10,000 neurons"));
    expect(await post(wav())).toEqual({ status: 503, body: { status: "unavailable", reason: "limit" } });
    run.mockRejectedValueOnce(new Error("3040: Capacity temporarily exceeded"));
    expect(await post(wav())).toEqual({ status: 503, body: { status: "unavailable" } });
    getCloudflareContext.mockImplementation(() => {
      throw new Error("no context");
    });
    expect(await post(wav())).toEqual({ status: 503, body: { status: "unavailable", reason: "off" } });
  });
});
