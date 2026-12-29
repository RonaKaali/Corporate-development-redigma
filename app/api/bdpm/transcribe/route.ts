import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { BdpmHttpError, invalid, ok, withErrors } from "@/lib/bdpm/http";
import { WHISPER_MODEL, transcribeChunk, type RunWhisper } from "@/lib/bdpm/transcribe/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Satu potongan 28 detik sekitar 0,9 MB. */
const MAX_AUDIO_BYTES = 1_500_000;
const MAX_PROMPT = 500;

declare global {
  interface CloudflareEnv {
    AI?: { run(model: string, input: object): Promise<unknown> };
  }
}

const unavailable = (reason?: "limit" | "off") => new BdpmHttpError(503, reason ? { status: "unavailable", reason } : { status: "unavailable" });

function whisper(): RunWhisper {
  let ai: CloudflareEnv["AI"];
  try {
    ai = getCloudflareContext().env.AI;
  } catch {
    ai = undefined;
  }
  if (!ai) throw unavailable("off");
  const engine = ai;
  return async (input) => {
    try {
      return await engine.run(WHISPER_MODEL, input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      console.error("transcribe engine error", message.slice(0, 200));
      throw unavailable(/4006|daily free allocation|neurons/i.test(message) ? "limit" : undefined);
    }
  };
}

/** Suara satu potongan rapat → teks. Suaranya tidak disimpan di server. */
export const POST = withErrors(async (request) => {
  const { actor } = await requireBdpmActor();
  requireWriter(actor);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES + 10_000) throw invalid("audio", "terlalu besar");
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const prompt = form?.get("prompt");
  if (!(audio instanceof Blob) || audio.size === 0) throw invalid("audio", "wajib diisi");
  if (audio.size > MAX_AUDIO_BYTES) throw invalid("audio", "terlalu besar");
  const wav = await audio.arrayBuffer();
  if (Buffer.from(wav, 0, Math.min(4, wav.byteLength)).toString("latin1") !== "RIFF") throw invalid("audio", "harus WAV");
  const lines = await transcribeChunk(whisper(), wav, typeof prompt === "string" ? prompt.slice(0, MAX_PROMPT) : "");
  return ok({ lines });
});
