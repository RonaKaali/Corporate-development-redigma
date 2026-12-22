import type { Metadata } from "next";
import { ProjectsScreen } from "@/components/bdpm/projects-screen";

export const metadata: Metadata = {
  title: "Proyek",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ dihapus?: string }> }) {
  const { dihapus } = await searchParams;
  return <ProjectsScreen justDeleted={dihapus === "1"} />;
}
