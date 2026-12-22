import { redirect } from "next/navigation";

/** Alamat lama (/bdpm/ide/<id>) dipindah ke menu Proyek. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/bdpm/proyek/${encodeURIComponent(id)}`);
}
