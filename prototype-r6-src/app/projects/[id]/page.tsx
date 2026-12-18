import type { Metadata } from "next";
import { ProjectDetailScreen } from "@/components/screens/project-detail-screen";
import { ALL_PROJECT_IDS } from "@/lib/rd/domain";

export const metadata: Metadata = { title: "Detail proyek" };
export const dynamicParams = false;

/** Static export: seed ids plus 30 empty slots for projects created in the browser (see README). */
export function generateStaticParams() {
  return ALL_PROJECT_IDS.map((id) => ({ id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectDetailScreen id={id} />;
}
