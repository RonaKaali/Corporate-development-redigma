import type { Metadata } from "next";
import { PersonScreen } from "@/components/bdpm/team-screen";

export const metadata: Metadata = {
  title: "Data anggota tim",
};

export default async function Page({ params }: { params: Promise<{ nama: string }> }) {
  const { nama } = await params;
  let name = nama;
  try {
    name = decodeURIComponent(nama);
  } catch {
    // alamat rusak: pakai apa adanya
  }
  return <PersonScreen name={name.slice(0, 80)} />;
}
