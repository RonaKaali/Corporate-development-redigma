import type { Metadata } from "next";
import { IdeaDetailScreen } from "@/components/bdpm/idea-detail-screen";

export const metadata: Metadata = {
  title: "Detail ide",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IdeaDetailScreen id={id} />;
}
