import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { listMyWork } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tugas eksekusi atas nama pengguna dan perubahan lingkup yang menunggu disetujui (halaman Tugasku). */
export const GET = withErrors(async () => {
  const { actor, db } = await requireBdpmActor();
  return ok(await listMyWork(db, actor));
});
